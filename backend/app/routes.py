"""API route definitions.

All endpoints live under the ``/api`` blueprint. Every response, including
errors, is JSON.
"""
from datetime import datetime, timezone

from flask import Blueprint, jsonify, request

from .db import get_db, row_to_dict
from .validators import parse_json_object, validate_book_payload, validate_borrow_payload

bp = Blueprint("api", __name__, url_prefix="/api")


def _error(message: str, status: int):
    """Return a JSON error response."""
    return jsonify({"error": message}), status


def _now() -> str:
    """Return the current UTC timestamp in ISO 8601 format."""
    return datetime.now(timezone.utc).isoformat()


@bp.route("/books", methods=["GET"])
def list_books():
    """List books, optionally filtered by a search term and/or a category.

    ``search`` matches against the title or the author. ``category`` must
    match exactly (case-insensitively).
    """
    db = get_db()
    search = request.args.get("search", "").strip()
    category = request.args.get("category", "").strip()

    query = "SELECT * FROM books WHERE 1=1"
    params: list = []

    if search:
        query += " AND (title LIKE ? OR author LIKE ?)"
        like = f"%{search}%"
        params.extend([like, like])
    if category:
        query += " AND LOWER(category) = LOWER(?)"
        params.append(category)

    query += " ORDER BY id DESC"

    rows = db.execute(query, params).fetchall()
    return jsonify([row_to_dict(r) for r in rows]), 200


@bp.route("/categories", methods=["GET"])
def list_categories():
    """List the distinct categories that exist across all books.

    This is deliberately not derived from a filtered book list: the
    frontend needs every category so that the filter dropdown keeps
    offering all of them after one has been selected.
    """
    rows = get_db().execute(
        "SELECT DISTINCT category FROM books ORDER BY category COLLATE NOCASE"
    ).fetchall()
    return jsonify([row["category"] for row in rows]), 200


@bp.route("/books", methods=["POST"])
def create_book():
    """Add a new book."""
    data, err = parse_json_object(request)
    if err:
        return _error(err, 400)

    payload, err = validate_book_payload(data)
    if err:
        return _error(err, 400)

    db = get_db()
    cursor = db.execute(
        """
        INSERT INTO books (title, author, category, published_year, created_at)
        VALUES (?, ?, ?, ?, ?)
        """,
        (
            payload["title"],
            payload["author"],
            payload["category"],
            payload["published_year"],
            _now(),
        ),
    )
    db.commit()

    row = db.execute("SELECT * FROM books WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return jsonify(row_to_dict(row)), 201


@bp.route("/books/<int:book_id>", methods=["GET"])
def get_book(book_id: int):
    """Retrieve a single book."""
    row = get_db().execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
    if row is None:
        return _error("Book not found", 404)
    return jsonify(row_to_dict(row)), 200


@bp.route("/books/<int:book_id>", methods=["PUT"])
def update_book(book_id: int):
    """Edit an existing book."""
    db = get_db()
    row = db.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
    if row is None:
        return _error("Book not found", 404)

    data, err = parse_json_object(request)
    if err:
        return _error(err, 400)

    payload, err = validate_book_payload(data)
    if err:
        return _error(err, 400)

    db.execute(
        """
        UPDATE books
        SET title = ?, author = ?, category = ?, published_year = ?
        WHERE id = ?
        """,
        (
            payload["title"],
            payload["author"],
            payload["category"],
            payload["published_year"],
            book_id,
        ),
    )
    db.commit()

    updated = db.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
    return jsonify(row_to_dict(updated)), 200


@bp.route("/books/<int:book_id>", methods=["DELETE"])
def delete_book(book_id: int):
    """Delete a book. A borrowed book cannot be deleted until returned."""
    db = get_db()
    row = db.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
    if row is None:
        return _error("Book not found", 404)
    if row["is_borrowed"]:
        return _error("Cannot delete a borrowed book until it is returned", 409)

    db.execute("DELETE FROM books WHERE id = ?", (book_id,))
    db.commit()

    # HTTP 204 must have an empty body.
    return "", 204


@bp.route("/books/<int:book_id>/borrow", methods=["POST"])
def borrow_book(book_id: int):
    """Borrow an available book.

    The availability check and the state change are a single conditional
    UPDATE, so two simultaneous requests cannot both succeed. If no row
    was updated the book either does not exist or is already borrowed.
    """
    db = get_db()

    data, err = parse_json_object(request)
    if err:
        return _error(err, 400)

    borrower_name, err = validate_borrow_payload(data)
    if err:
        return _error(err, 400)

    cursor = db.execute(
        """
        UPDATE books
        SET is_borrowed = 1, borrower_name = ?
        WHERE id = ? AND is_borrowed = 0
        """,
        (borrower_name, book_id),
    )
    db.commit()

    if cursor.rowcount == 0:
        row = db.execute("SELECT id FROM books WHERE id = ?", (book_id,)).fetchone()
        if row is None:
            return _error("Book not found", 404)
        return _error("Book is already borrowed", 409)

    updated = db.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
    return jsonify(row_to_dict(updated)), 200


@bp.route("/books/<int:book_id>/return", methods=["POST"])
def return_book(book_id: int):
    """Return a borrowed book.

    Mirrors :func:`borrow_book`: the update only matches a row that is
    currently borrowed, so returning an available book is a 409.
    """
    db = get_db()

    cursor = db.execute(
        """
        UPDATE books
        SET is_borrowed = 0, borrower_name = NULL
        WHERE id = ? AND is_borrowed = 1
        """,
        (book_id,),
    )
    db.commit()

    if cursor.rowcount == 0:
        row = db.execute("SELECT id FROM books WHERE id = ?", (book_id,)).fetchone()
        if row is None:
            return _error("Book not found", 404)
        return _error("Book is already available (not borrowed)", 409)

    updated = db.execute("SELECT * FROM books WHERE id = ?", (book_id,)).fetchone()
    return jsonify(row_to_dict(updated)), 200
