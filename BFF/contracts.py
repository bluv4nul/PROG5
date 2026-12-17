"""Поля JSON, которые передают микросервисы и оба обработчика BFF."""

from typing import Literal

from typing_extensions import TypedDict


class Showtime(TypedDict):
    """Один показ фильма в расписании."""

    id: int
    title: str
    genre: str
    starts_at: str
    hall: int


class Seat(TypedDict):
    """Кресло со статусом из сервиса мест."""

    code: str
    row: str
    number: int
    status: Literal["free", "occupied"]


class Prices(TypedDict):
    """Цены билетов в рублях."""

    standard: int
    student: int


class MobileCard(TypedDict):
    """Данные для выбора сеанса вдвоём."""

    title: str
    starts_at: str
    available_count: int
    has_adjacent_pair: bool


class WebSeat(TypedDict):
    """Сайт использует available, чтобы разрешить выбор кресла."""

    code: str
    row: str
    number: int
    available: bool


class WebShowtime(TypedDict):
    """Данные для выбора кресла и тарифа на сайте."""

    title: str
    starts_at: str
    hall: int
    seat_map: list[WebSeat]
    prices: Prices
