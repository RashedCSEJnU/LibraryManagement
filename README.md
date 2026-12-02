# Library Book Manager

A full-stack Library Book Manager built as part of the **Caretutors Technologies Ltd – Software Engineer Assessment (Part 1)**.

- **Backend:** Python 3.13+ / Flask 3.1 / SQLite (REST API, JSON-only errors, CORS enabled)
- **Frontend:** AngularJS 1.8.3 + Bootstrap 5 (responsive SPA)

---

## Features

The five user stories from the brief:

1. **List and search** – see all books, search by title or author.
2. **Filter by category** – dropdown filter, populated from the data.
3. **Add and edit** – create a new book or edit an existing one, with inline validation.
4. **Borrow and return** – mark a book as borrowed by entering the borrower's name, and mark it returned.
5. **Delete** – remove a book.

Business rules enforced on the server:

- `title` and `author` are required.
- `published_year` must be an integer between `1900` and the current year.
- A book that is already borrowed **cannot** be borrowed again (`409`).
- A borrowed book **cannot** be deleted until it is returned (`409`).
- Returning a book that is not borrowed returns `409`.
- Every response, including errors, is JSON. Bad input never produces a `500`.

---

## Project Structure

```
library-book-manager/
├── backend/
│   ├── app/
│   │   ├── __init__.py        # Flask app factory, CORS, JSON error handlers
│   │   ├── db.py              # SQLite connection, schema init, row -> dict
│   │   ├── routes.py          # All API endpoints
│   │   ├── schema.sql         # books table and indexes
│   │   └── validators.py      # JSON parsing and field validation
│   ├── seed.py                # Seeds 10 sample books
│   ├── test_app.py            # pytest suite (32 tests)
│   ├── run.py                 # Entry point (0.0.0.0:5000)
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── css/styles.css
│   ├── js/
│   │   ├── app.js             # module + ngRoute configuration
│   │   ├── config.js          # API base-url resolver
│   │   ├── services/bookService.js        # all HTTP calls
│   │   ├── controllers/bookListController.js
│   │   ├── controllers/bookFormController.js
│   │   └── tests/bookService.test.js      # Karma/Jasmine unit tests
│   ├── views/
│   │   ├── book-list.html
│   │   └── book-form.html
│   ├── index.html
│   ├── package.json
│   ├── karma.conf.js
│   ├── nginx.conf
│   ├── serve.py               # dev server: static files + /api proxy
│   └── Dockerfile
├── docker-compose.yml
├── .gitignore
└── README.md
```

---

## Backend Setup

```bash
cd backend

# Create and activate a virtual environment
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate

pip install -r requirements.txt

# Create the database and insert 10 sample books
python seed.py

# Run the API server
python run.py
```

The API is then available at <http://127.0.0.1:5000>.

### API Endpoints

| Method | Path                          | Success | Error cases                        |
|--------|-------------------------------|---------|------------------------------------|
| GET    | `/api/books`                  | 200     | —                                  |
| GET    | `/api/books?search=&category=`| 200     | —                                  |
| POST   | `/api/books`                  | 201     | 400 (validation)                   |
| GET    | `/api/books/<id>`             | 200     | 404                                |
| PUT    | `/api/books/<id>`             | 200     | 400, 404                           |
| DELETE | `/api/books/<id>`             | 204     | 404, 409 (borrowed)                |
| POST   | `/api/books/<id>/borrow`      | 200     | 400, 404, 409 (already borrowed)   |
| POST   | `/api/books/<id>/return`      | 200     | 404, 409 (already available)       |

A `GET /api/health` endpoint is also available for checking the service is up.

Example book JSON:

```json
{
  "title": "Clean Code",
  "author": "Robert C. Martin",
  "category": "Programming",
  "published_year": 2008
}
```

Errors are always shaped like this:

```json
{ "error": "Title is required" }
```

### Example requests

```bash
# List, search and filter
curl http://127.0.0.1:5000/api/books
curl "http://127.0.0.1:5000/api/books?search=clean"
curl "http://127.0.0.1:5000/api/books?category=Fiction"

# Add a book
curl -X POST http://127.0.0.1:5000/api/books \
  -H "Content-Type: application/json" \
  -d '{"title":"Python Programming","author":"John Smith","category":"Programming","published_year":2020}'

# Borrow, then try again (409), then return
curl -X POST http://127.0.0.1:5000/api/books/1/borrow \
  -H "Content-Type: application/json" -d '{"borrower_name":"John"}'

# Delete (204, empty body)
curl -i -X DELETE http://127.0.0.1:5000/api/books/1
```

