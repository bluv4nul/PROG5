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
