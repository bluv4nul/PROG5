"""HTTP-запросы к сервисам и перевод сетевых ошибок в ответы BFF."""

from typing import Any

import httpx
from fastapi import HTTPException

SCHEDULE = "http://127.0.0.1:8011"
SEATING = "http://127.0.0.1:8012"
PRICING = "http://127.0.0.1:8013"


def fetch_json(url: str, service: str) -> Any:
    """Читает JSON. Конкретный тип ответа зависит от маршрута сервиса."""
    try:
        response = httpx.get(url, timeout=1.5, trust_env=False)
        response.raise_for_status()
        return response.json()
    except httpx.HTTPStatusError as error:
        if error.response.status_code == 404:
            raise HTTPException(404, "Сеанс не найден") from error
        raise HTTPException(502, f"Ошибка сервиса «{service}»") from error
    except httpx.RequestError as error:
        raise HTTPException(503, f"Сервис «{service}» временно недоступен") from error
    except ValueError as error:
        raise HTTPException(502, f"Некорректный ответ сервиса «{service}»") from error
