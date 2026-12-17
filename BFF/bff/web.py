"""Веб-API для выбора места и тарифа."""

from fastapi import APIRouter

from contracts import Prices, Seat, Showtime, WebShowtime

from .http_client import PRICING, SCHEDULE, SEATING, fetch_json

router = APIRouter(prefix="/web", tags=["Web BFF"])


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
