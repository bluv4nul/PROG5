/** @typedef {{id: number, title: string, genre: string, starts_at: string, hall: number}} Showtime */
/** @typedef {{title: string, starts_at: string, available_count: number}} MobileCard */
/** @typedef {{code: string, row: string, number: number, available: boolean}} WebSeat */
/** @typedef {{standard: number, student: number}} Prices */
/** @typedef {{title: string, starts_at: string, hall: number, seat_map: WebSeat[], prices: Prices}} WebShowtime */

const API = "http://127.0.0.1:8001";
/** Находит обязательный элемент страницы по его ID. @param {string} id */
function $(id) {
  const element = document.getElementById(id);
  if (!element) throw new Error("Элемент не найден: " + id);
  return element;
}

const reloadWeb = /** @type {HTMLButtonElement} */ ($("reload-web"));
const refresh = /** @type {HTMLButtonElement} */ ($("refresh"));
const money = new Intl.NumberFormat("ru-RU", {
  style: "currency", currency: "RUB", maximumFractionDigits: 0,
});

/** @type {number | undefined} */
let currentSession;
/** @type {AbortController | undefined} */
let currentRequest;
/** @type {string | null} */
let selectedSeat;
/** @type {Prices} */
let currentPrices;

/** Отправляет запрос к BFF и извлекает сообщение об ошибке из JSON.
 * @param {string} path
 * @param {AbortSignal} [signal]
 */
async function getJSON(path, signal) {
  const response = await fetch(API + path, { signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.detail || "Ошибка запроса");
  return data;
}

/** Показывает сообщение панели или скрывает его при пустом тексте.
 * @param {string} id
 * @param {string} message
 * @param {boolean} [error]
 */
function showStatus(id, message, error = false) {
  const node = $(id);
  node.textContent = message;
  node.hidden = !message;
  node.toggleAttribute("data-error", error);
}

/** Выводит ссылку на настоящий ответ BFF над макетом.
 * @param {string} id
 * @param {string} path
 */
function showEndpoint(id, path) {
  const link = /** @type {HTMLAnchorElement} */ ($(id));
  link.href = API + path;
  link.textContent = "GET " + path;
  link.hidden = false;
}

/** Загружает карточку с готовым числом свободных мест.
 * @param {number} sessionId
 * @param {AbortSignal} signal
 */
async function loadMobile(sessionId, signal) {
  const path = "/mobile/showtimes/" + sessionId;
  showEndpoint("mobile-endpoint", path);
  $("mobile-card").hidden = true;
  showStatus("mobile-status", "Загружаем карточку…");
  try {
    /** @type {MobileCard} */
    const card = await getJSON(path, signal);
    if (signal.aborted) return;
    $("mobile-title").textContent = card.title;
    $("mobile-time").textContent = card.starts_at;
    $("mobile-availability").textContent = card.available_count
      ? "Свободных мест: " + card.available_count
      : "Свободных мест нет";
    showStatus("mobile-status", "");
    $("mobile-card").hidden = false;
  } catch (error) {
    if (!signal.aborted) showStatus("mobile-status", (error instanceof Error ? error.message : String(error)), true);
  }
}

/** Получает схему зала и тарифы, затем обновляет веб-экран.
 * @param {number} sessionId
 * @param {AbortSignal} signal
 */
async function loadWeb(sessionId, signal) {
  const path = "/web/showtimes/" + sessionId;
  showEndpoint("web-endpoint", path);
  $("browser-url").textContent = "cinema.test/showtimes/" + sessionId;
  reloadWeb.disabled = true;
  $("web-card").hidden = true;
  showStatus("web-status", "Загружаем зал и тарифы…");
  try {
    /** @type {WebShowtime} */
    const show = await getJSON(path, signal);
    if (signal.aborted) return;
    $("web-title").textContent = show.title;
    $("web-time").textContent = show.starts_at + " · Зал " + show.hall;
    currentPrices = show.prices;
    selectedSeat = null;
    $("standard-price").textContent = money.format(show.prices.standard);
    $("student-price").textContent = money.format(show.prices.student);
    renderSeats(show.seat_map);
    updateTotal();
    showStatus("web-status", "");
    $("web-card").hidden = false;
  } catch (error) {
    if (!signal.aborted) showStatus("web-status", (error instanceof Error ? error.message : String(error)), true);
  } finally {
    if (!signal.aborted) reloadWeb.disabled = false;
  }
}

/** Группирует кресла по рядам и блокирует выбор занятых мест.
 * @param {WebSeat[]} seats
 */
function renderSeats(seats) {
  const container = $("seats");
  container.replaceChildren();
  const rows = new Map();
  for (const seat of seats) {
    if (!rows.has(seat.row)) {
      const row = document.createElement("div");
      row.className = "seat-row";
      rows.set(seat.row, row);
      container.append(row);
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "seat";
    button.textContent = seat.code;
    button.disabled = !seat.available;
    button.setAttribute("aria-label", seat.code + (seat.available ? ", свободно" : ", занято"));
    if (seat.available) {
      button.setAttribute("aria-pressed", "false");
      button.addEventListener("click", () => {
        container.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
        button.setAttribute("aria-pressed", "true");
        selectedSeat = seat.code;
        $("seat-selection").textContent = "Место " + selectedSeat;
        updateTotal();
      });
    }
    rows.get(seat.row).append(button);
  }
  $("seat-selection").textContent = seats.some((seat) => seat.available)
    ? "Выберите место" : "Свободных мест нет";
}

/** Показывает цену выбранного тарифа после выбора кресла. */
function updateTotal() {
  const student = document.querySelector('input[value="student"]:checked');
  const fare = student ? "student" : "standard";
  $("total-price").textContent = selectedSeat ? money.format(currentPrices[fare]) : "—";
}

/** Отменяет устаревшие запросы и запускает загрузку обоих экранов.
 * @param {number} sessionId
 */
function selectSession(sessionId) {
  currentSession = sessionId;
  currentRequest?.abort();
  currentRequest = new AbortController();
  for (const button of $("films").querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.session) === sessionId));
  }
  for (const film of $("films").children) {
    film.classList.toggle("active", Boolean(film.querySelector('[aria-pressed="true"]')));
  }
  refresh.disabled = false;
  loadMobile(sessionId, currentRequest.signal);
  loadWeb(sessionId, currentRequest.signal);
}

