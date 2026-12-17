function $(id) {
  const element = document.getElementById(id);
  if (!element) throw new Error("Элемент не найден: " + id);
  return element;
}

const reloadWeb = $("reload-web");
const refresh = $("refresh");
const money = new Intl.NumberFormat("ru-RU", {
  style: "currency", currency: "RUB", maximumFractionDigits: 0,
});

let currentSession;
let useBff = true;
let showAll = false;
let currentRequest;
let selectedSeat;
let currentPrices;

function showStatus(id, message, error = false) {
  const node = $(id);
  node.textContent = message;
  node.hidden = !message;
  node.toggleAttribute("data-error", error);
}

// Считаем запросы для текущей загрузки экрана.
function trackRequests(panel) {
  const log = $(panel + "-log");
  const count = $(panel + "-count");
  const link = $(panel + "-endpoint");
  link.hidden = !useBff;
  log.replaceChildren();
  count.textContent = "0";
  return (url) => {
    const item = document.createElement("li");
    const request = document.createElement("a");
    request.href = url;
    request.target = "_blank";
    request.rel = "noopener";
    request.textContent = "GET " + request.host + request.pathname;
    item.append(request);
    log.append(item);
    count.textContent = String(log.childElementCount);
    if (useBff) {
      link.href = url;
      link.textContent = "GET " + request.pathname;
    }
  };
}

function pairLabel(card) {
  if (!card.available_count) return "Мест нет";
  return card.has_adjacent_pair ? "Есть два места рядом" : "Рядом мест нет";
}

function renderAfisha(cards) {
  const list = $("mobile-list");
  list.replaceChildren();
  for (const card of cards) {
    const item = document.createElement("article");
    const heading = document.createElement("strong");
    heading.textContent = card.starts_at + " · " + card.title;
    const info = document.createElement("span");
    info.textContent = card.available_count ? "Свободно " + card.available_count + " · " + pairLabel(card) : "Мест нет";
    info.classList.toggle("together", card.has_adjacent_pair);
    item.append(heading, info);
    list.append(item);
  }
  list.hidden = false;
}

async function loadMobile(sessionId, signal) {
  const record = trackRequests("mobile");
  const get = (url) => getJSON(url, signal, record);
  $("mobile-card").hidden = true;
  $("mobile-list").hidden = true;
  showStatus("mobile-status", "Загружаем сеансы…");
  try {
    if (showAll) {
      const cards = useBff ? await fetchMobileAfisha(signal, record) : await directAfisha(get);
      if (signal.aborted) return;
      renderAfisha(cards);
    } else {
      const card = useBff
        ? await fetchMobileCard(sessionId, signal, record)
        : await directMobile(sessionId, get);
      if (signal.aborted) return;
      $("mobile-title").textContent = card.title;
      $("mobile-time").textContent = card.starts_at;
      $("mobile-availability").textContent = "Свободных мест: " + card.available_count;
      $("pair").textContent = pairLabel(card);
      $("mobile-card").hidden = false;
    }
    showStatus("mobile-status", "");
  } catch (error) {
    if (!signal.aborted) showStatus("mobile-status", error instanceof Error ? error.message : String(error), true);
  }
}

async function loadWeb(sessionId, signal) {
  const record = trackRequests("web");
  const get = (url) => getJSON(url, signal, record);
  $("browser-url").textContent = "cinema.test/showtimes/" + sessionId;
  reloadWeb.disabled = true;
  $("web-card").hidden = true;
  showStatus("web-status", "Загружаем зал и тарифы…");
  try {
    const show = useBff
      ? await fetchWebShowtime(sessionId, signal, record)
      : await directWeb(sessionId, get);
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

function updateTotal() {
  const student = document.querySelector('input[value="student"]:checked');
  const fare = student ? "student" : "standard";
  $("total-price").textContent = selectedSeat ? money.format(currentPrices[fare]) : "—";
}

// Отменяем старые запросы при смене сеанса.
function selectSession(sessionId) {
  currentSession = sessionId;
  $("mode-note").textContent = useBff
    ? "Ответы собирает Python. Каждый экран получает готовые данные одним запросом к BFF."
    : "Ответы собирает JavaScript. Каждый экран сам вызывает нужные микросервисы.";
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

async function loadSchedule() {
  try {
    const shows = await fetchShowtimes();
    if (shows.length === 0) {
      showStatus("schedule-status", "Сеансов пока нет");
      return;
    }
    const films = new Map();
    for (const show of shows) {
      if (!films.has(show.title)) {
        const template = $("film-template");
        const original = template.content.firstElementChild;
        if (!original) throw new Error("Пустой шаблон фильма");
        const card = original.cloneNode(true);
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

function compare(bff, all) {
  useBff = bff;
  showAll = all;
  $("direct-mode").setAttribute("aria-pressed", String(!bff));
  $("bff-mode").setAttribute("aria-pressed", String(bff));
  $("single").setAttribute("aria-pressed", String(!all));
  $("all").setAttribute("aria-pressed", String(all));
  if (currentSession !== undefined) selectSession(currentSession);
}

$("direct-mode").addEventListener("click", () => compare(false, showAll));
$("bff-mode").addEventListener("click", () => compare(true, showAll));
$("single").addEventListener("click", () => compare(useBff, false));
$("all").addEventListener("click", () => compare(useBff, true));

reloadWeb.addEventListener("click", () => {
  if (currentSession !== undefined && currentRequest) loadWeb(currentSession, currentRequest.signal);
});

const serviceButtons = document.querySelectorAll("[data-service]");

function renderService(button, running) {
  button.setAttribute("aria-pressed", String(running));
  const label = button.querySelector("span");
  if (label) label.textContent = running ? "Включён" : "Выключен";
}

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
