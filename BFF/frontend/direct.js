/** Прямой доступ к сервисам для эксперимента «Без BFF».
 * @typedef {{code: string, row: string, number: number, status: string}} RawSeat
 * @typedef {(url: string) => Promise<any>} ReadService
 */
const scheduleURL = "http://127.0.0.1:8011/showtimes";
const seatsURL = "http://127.0.0.1:8012/seating";
const pricesURL = "http://127.0.0.1:8013/pricing";

/** Без Mobile BFF клиент сам проверяет соседние номера в каждом ряду.
 * @param {Showtime} show
 * @param {RawSeat[]} seats
 * @returns {MobileCard}
 */
function buildMobileCard(show, seats) {
  const free = seats.filter((seat) => seat.status === "free");
  const pair = free.some((left) =>
    free.some((right) => right.row === left.row && right.number === left.number + 1)
  );
  return {
    title: show.title,
    starts_at: show.starts_at,
    available_count: free.length,
    has_adjacent_pair: pair,
  };
}

/** @param {number} id @param {ReadService} get */
async function directMobile(id, get) {
  const [show, seats] = await Promise.all([get(scheduleURL + "/" + id), get(seatsURL + "/" + id)]);
  return buildMobileCard(show, seats);
}

/** Для каждого сеанса нужен отдельный список кресел.
 * @param {ReadService} get
 */
async function directAfisha(get) {
  /** @type {Showtime[]} */
  const shows = await get(scheduleURL);
  return Promise.all(shows.map(async (show) => {
    const seats = await get(seatsURL + "/" + show.id);
    return buildMobileCard(show, seats);
  }));
}

/** @param {number} id @param {ReadService} get @returns {Promise<WebShowtime>} */
async function directWeb(id, get) {
  const [show, seats, prices] = await Promise.all([
    get(scheduleURL + "/" + id),
    get(seatsURL + "/" + id),
    get(pricesURL + "/" + id),
  ]);
  return {
    title: show.title,
    starts_at: show.starts_at,
    hall: show.hall,
    seat_map: seats.map(/** @param {RawSeat} seat */ (seat) => ({
      code: seat.code, row: seat.row, number: seat.number, available: seat.status === "free",
    })),
    prices,
  };
}