---

## Frontend Setup

The frontend is a static SPA. Serve it through a dev server that proxies `/api`
to the backend, so the browser never calls `localhost` directly:

```bash
cd frontend
python3 serve.py            # serves on http://localhost:8080
```

Then open <http://localhost:8080>.

> `config.js` picks the API base URL automatically: an absolute
> `http://localhost:5000/api` when opened from localhost, and a relative
> `/api` when served behind a proxy (Nginx, Docker or a live-preview proxy).

Any other static server works too, as long as the backend is reachable:

```bash
python3 -m http.server 8000 --directory frontend
```

---

## Running the Tests

### Backend

```bash
cd backend
pip install -r requirements.txt
pytest -v
```

**32 tests pass.** Each test runs against its own temporary SQLite database,
so the suite never touches the development data and the tests are independent
of each other and of execution order.

```
============================= test session starts ==============================
platform linux -- Python 3.14.4, pytest-8.3.4
collected 32 items

test_app.py::test_add_book_returns_201 PASSED                            [  3%]
test_app.py::test_invalid_input_returns_400 PASSED                       [ 25%]
test_app.py::test_borrow_same_book_twice_returns_409 PASSED              [ 50%]
...
============================== 32 passed in 0.34s ==============================
```

### Frontend

```bash
cd frontend
npm install
CHROME_BIN=$(which google-chrome) npm test
```

**12 tests pass.** These are Karma + Jasmine unit tests for `BookService`,
using `$httpBackend` to stub the API so the Flask backend does not need to be
running. If Chrome is not on your `PATH`, set `CHROME_BIN` to its location, or
change `browsers` in `karma.conf.js` to `ChromeHeadless`.

---

## Running with Docker Compose

```bash
docker compose up --build
```

- Frontend: <http://localhost:8080>
- Backend API: <http://localhost:5000> (also proxied at <http://localhost:8080/api>)

The seed script runs automatically when the backend container starts.

---

## Design Notes

**The API is the source of truth for validation.** The frontend validates too,
but only as a fast feedback layer. Every rule is enforced on the server, so
the API behaves correctly regardless of which client calls it.

**Borrowing and returning use a conditional UPDATE.** The borrow query is
`UPDATE books SET is_borrowed = 1 ... WHERE id = ? AND is_borrowed = 0`. The
availability check and the state change happen in one statement, so two
requests to borrow the same book at the same time cannot both succeed — the
second one matches no row and receives a `409`. The return endpoint mirrors
this with `AND is_borrowed = 1`.

**All SQL is parameterised.** User input is always passed as a bound
parameter, never concatenated into the query string.

**One database connection per request.** The connection is stored on Flask's
`g` object and closed when the request context is torn down.

**All HTTP calls live in `BookService`.** The controllers depend on it through
AngularJS dependency injection and contain no `$http` calls, which keeps the
HTTP details in one place and makes the service testable in isolation.

**A factory pattern instead of a module-level app.** `create_app()` lets the
tests build an independent application with its own database path.

---

## What I Would Improve With More Time

- Add **pagination and sorting** to `GET /api/books` (`page`, `per_page`, `sort`).
- Add **authentication** so only librarians can add, delete or borrow books.
- Replace the Flask development server with **Gunicorn** for production.
- Add **frontend end-to-end tests** (Cypress) and a CI pipeline running both suites.
- Add **book cover images** and richer metadata (ISBN, description).
- Add **rate limiting**, structured logging and request IDs on the API.
- Keep a **borrow history** table so past borrowers are not lost on return.
- Add a **due date** and overdue tracking to the borrowing flow.

---

## AI Tools Disclosure

This project was implemented with the help of an AI assistant (Puku CLI) used to
scaffold files, draft the initial implementation, and check edge cases.

The work was reviewed, corrected and verified by me rather than accepted as
generated. Two bugs found during browser testing were fixed by hand: a script
load order issue in `index.html` that broke the module registration, and an
edit-form prefill bug caused by replacing a bound object in the controller.
Every test in both suites was run and passes, and every endpoint was
exercised manually with `curl` and in a real browser.

All code is mine to explain and modify, which is required for Part 2.
