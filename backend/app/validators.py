"""Request payload validation.

Each function returns a ``(value, error)`` tuple. On success ``error`` is
``None``; on failure ``value`` is ``None`` and ``error`` is a message
that is safe to return to the client.

Keeping validation separate from the route handlers means the rules are
defined once and can be unit tested in isolation.
"""
from datetime import datetime

from flask import Request


MIN_PUBLISHED_YEAR = 1900
MAX_TITLE_LENGTH = 200
MAX_AUTHOR_LENGTH = 150
MAX_CATEGORY_LENGTH = 80
MAX_BORROWER_LENGTH = 120


def parse_json_object(req: Request) -> tuple[dict | None, str | None]:
    """Parse the request body as a JSON object.

    Uses ``silent=True`` so a malformed or empty body returns ``None``
    instead of raising, which would otherwise turn bad client input into
    a 500 response.
    """
    raw_body = req.get_data(as_text=False)
    if not raw_body or not raw_body.strip():
        return None, "Request body is required and must be valid JSON"

    data = req.get_json(force=True, silent=True)
    if not isinstance(data, dict):
        return None, "Request body must be a valid JSON object"

    return data, None


def validate_book_payload(data: dict) -> tuple[dict | None, str | None]:
    """Validate and normalise the fields of a book.

    Title and author are required. Published year must be an integer
    between 1900 and the current year. Category is optional and defaults
    to "General".
    """
    title = data.get("title")
    if not isinstance(title, str) or not title.strip():
        return None, "Title is required"
    title = title.strip()
    if len(title) > MAX_TITLE_LENGTH:
        return None, f"Title must be {MAX_TITLE_LENGTH} characters or fewer"

    author = data.get("author")
    if not isinstance(author, str) or not author.strip():
        return None, "Author is required"
    author = author.strip()
    if len(author) > MAX_AUTHOR_LENGTH:
        return None, f"Author must be {MAX_AUTHOR_LENGTH} characters or fewer"

    raw_category = data.get("category")
    if raw_category is None:
        category = "General"
    elif not isinstance(raw_category, str):
        return None, "Category must be a string"
    else:
        category = raw_category.strip() or "General"
        if len(category) > MAX_CATEGORY_LENGTH:
            return None, f"Category must be {MAX_CATEGORY_LENGTH} characters or fewer"

    current_year = datetime.now().year
    published_year = data.get("published_year")
    if published_year is None or published_year == "":
        return None, "Published year is required"

    # bool is a subclass of int in Python, so True would pass an
    # isinstance(published_year, int) check. Reject booleans explicitly.
    if isinstance(published_year, bool) or not isinstance(published_year, int):
        return (
            None,
            f"Published year must be an integer between {MIN_PUBLISHED_YEAR} and {current_year}",
        )

    if published_year < MIN_PUBLISHED_YEAR or published_year > current_year:
        return (
            None,
            f"Published year must be between {MIN_PUBLISHED_YEAR} and {current_year}",
        )

    return {
        "title": title,
        "author": author,
        "category": category,
        "published_year": published_year,
    }, None


def validate_borrow_payload(data: dict) -> tuple[str | None, str | None]:
    """Validate the borrower name supplied when borrowing a book."""
    borrower_name = data.get("borrower_name")
    if not isinstance(borrower_name, str) or not borrower_name.strip():
        return None, "Borrower name is required"

    borrower_name = borrower_name.strip()
    if len(borrower_name) > MAX_BORROWER_LENGTH:
        return None, f"Borrower name must be {MAX_BORROWER_LENGTH} characters or fewer"

    return borrower_name, None
