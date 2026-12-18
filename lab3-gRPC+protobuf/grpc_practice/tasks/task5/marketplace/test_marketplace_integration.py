"""Интеграционные тесты: нужны запущенные Marketplace и Recommendations."""
import json
import os
from urllib.request import urlopen

from fastapi.testclient import TestClient

import marketplace
from recommendations_pb2 import BookCategory

BASE_URL = os.getenv("MARKETPLACE_URL", "http://localhost:8000")


def test_homepage_renders_three_books():
    with urlopen(f"{BASE_URL}/", timeout=5) as response:
        page = response.read().decode("utf-8")
    assert "<title>Online Books For You</title>" in page
    assert page.count("<li>") == 3


def test_api_returns_recommendations():
    url = f"{BASE_URL}/api/v1/recommendations?user_id=1&category=science_fiction&max_results=2"
    with urlopen(url, timeout=5) as response:
        assert response.status == 200
        books = json.load(response)
    assert len(books) == 2
    assert set(books[0]) == {"id", "title"}

def test_homepage_uses_selected_category():
    with urlopen(f"{BASE_URL}/?category=science_fiction", timeout=5) as response:
        page = response.read().decode("utf-8")
    assert "<h1>Science fiction books you may like</h1>" in page
    assert page.count("<li>") == 3
    assert any(f"<li>{title}</li>" in page for title in ("Dune", "Solaris", "Ender's Game"))


def test_invalid_argument_returns_400(monkeypatch):
    # FastAPI принимает mystery, а Recommendations получает незаданную категорию.
    monkeypatch.setitem(
        marketplace.CATEGORIES, "mystery", BookCategory.BOOK_CATEGORY_UNSPECIFIED
    )
    with TestClient(marketplace.app) as client:
        response = client.get("/")

    assert response.status_code == 400
    assert response.json() == {"detail": "category is required"}
