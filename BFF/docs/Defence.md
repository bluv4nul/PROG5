# BFF на Python · Один сеанс, два экрана

[Афиша кинотеатра](http://127.0.0.1:8000/) · [Swagger UI](http://127.0.0.1:8001/docs) · [Мобильный ответ](http://127.0.0.1:8001/mobile/showtimes/42) · [Веб-ответ](http://127.0.0.1:8001/web/showtimes/42)

**«Станция Север» · 19:30 · зал 2 · сеанс №42**

| Телефон | Сайт |
|---|---|
| Есть ли свободные места? | Где можно сесть и сколько стоит билет? |
| Свободно **2** места | **A1** и **A3** свободны, A2 занято |
| Название и время | Обычный билет — 450 ₽, студенческий — 350 ₽ |

## Как устроен запрос

```mermaid
flowchart TB
    M["Приложение"] -->|"/mobile/showtimes/42"| MB["Mobile BFF"]
    W["Сайт"] -->|"/web/showtimes/42"| WB["Web BFF"]
    MB --> S["Расписание · 8011"]
    MB --> A["Места · 8012"]
    WB --> S
    WB --> A
    WB --> P["Тарифы · 8013"]
    classDef bff fill:#ffbc78,color:#261607,stroke:#bf7831
    class MB,WB bff
```

**Два экрана** на одной странице → **два маршрутизатора** в одном приложении FastAPI → **три отдельных процесса** микросервисов.

[Фронтенд · 8000](../frontend/app.js) · [Сервер BFF · 8001](../bff/main.py)

## От выбора времени до HTTP-запроса

В [selectSession](../frontend/app.js) выбор времени запускает загрузку обеих панелей. Для 19:30 номер сеанса равен 42.

```js
loadMobile(sessionId, currentRequest.signal);
loadWeb(sessionId, currentRequest.signal);
```

| Функция | Запрос из браузера | Что читает экран |
|---|---|---|
| `loadMobile` | `GET /mobile/showtimes/42` | `available_count` |
| `loadWeb` | `GET /web/showtimes/42` | `seat_map`, `prices` |

При выборе сеанса каждый экран делает **один запрос**. Список фильмов загружается отдельно при [открытии афиши](http://127.0.0.1:8001/mobile/showtimes).

## Что возвращают микросервисы

| Сервис | Живой ответ | Исходный код |
|---|---|---|
| Расписание | [GET /showtimes/42](http://127.0.0.1:8011/showtimes/42) | [schedule.py](../microservices/schedule.py) |
| Места | [GET /seating/42](http://127.0.0.1:8012/seating/42) | [seating.py](../microservices/seating.py) |
| Тарифы | [GET /pricing/42](http://127.0.0.1:8013/pricing/42) | [pricing.py](../microservices/pricing.py) |

Оба обработчика BFF получают один и тот же список кресел.

```json
[
  {"code": "A1", "row": "A", "number": 1, "status": "free"},
  {"code": "A2", "row": "A", "number": 2, "status": "occupied"},
  {"code": "A3", "row": "A", "number": 3, "status": "free"}
]
```

**Как из этого списка получить и число для карточки, и схему зала?**

## Mobile BFF · Сколько мест свободно?

[mobile.py](../bff/mobile.py) · [Ответ для телефона](http://127.0.0.1:8001/mobile/showtimes/42)

```python
@router.get("/showtimes/{session_id}")
def mobile_card(session_id: int) -> MobileCard:
    """Собирает карточку из расписания и числа свободных мест. Цены не нужны."""
    show: Showtime = fetch_json(f"{SCHEDULE}/showtimes/{session_id}", "Расписание")
    seats: list[Seat] = fetch_json(f"{SEATING}/seating/{session_id}", "Места")

    return {
        "title": show["title"],
        "starts_at": show["starts_at"],
        # При суммировании каждое свободное кресло даёт единицу.
        "available_count": sum(seat["status"] == "free" for seat in seats),
    }
```

| A1 | A2 | A3 | `available_count` |
|---|---|---|---|
| `True` → 1 | `False` → 0 | `True` → 1 | **2** |

```json
{"title": "Станция Север", "starts_at": "19:30", "available_count": 2}
```

## Web BFF · Какие кресла можно выбрать?

[web.py](../bff/web.py) · [Ответ для сайта](http://127.0.0.1:8001/web/showtimes/42)

```python
@router.get("/showtimes/{session_id}")
def web_showtime(session_id: int) -> WebShowtime:
    """Собирает схему зала и тарифы, чтобы зритель мог выбрать билет."""
    show: Showtime = fetch_json(f"{SCHEDULE}/showtimes/{session_id}", "Расписание")
    seats: list[Seat] = fetch_json(f"{SEATING}/seating/{session_id}", "Места")
    prices: Prices = fetch_json(f"{PRICING}/pricing/{session_id}", "Тарифы")

    return {
        "title": show["title"],
        "starts_at": show["starts_at"],
        "hall": show["hall"],
        # Занятые кресла тоже нужны сайту, чтобы показать весь зал.
        "seat_map": [
            {
                "code": seat["code"],
                "row": seat["row"],
                "number": seat["number"],
                "available": seat["status"] == "free",
            }
            for seat in seats
        ],
        "prices": prices,
    }
```

**A2 остаётся на схеме.** Для него `available` равно `false`. Сайт блокирует кнопку кресла.

## Как ответ превращается в интерфейс

| Данные | Мобильная карточка | Сайт |
|---|---|---|
| Расписание | Название и время | Название, время и зал |
| Места | Число свободных | Все кресла со свойством `available` |
| Тарифы | Запроса нет | Две цены для выбора |
| Вызовы внутренних API | **2** | **3** |

Фрагменты [app.js](../frontend/app.js), которые используют ответы BFF

```js
// loadMobile
$("mobile-availability").textContent = card.available_count
  ? "Свободных мест: " + card.available_count
  : "Свободных мест нет";

// loadWeb
currentPrices = show.prices;
renderSeats(show.seat_map);

// renderSeats
button.disabled = !seat.available;
```

Выбор A1 и студенческого тарифа даёт **350 ₽**. Обе цены уже в браузере.

## Что произойдёт, если отключить тарифы?

[Панель сервисов](http://127.0.0.1:8000/) · [Обработка ошибок HTTPX](../bff/http_client.py)

При переключении сервиса оба экрана повторяют запросы к BFF.

<details>
<summary><strong>Результаты эксперимента</strong></summary>

| Какой процесс остановлен | Телефон | Сайт |
|---|---|---|
| Тарифы | 200 · два свободных места | 503 · недоступны цены |
| Места | 503 · количество неизвестно | 503 · недоступна схема |
| Расписание | 503 · недоступен сеанс | 503 · недоступен сеанс |

В этой реализации сайт требует все три ответа. Телефон зависит только от расписания и мест.

</details>

## Полный зал или ошибка?

| Сеанс | Что известно | Ответ Mobile BFF |
|---|---|---|
| [№43 · 21:45](http://127.0.0.1:8001/mobile/showtimes/43) | Все кресла заняты | `200` и `available_count: 0` |
| [№42 · 19:30](http://127.0.0.1:8001/mobile/showtimes/42) при отключённых местах | Доступность неизвестна | `503` и сообщение об ошибке |

**Контракт определяет, какие данные нужны экрану и без каких сервисов он сможет работать.**
