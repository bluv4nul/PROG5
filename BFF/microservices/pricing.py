"""Стоимость билетов для каждого сеанса."""

from fastapi import FastAPI, HTTPException

from fastapi.middleware.cors import CORSMiddleware

from contracts import Prices

app = FastAPI(title="Тарифы")
# Прямой доступ браузера нужен только для сравнения «Без BFF».
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:8000", "http://localhost:8000"],
    allow_methods=["GET"],
)


PRICES: dict[int, tuple[int, int]] = {
    42: (450, 350),
    43: (450, 350),
    51: (390, 290),
    52: (430, 330),
    61: (520, 390),
    62: (480, 360),
}


@app.get("/pricing/{session_id}")
def get_pricing(session_id: int) -> Prices:
    """Возвращает обычную и студенческую цены в рублях."""
    prices = PRICES.get(session_id)
    if prices is None:
        raise HTTPException(404, "Тарифы для сеанса не найдены")

    standard, student = prices
    return {"standard": standard, "student": student}
