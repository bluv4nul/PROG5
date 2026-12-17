// Адрес BFF. Маршруты ниже совпадают с маршрутами в bff/mobile.py и bff/web.py.
const BFF_URL = "http://127.0.0.1:8001";

// Карточка выбранного сеанса.
function fetchMobileCard(sessionId, signal, recordRequest) {
  return getJSON(`${BFF_URL}/mobile/showtimes/${sessionId}`, signal, recordRequest);
}

// Карточки всех сеансов одним запросом.
function fetchMobileAfisha(signal, recordRequest) {
  return getJSON(`${BFF_URL}/mobile/afisha`, signal, recordRequest);
}

// Схема зала и тарифы.
function fetchWebShowtime(sessionId, signal, recordRequest) {
  return getJSON(`${BFF_URL}/web/showtimes/${sessionId}`, signal, recordRequest);
}

function fetchShowtimes() {
  return getJSON(`${BFF_URL}/mobile/showtimes`);
}

async function getJSON(url, signal, recordRequest) {
  signal?.throwIfAborted();
  recordRequest?.(url);
  const response = await fetch(url, { signal }).catch((error) => {
    if (signal?.aborted) throw error;
    const service = new URL(url).port;
    throw new Error("Нет соединения с сервисом на порту " + service);
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.detail || "Ошибка запроса");
  return data;
}

