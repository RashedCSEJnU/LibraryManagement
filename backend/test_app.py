"""Automated API tests.

Each test gets its own temporary SQLite database, so the suite never
touches the development database and the tests stay independent of each
other and of their execution order.

Run with:
    pytest -v
"""
import os
import tempfile

import pytest

from app import create_app
from app.db import init_db


@pytest.fixture
def client():
    """Provide a test client backed by a throwaway database."""
    db_fd, db_path = tempfile.mkstemp(suffix=".sqlite3")
    os.close(db_fd)

    app = create_app(test_config={"TESTING": True, "DATABASE": db_path})

    with app.test_client() as test_client:
        with app.app_context():
            init_db()
        yield test_client

    os.unlink(db_path)


def create_book(client, **overrides):
    """Create a book and return its id. Overrides change the payload."""
    payload = {
        "title": "Clean Code",
        "author": "Robert C. Martin",
        "category": "Programming",
        "published_year": 2008,
    }
    payload.update(overrides)
    response = client.post("/api/books", json=payload)
    assert response.status_code == 201
    return response.get_json()["id"]


# --- Adding a book -------------------------------------------------------

def test_add_book_returns_201(client):
    response = client.post(
        "/api/books",
        json={
            "title": "Test Driven Development",
            "author": "Kent Beck",
            "category": "Programming",
            "published_year": 2002,
        },
    )
    assert response.status_code == 201
    body = response.get_json()
    assert body["title"] == "Test Driven Development"
    assert body["author"] == "Kent Beck"
    assert body["category"] == "Programming"
    assert body["published_year"] == 2002
    assert body["is_borrowed"] is False
    assert body["borrower_name"] is None
    assert "id" in body and "created_at" in body


def test_add_book_defaults_category_to_general(client):
    response = client.post(
        "/api/books",
        json={"title": "No Category", "author": "Tester", "published_year": 2020},
    )
    assert response.status_code == 201
    assert response.get_json()["category"] == "General"


def test_list_books_returns_json_array(client):
    create_book(client)
    response = client.get("/api/books")
    assert response.status_code == 200
    assert isinstance(response.get_json(), list)
    assert len(response.get_json()) == 1


def test_get_single_book(client):
    book_id = create_book(client)
    response = client.get(f"/api/books/{book_id}")
    assert response.status_code == 200
    assert response.get_json()["id"] == book_id


def test_get_unknown_book_returns_404(client):
    response = client.get("/api/books/9999")
    assert response.status_code == 404
    assert "error" in response.get_json()


def test_update_book(client):
    book_id = create_book(client)
    response = client.put(
        f"/api/books/{book_id}",
        json={
            "title": "Clean Code, 2nd Edition",
            "author": "Robert C. Martin",
            "category": "Programming",
            "published_year": 2019,
        },
    )
    assert response.status_code == 200
    assert response.get_json()["title"] == "Clean Code, 2nd Edition"
    assert response.get_json()["published_year"] == 2019


def test_update_unknown_book_returns_404(client):
    response = client.put(
        "/api/books/9999",
        json={"title": "X", "author": "Y", "published_year": 2000},
    )
    assert response.status_code == 404
    assert "error" in response.get_json()


# --- Invalid input (must never be a 500) ---------------------------------

def test_invalid_input_returns_400(client):
    # Missing required title
    response = client.post(
        "/api/books",
        json={"author": "Unknown", "published_year": 2020},
    )
    assert response.status_code == 400
    assert "error" in response.get_json()


def test_missing_author_returns_400(client):
    response = client.post(
        "/api/books",
        json={"title": "No Author", "published_year": 2020},
    )
    assert response.status_code == 400
    assert "error" in response.get_json()


def test_published_year_too_low_returns_400(client):
    response = client.post(
        "/api/books",
        json={"title": "Too Old", "author": "Tester", "published_year": 1899},
    )
    assert response.status_code == 400
    assert "error" in response.get_json()


def test_published_year_in_future_returns_400(client):
    response = client.post(
        "/api/books",
        json={"title": "Future", "author": "Tester", "published_year": 3000},
    )
    assert response.status_code == 400
    assert "error" in response.get_json()


def test_boolean_year_returns_400(client):
    # bool is a subclass of int in Python, so this must be rejected
    # explicitly rather than being stored as the year 1.
    response = client.post(
        "/api/books",
        json={"title": "Edge Cases", "author": "Tester", "published_year": True},
    )
    assert response.status_code == 400
    assert "error" in response.get_json()


def test_malformed_json_returns_400(client):
    response = client.post(
        "/api/books",
        data="{not valid json",
        content_type="application/json",
    )
    assert response.status_code == 400
    assert "error" in response.get_json()


def test_empty_body_returns_400(client):
    response = client.post(
        "/api/books",
        data="",
        content_type="application/json",
    )
    assert response.status_code == 400
    assert "error" in response.get_json()


def test_json_array_body_returns_400(client):
    response = client.post("/api/books", json=[1, 2, 3])
    assert response.status_code == 400
    assert "error" in response.get_json()


# --- Borrowing and returning ---------------------------------------------

def test_borrow_same_book_twice_returns_409(client):
    book_id = create_book(client, title="Refactoring", author="Martin Fowler")

    first = client.post(f"/api/books/{book_id}/borrow", json={"borrower_name": "Alice"})
    assert first.status_code == 200
    assert first.get_json()["is_borrowed"] is True
    assert first.get_json()["borrower_name"] == "Alice"

    second = client.post(f"/api/books/{book_id}/borrow", json={"borrower_name": "Bob"})
    assert second.status_code == 409
    assert "error" in second.get_json()


