"""Общий сервер FastAPI для двух клиентских API кинотеатра."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import mobile, web

app = FastAPI(title="Кинотеатр · Backend for Frontend")
# Страница работает на порту 8000, а за данными обращается к порту 8001.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:8000", "http://localhost:8000"],
    allow_methods=["GET"],
)
app.include_router(mobile.router)
app.include_router(web.router)
