"""Схемы залов и занятость кресел по сеансам."""

from fastapi import FastAPI, HTTPException

from fastapi.middleware.cors import CORSMiddleware

from contracts import Seat

app = FastAPI(title="Места")
# Прямой доступ браузера нужен только для сравнения «Без BFF».
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:8000", "http://localhost:8000"],
    allow_methods=["GET"],
)


# Для каждого сеанса задаём ряды, число кресел в ряду и занятые места.
HALLS: dict[int, tuple[str, int, set[str]]] = {
    42: ("A", 3, {"A2"}),
    43: ("A", 3, {"A1", "A2", "A3"}),
    51: ("AB", 6, {"A2", "A3", "B4"}),
    52: ("AB", 6, {"B1", "B2", "A4", "A5"}),
    61: ("ABC", 7, {"A2", "A3", "B6", "C4", "C5"}),
    62: ("ABC", 7, {"B1", "B2", "C7"}),
}


@app.get("/seating/{session_id}")
def get_seating(session_id: int) -> list[Seat]:
    """Перебирает все кресла зала и определяет статус каждого."""
    hall = HALLS.get(session_id)
    if hall is None:
        raise HTTPException(404, "Схема зала не найдена")

    rows, seats_per_row, occupied = hall
    seats: list[Seat] = []
    for row in rows:
        for number in range(1, seats_per_row + 1):
            code = f"{row}{number}"
            seats.append({
                "code": code,
                "row": row,
                "number": number,
                "status": "occupied" if code in occupied else "free",
            })
    return seats