def test_borrow_without_name_returns_400(client):
    book_id = create_book(client, title="Working Effectively", author="Bob Martin")

    no_name = client.post(f"/api/books/{book_id}/borrow", json={"borrower_name": ""})
    assert no_name.status_code == 400

    missing = client.post(f"/api/books/{book_id}/borrow", json={})
    assert missing.status_code == 400


def test_borrow_unknown_book_returns_404(client):
    response = client.post("/api/books/9999/borrow", json={"borrower_name": "Alice"})
    assert response.status_code == 404
    assert "error" in response.get_json()


def test_return_book(client):
    book_id = create_book(client, title="Continuous Delivery", author="Jez Humble")
    client.post(f"/api/books/{book_id}/borrow", json={"borrower_name": "Carol"})

    response = client.post(f"/api/books/{book_id}/return")
    assert response.status_code == 200
    assert response.get_json()["is_borrowed"] is False
    assert response.get_json()["borrower_name"] is None


def test_return_already_available_book_returns_409(client):
    book_id = create_book(client, title="Continuous Delivery", author="Jez Humble")
    response = client.post(f"/api/books/{book_id}/return")
    assert response.status_code == 409
    assert "error" in response.get_json()


def test_return_unknown_book_returns_404(client):
    response = client.post("/api/books/9999/return")
    assert response.status_code == 404
    assert "error" in response.get_json()


# --- Deleting ------------------------------------------------------------

def test_delete_book_returns_204_with_empty_body(client):
    book_id = create_book(client, title="Code Complete", author="Steve McConnell")
    response = client.delete(f"/api/books/{book_id}")
    assert response.status_code == 204
    assert response.get_data() == b""
    assert client.get(f"/api/books/{book_id}").status_code == 404


def test_delete_borrowed_book_returns_409(client):
    book_id = create_book(client, title="Code Complete", author="Steve McConnell")
    client.post(f"/api/books/{book_id}/borrow", json={"borrower_name": "Carol"})
    response = client.delete(f"/api/books/{book_id}")
    assert response.status_code == 409
    assert "error" in response.get_json()


def test_delete_unknown_book_returns_404(client):
    response = client.delete("/api/books/9999")
    assert response.status_code == 404
    assert "error" in response.get_json()


# --- Searching and filtering ---------------------------------------------

def test_search_by_title(client):
    create_book(client, title="Spring Boot in Action", author="Craig Walls")
    create_book(client, title="The Phoenix Project", author="Gene Kim")

    response = client.get("/api/books?search=Phoenix")
    assert response.status_code == 200
    books = response.get_json()
    assert len(books) == 1
    assert books[0]["title"] == "The Phoenix Project"


def test_search_by_author(client):
    create_book(client, title="Spring Boot in Action", author="Craig Walls")
    create_book(client, title="The Phoenix Project", author="Gene Kim")

    response = client.get("/api/books?search=gene")
    assert response.status_code == 200
    books = response.get_json()
    assert len(books) == 1
    assert books[0]["author"] == "Gene Kim"


def test_search_with_no_match_returns_empty_list(client):
    create_book(client, title="Spring Boot in Action", author="Craig Walls")
    response = client.get("/api/books?search=zzzznotfound")
    assert response.status_code == 200
    assert response.get_json() == []


def test_category_filter(client):
    create_book(client, title="Spring Boot in Action", author="Craig Walls", category="Programming")
    create_book(client, title="The Phoenix Project", author="Gene Kim", category="Fiction")

    response = client.get("/api/books?category=Programming")
    assert response.status_code == 200
    books = response.get_json()
    assert len(books) == 1
    assert all(b["category"] == "Programming" for b in books)


def test_category_filter_is_case_insensitive(client):
    create_book(client, title="A Book", author="An Author", category="Fiction")
    response = client.get("/api/books?category=fiction")
    assert response.status_code == 200
    assert len(response.get_json()) == 1


# --- Categories endpoint --------------------------------------------------

def test_categories_lists_distinct_categories(client):
    create_book(client, title="Clean Code", author="Martin", category="Programming")
    create_book(client, title="Refactoring", author="Fowler", category="Programming")
    create_book(client, title="1984", author="Orwell", category="Fiction")

    response = client.get("/api/categories")
    assert response.status_code == 200
    assert sorted(response.get_json()) == ["Fiction", "Programming"]


def test_categories_are_independent_of_the_book_filter(client):
    """The dropdown must keep offering every category after filtering.

    The frontend fetches this endpoint separately from the book list, so
    it must not be narrowed down by a category filter.
    """
    create_book(client, title="Clean Code", author="Martin", category="Programming")
    create_book(client, title="1984", author="Orwell", category="Fiction")

    response = client.get("/api/categories")
    assert response.status_code == 200
    assert sorted(response.get_json()) == ["Fiction", "Programming"]


def test_categories_empty_when_no_books(client):
    response = client.get("/api/categories")
    assert response.status_code == 200
    assert response.get_json() == []


def test_categories_reflect_deleted_books(client):
    book_id = create_book(client, title="Ephemeral", author="Nobody", category="Temp")
    assert "Temp" in client.get("/api/categories").get_json()

    client.delete(f"/api/books/{book_id}")
    assert "Temp" not in client.get("/api/categories").get_json()


# --- General API behaviour ------------------------------------------------

def test_health_endpoint(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.get_json() == {"status": "ok"}


def test_error_responses_are_json(client):
    for response in (
        client.get("/api/books/9999"),
        client.post("/api/books", json={}),
        client.get("/api/books/does-not-exist"),
    ):
        assert response.status_code >= 400
        assert response.is_json
        assert "error" in response.get_json()


def test_unknown_route_returns_json_404(client):
    response = client.get("/api/not-a-real-endpoint")
    assert response.status_code == 404
    assert response.is_json
    assert "error" in response.get_json()
