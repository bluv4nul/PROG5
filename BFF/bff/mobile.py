"""Мобильный API для афиши и карточки сеанса."""

from fastapi import APIRouter

from contracts import MobileCard, Seat, Showtime

from .http_client import SCHEDULE, SEATING, fetch_json

router = APIRouter(prefix="/mobile", tags=["Mobile BFF"])


@router.get("/showtimes")
def list_showtimes() -> list[Showtime]:
    """Загружает афишу с доступными сеансами для выбора времени."""
    shows: list[Showtime] = fetch_json(f"{SCHEDULE}/showtimes", "Расписание")
    return shows


def build_card(show: Showtime, seats: list[Seat]) -> MobileCard:
    """Соседние кресла должны быть свободны и находиться в одном ряду."""
    free = {(seat["row"], seat["number"]) for seat in seats if seat["status"] == "free"}
    return {
        "title": show["title"],
        "starts_at": show["starts_at"],
        "available_count": len(free),
        "has_adjacent_pair": any((row, number + 1) in free for row, number in free),
    }


@router.get("/showtimes/{session_id}")
def mobile_card(session_id: int) -> MobileCard:
    """Собирает одну карточку из расписания и мест."""
    show: Showtime = fetch_json(f"{SCHEDULE}/showtimes/{session_id}", "Расписание")
    seats: list[Seat] = fetch_json(f"{SEATING}/seating/{session_id}", "Места")
    return build_card(show, seats)


@router.get("/afisha")
def mobile_afisha() -> list[MobileCard]:
    """Готовит все карточки за один запрос от мобильного клиента."""
    cards: list[MobileCard] = []
    for show in list_showtimes():
        seats: list[Seat] = fetch_json(f"{SEATING}/seating/{show['id']}", "Места")
        cards.append(build_card(show, seats))
    return cards
