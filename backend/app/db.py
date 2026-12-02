"""Database access layer.

Keeps all SQLite concerns in one module so the route handlers only ever
deal with plain Python dicts.
"""
import os
import sqlite3

from flask import current_app, g


def get_db() -> sqlite3.Connection:
    """Return the SQLite connection for the current request.

    The connection is cached on Flask's ``g`` object so that every query
    within one request reuses the same connection instead of opening a
    new one. It is closed again by :func:`close_db` when the request
    context is torn down.
    """
    if "db" not in g:
        db_path = current_app.config["DATABASE"]
        os.makedirs(os.path.dirname(os.path.abspath(db_path)), exist_ok=True)
        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
        g.db = conn
    return g.db


def close_db(_error=None) -> None:
    """Close the request's database connection, if one was opened."""
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db() -> None:
    """Create the database tables and indexes from ``schema.sql``."""
    db = get_db()
    schema_path = os.path.join(os.path.dirname(__file__), "schema.sql")
    with open(schema_path, "r", encoding="utf-8") as schema_file:
        db.executescript(schema_file.read())
    db.commit()


def row_to_dict(row: sqlite3.Row | None) -> dict | None:
    """Convert a ``books`` row into a JSON-ready dictionary.

    SQLite has no boolean storage class, so ``is_borrowed`` is stored as
    0/1 and converted to a real boolean here for the API response.
    """
    if row is None:
        return None
    return {
        "id": row["id"],
        "title": row["title"],
        "author": row["author"],
        "category": row["category"],
        "published_year": row["published_year"],
        "is_borrowed": bool(row["is_borrowed"]),
        "borrower_name": row["borrower_name"],
        "created_at": row["created_at"],
    }
