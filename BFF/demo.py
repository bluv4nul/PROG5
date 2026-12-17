"""Запуск кинотеатра и управление отдельными процессами микросервисов."""

import socket
import subprocess
import sys
import time
from pathlib import Path
from threading import Lock, Thread

import uvicorn

from demo_frontend import create_frontend

ROOT = Path(__file__).resolve().parent
HOST = "127.0.0.1"
FRONTEND_PORT = 8000
SERVICES: dict[str, tuple[str, int]] = {
    "schedule": ("microservices.schedule:app", 8011),
    "seating": ("microservices.seating:app", 8012),
    "pricing": ("microservices.pricing:app", 8013),
}


def start_api(module: str, port: int) -> subprocess.Popen[bytes]:
    """Запускает Uvicorn и ждёт, пока порт начнёт принимать подключения."""
    process = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", module, "--host", HOST, "--port", str(port)],
        cwd=ROOT,
        stdin=subprocess.DEVNULL,  # Команды терминала читает только demo.py.
    )
    deadline = time.monotonic() + 5
    while time.monotonic() < deadline and process.poll() is None:
        try:
            with socket.create_connection((HOST, port), timeout=0.1):
                return process
        except OSError:
            time.sleep(0.05)
    stop(process)
    raise RuntimeError(f"Приложение на порту {port} не запустилось")


def stop(process: subprocess.Popen[bytes]) -> None:
    """Завершает процесс и ждёт освобождения его ресурсов."""
    if process.poll() is not None:
        return
    process.terminate()
    try:
        process.wait(timeout=3)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait()


class DemoServices:
    """Управляет тремя сервисами, которые можно отключать на показе."""

    def __init__(self) -> None:
        """Создаёт реестр процессов и блокировку для команд из браузера и терминала."""
        self.processes: dict[str, subprocess.Popen[bytes]] = {}
        self.lock = Lock()

    def status(self) -> dict[str, bool]:
        """Возвращает состояние процессов для панели управления."""
        with self.lock:
            return {name: self._running(name) for name in SERVICES}

    def set_running(self, name: str, running: bool) -> dict[str, bool]:
        """Включает или выключает выбранный сервис и сообщает его состояние."""
        module, port = SERVICES[name]
        with self.lock:
            if running and not self._running(name):
                self.processes[name] = start_api(module, port)
            elif not running and self._running(name):
                stop(self.processes[name])
            return {"running": self._running(name)}

    def stop_all(self) -> None:
        """Останавливает все микросервисы при выходе из демо."""
        with self.lock:
            for process in reversed(self.processes.values()):
                stop(process)

    def _running(self, name: str) -> bool:
        """Проверяет, существует ли процесс и продолжает ли он работу."""
        process = self.processes.get(name)
        return process is not None and process.poll() is None


def main() -> None:
    """Запускает все слои демо и обрабатывает команды терминала до выхода."""
    ports = [FRONTEND_PORT, 8001, *(port for _, port in SERVICES.values())]
    for port in ports:
        with socket.socket() as listener:
            try:
                listener.bind((HOST, port))
            except OSError:
                raise SystemExit(f"Порт {port} занят. Закрой предыдущий запуск демо.")

    services = DemoServices()
    bff_process = None
    frontend = create_frontend(ROOT / "frontend", services.status, services.set_running)
    server = uvicorn.Server(uvicorn.Config(frontend, host=HOST, port=FRONTEND_PORT))
    frontend_thread = Thread(target=server.run, daemon=True)
    try:
        for name in SERVICES:
            services.set_running(name, True)
        bff_process = start_api("bff.main:app", 8001)
        frontend_thread.start()
        print("Фронтенд  http://127.0.0.1:8000")
        print("Swagger   http://127.0.0.1:8001/docs")
        print("Сервисы переключаются на странице. p + Enter — тарифы, q + Enter — выход.")
        while True:
            command = input().strip().lower()
            if command == "q":
                break
            if command == "p":
                running = not services.status()["pricing"]
                try:
                    services.set_running("pricing", running)
                    print("Тарифы включены." if running else "Тарифы выключены.")
                except (OSError, RuntimeError) as error:
                    print(error)
    except (KeyboardInterrupt, EOFError):
        pass
    finally:
        server.should_exit = True
        if frontend_thread.is_alive():
            frontend_thread.join()
        if bff_process:
            stop(bff_process)
        services.stop_all()


if __name__ == "__main__":
    main()