/** Группирует сеансы по фильмам и выбирает первый показ. */
async function loadSchedule() {
  try {
    /** @type {Showtime[]} */
    const shows = await getJSON("/mobile/showtimes");
    if (shows.length === 0) {
      showStatus("schedule-status", "Сеансов пока нет");
      return;
    }
    const films = new Map();
    for (const show of shows) {
      if (!films.has(show.title)) {
        const template = /** @type {HTMLTemplateElement} */ ($("film-template"));
        const original = template.content.firstElementChild;
        if (!original) throw new Error("Пустой шаблон фильма");
        const card = /** @type {HTMLElement} */ (original.cloneNode(true));
        const genre = card.querySelector(".genre");
        const title = card.querySelector("h3");
        if (!genre || !title) throw new Error("Неполный шаблон фильма");
        genre.textContent = show.genre;
        title.textContent = show.title;
        films.set(show.title, card.querySelector(".showtimes"));
        $("films").append(card);
      }
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.session = String(show.id);
      button.textContent = show.starts_at;
      button.setAttribute("aria-label", show.title + ", " + show.starts_at);
      button.addEventListener("click", () => selectSession(show.id));
      films.get(show.title).append(button);
    }
    showStatus("schedule-status", "");
    selectSession(shows[0].id);
  } catch (error) {
    showStatus("schedule-status", "Не удалось загрузить афишу. " + (error instanceof Error ? error.message : String(error)), true);
  }
}

reloadWeb.addEventListener("click", () => {
  if (currentSession !== undefined && currentRequest) loadWeb(currentSession, currentRequest.signal);
});

/** @type {NodeListOf<HTMLButtonElement>} */
const serviceButtons = document.querySelectorAll("[data-service]");

/** Обновляет подпись и состояние переключателя.
 * @param {HTMLButtonElement} button
 * @param {boolean} running
 */
function renderService(button, running) {
  button.setAttribute("aria-pressed", String(running));
  const label = button.querySelector("span");
  if (label) label.textContent = running ? "Включён" : "Выключен";
}

/** Читает состояние процессов у локального сервера демо. */
async function loadServices() {
  try {
    const response = await fetch("/demo/services", { cache: "no-store" });
    if (!response.ok) throw new Error();
    const services = await response.json();
    for (const button of serviceButtons) {
      const name = button.dataset.service;
      if (!name) continue;
      renderService(button, services[name]);
      button.disabled = false;
    }
  } catch {
    showStatus("services-status", "Управление сервисами недоступно", true);
  }
}

/** Переключает процесс и повторяет запросы текущего сеанса.
 * @param {HTMLButtonElement} button
 */
async function changeService(button) {
  const running = button.getAttribute("aria-pressed") !== "true";
  for (const control of serviceButtons) control.disabled = true;
  showStatus("services-status", "");
  try {
    const response = await fetch("/demo/services/" + button.dataset.service, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ running }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail);
    renderService(button, data.running);
    if (currentSession) selectSession(currentSession);
    else if (button.dataset.service === "schedule" && data.running) loadSchedule();
  } catch (error) {
    showStatus("services-status", (error instanceof Error ? error.message : String(error)) || "Не удалось переключить сервис", true);
  } finally {
    for (const control of serviceButtons) control.disabled = false;
  }
}

for (const button of serviceButtons) {
  button.addEventListener("click", () => changeService(button));
}
refresh.addEventListener("click", () => {
  if (currentSession !== undefined) selectSession(currentSession);
  loadServices();
});
loadServices();
document.querySelectorAll('input[name="fare"]').forEach((input) => {
  input.addEventListener("change", updateTotal);
});
loadSchedule();
