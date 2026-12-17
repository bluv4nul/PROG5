"""Локальный сервер страницы и панели управления демонстрацией."""

from collections.abc import Callable
from pathlib import Path

from fastapi import Body, FastAPI, HTTPException, Request
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.staticfiles import StaticFiles


def create_frontend(
    directory: Path,
    get_services: Callable[[], dict[str, bool]],
    set_service: Callable[[str, bool], dict[str, bool]],
) -> FastAPI:
    """Связывает кнопки на странице с менеджером процессов из demo.py."""
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])

    @app.get("/demo/services")
    def list_services() -> dict[str, bool]:
        """Показывает, какие сервисы запущены."""
        return get_services()

    @app.put("/demo/services/{service}")
    def change_service(
        service: str, request: Request, running: bool = Body(embed=True)
    ) -> dict[str, bool]:
        """Принимает команду с локальной страницы и меняет состояние процесса."""
        if request.headers.get("origin") != f"http://{request.headers['host']}":
            raise HTTPException(403, "Управление доступно со страницы локального демо")
        try:
            return set_service(service, running)
        except KeyError as error:
            raise HTTPException(404, "Неизвестный сервис") from error
        except (OSError, RuntimeError) as error:
            raise HTTPException(503, str(error)) from error

    app.mount("/", StaticFiles(directory=directory, html=True))
    return app
