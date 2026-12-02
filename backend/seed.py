"""Seed script: creates the database schema and inserts 10 sample books.

Usage:
    python seed.py

The books table is cleared first so the script can be run repeatedly
during development and always leave the same 10 books in place.
"""
from datetime import datetime, timezone

from app import create_app
from app.db import get_db, init_db

SAMPLE_BOOKS = [
    ("The Pragmatic Programmer", "Andrew Hunt & David Thomas", "Programming", 1999),
    ("Clean Code", "Robert C. Martin", "Programming", 2008),
    ("Design Patterns", "Erich Gamma et al.", "Software Engineering", 1994),
    ("The Lean Startup", "Eric Ries", "Business", 2011),
    ("Sapiens", "Yuval Noah Harari", "History", 2011),
    ("Atomic Habits", "James Clear", "Self Help", 2018),
    ("1984", "George Orwell", "Fiction", 1949),
    ("To Kill a Mockingbird", "Harper Lee", "Fiction", 1960),
    ("The Alchemist", "Paulo Coelho", "Fiction", 1988),
    ("Introduction to Algorithms", "Cormen, Leiserson, Rivest, Stein", "Algorithms", 2009),
]


def seed():
    """Reset the books table and insert the sample books."""
    app = create_app()
    with app.app_context():
        db = get_db()
        init_db()
        db.execute("DELETE FROM books")

        now = datetime.now(timezone.utc).isoformat()
        for title, author, category, year in SAMPLE_BOOKS:
            db.execute(
                """
                INSERT INTO books
                (title, author, category, published_year, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (title, author, category, year, now),
            )
        db.commit()

        count = db.execute("SELECT COUNT(*) AS c FROM books").fetchone()["c"]
        print(f"Seeded {count} books into the database.")


if __name__ == "__main__":
    seed()
