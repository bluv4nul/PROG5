"""Расписание фильмов и залов."""

from fastapi import FastAPI, HTTPException

from fastapi.middleware.cors import CORSMiddleware

from contracts import Showtime

app = FastAPI(title="Расписание")
# Прямой доступ браузера нужен только для сравнения «Без BFF».
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:8000", "http://localhost:8000"],
    allow_methods=["GET"],
)


SHOWTIMES: dict[int, Showtime] = {
    42: {"id": 42, "title": "Станция Север", "genre": "Фантастика", "starts_at": "19:30", "hall": 2},
    43: {"id": 43, "title": "Станция Север", "genre": "Фантастика", "starts_at": "21:45", "hall": 2},
    51: {"id": 51, "title": "Дальше моря", "genre": "Драма", "starts_at": "18:10", "hall": 1},
    52: {"id": 52, "title": "Дальше моря", "genre": "Драма", "starts_at": "20:20", "hall": 1},
    61: {"id": 61, "title": "Город в полночь", "genre": "Триллер", "starts_at": "20:45", "hall": 3},
    62: {"id": 62, "title": "Город в полночь", "genre": "Триллер", "starts_at": "23:00", "hall": 3},
}


@app.get("/showtimes")
def list_showtimes() -> list[Showtime]:
    """Возвращает все показы в порядке афиши."""
    return list(SHOWTIMES.values())


@app.get("/showtimes/{session_id}")
def get_showtime(session_id: int) -> Showtime:
    """Ищет конкретный показ по номеру сеанса."""
    show = SHOWTIMES.get(session_id)
    if show is None:
        raise HTTPException(404, "Сеанс не найден")
    return show
