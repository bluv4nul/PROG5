const scheduleURL = "http://127.0.0.1:8011/showtimes";
const seatsURL = "http://127.0.0.1:8012/seating";
const pricesURL = "http://127.0.0.1:8013/pricing";

// Соседние кресла должны быть в одном ряду.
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

async function directMobile(id, get) {
  const [show, seats] = await Promise.all([get(scheduleURL + "/" + id), get(seatsURL + "/" + id)]);
  return buildMobileCard(show, seats);
}

// Запрашиваем список кресел для каждого сеанса.
async function directAfisha(get) {
  const shows = await get(scheduleURL);
  return Promise.all(shows.map(async (show) => {
    const seats = await get(seatsURL + "/" + show.id);
    return buildMobileCard(show, seats);
  }));
}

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
    seat_map: seats.map((seat) => ({
      code: seat.code, row: seat.row, number: seat.number, available: seat.status === "free",
    })),
    prices,
  };
}
