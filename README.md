# Library Book Manager

A full-stack library management application for managing a book catalogue, tracking borrowing, and returning books.

| Layer     | Stack                                          |
| --------- | ---------------------------------------------- |
| Backend   | Python 3.13+ · Flask 3.1 · SQLite              |
| Frontend  | AngularJS 1.8.3 · Bootstrap 5                 |
| Testing   | pytest (32 tests) · Karma + Jasmine (12 tests) |
| Deployment | Docker Compose (Flask + Nginx)                |

---

## Table of Contents

- [Features](#features)
- [Quick Start](#quick-start)
- [Project Structure](#project-structure)
- [API Reference](#api-reference)
- [Frontend](#frontend)
- [Testing](#testing)
- [Docker Compose](#docker-compose)
- [Design Decisions](#design-decisions)
- [Future Improvements](#future-improvements)
- [Contributing](#contributing)
- [AI Tools Disclosure](#ai-tools-disclosure)

---

## Features

The application provides the following capabilities:

1. **List and search** — browse all books, with search across title and author.
2. **Filter by category** — dropdown filter populated dynamically from the data.
3. **Add and edit** — create new books and edit existing ones, with inline validation.
4. **Borrow and return** — record a borrower's name and mark a book available again.
5. **Delete** — remove a book from the catalogue.

### Business Rules

Validation is enforced server-side as the single source of truth:

- `title` and `author` are required.
- `published_year` must be an integer between `1900` and the current year.
- A book that is already borrowed **cannot** be borrowed again → `409 Conflict`.
- A borrowed book **cannot** be deleted until it is returned → `409 Conflict`.
- Returning a book that is not currently borrowed → `409 Conflict`.
- Every response, including errors, is JSON. Malformed input never yields a `500`.

---

## Quick Start

### Prerequisites

- Python 3.13 or newer
- Node.js 18 or newer (only needed to run the frontend test suite)
- Optionally Docker and Docker Compose

### 1. Backend

```bash
cd backend

python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate

pip install -r requirements.txt

python seed.py                    # creates the database with 10 sample books
python run.py                     # serves the API on http://127.0.0.1:5000
```

Leave this running in its own terminal.

### 2. Frontend

In a second terminal:

```bash
cd frontend
python3 serve.py                  # serves on http://localhost:8080
```

### 3. Open the app

Open <http://localhost:8080> in a browser.

> **Open port 8080, not 5000.** Port 5000 serves the JSON API only — it has no HTML to show. The dev server on 8080 serves the page and proxies `/api` to the backend, so the browser only ever talks to a single origin and no CORS configuration is required during development.

If the backend runs on a different machine, point the dev server at it:

```bash
BACKEND_URL=http://10.0.0.5:5000 python3 serve.py
```

#### Troubleshooting

**`400 Bad request version` appears in the Flask log, with binary gibberish in the request line.**

The browser opened an **HTTPS** connection to the Flask dev server, which only speaks plain HTTP. The binary characters in the log are a TLS handshake being rejected — they are not an application error. Open the app over `http://localhost:8080`, not `https://`, and make sure you are on port 8080 rather than 5000.

**`Cannot reach the server. Check the backend is running.`**

The frontend is up but Flask is not. Start the backend (`python run.py` in `backend/`) and confirm <http://localhost:8080/api/books> returns JSON.

**The page loads but the book list stays empty.**

Check the browser console for a failed `/api/books` request, then request <http://localhost:8080/api/books> directly. If it 404s or 502s, the proxy cannot reach Flask — check that Flask is listening on port 5000 and that `BACKEND_URL` points at it.

---

## Project Structure

```
library-book-manager/
├── backend/
│   ├── app/
│   │   ├── __init__.py        # Flask app factory, CORS, JSON error handlers
│   │   ├── db.py              # SQLite connection, schema initialisation, row mapping
│   │   ├── routes.py          # All API endpoints
│   │   ├── schema.sql         # books table definition and indexes
│   │   └── validators.py      # JSON parsing and field validation
│   ├── seed.py                # Populates the database with sample data
│   ├── test_app.py            # pytest suite — 32 tests
│   ├── run.py                 # Entry point (binds 0.0.0.0:5000)
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── css/styles.css
│   ├── js/
│   │   ├── app.js             # Module definition and ngRoute configuration
│   │   ├── config.js          # API base-URL resolver
│   │   ├── services/bookService.js        # All HTTP calls
│   │   ├── controllers/bookListController.js
│   │   ├── controllers/bookFormController.js
│   │   └── tests/bookService.test.js      # Karma/Jasmine unit tests — 12 tests
│   ├── views/
│   │   ├── book-list.html
│   │   └── book-form.html
│   ├── index.html
│   ├── package.json
│   ├── karma.conf.js
│   ├── nginx.conf
│   ├── serve.py               # Development server: static files + /api proxy
│   └── Dockerfile
├── docker-compose.yml
├── .gitignore
└── README.md
```

---

## API Reference

Base URL: `http://127.0.0.1:5000`

| Method | Path                            | Success | Error Status Codes                        |
| ------ | ------------------------------- | ------- | ----------------------------------------- |
| GET    | `/api/books`                    | 200     | —                                         |
| GET    | `/api/books?search=&category=`  | 200     | —                                         |
| POST   | `/api/books`                    | 201     | 400                                       |
| GET    | `/api/books/<id>`               | 200     | 404                                       |
| PUT    | `/api/books/<id>`               | 200     | 400, 404                                  |
| DELETE | `/api/books/<id>`               | 204     | 404, 409 (book is borrowed)               |
| POST   | `/api/books/<id>/borrow`        | 200     | 400, 404, 409 (already borrowed)          |
| POST   | `/api/books/<id>/return`        | 200     | 404, 409 (already available)              |
| GET    | `/api/health`                   | 200     | —                                         |
| GET    | `/`                             | 200     | —                                         |

### Request and Response Format

**Create or update a book:**

```json
{
  "title": "Clean Code",
  "author": "Robert C. Martin",
  "category": "Programming",
  "published_year": 2008
}
```

**Errors** always use a consistent shape:

```json
{ "error": "Title is required" }
```

### Example Requests

```bash
# List, search and filter
curl http://127.0.0.1:5000/api/books
curl "http://127.0.0.1:5000/api/books?search=clean"
curl "http://127.0.0.1:5000/api/books?category=Fiction"

# Create a book
curl -X POST http://127.0.0.1:5000/api/books \
  -H "Content-Type: application/json" \
  -d '{"title":"Python Programming","author":"John Smith","category":"Programming","published_year":2020}'

# Borrow, attempt to borrow again (409), then return
curl -X POST http://127.0.0.1:5000/api/books/1/borrow \
  -H "Content-Type: application/json" -d '{"borrower_name":"John"}'

# Delete (204 No Content)
curl -i -X DELETE http://127.0.0.1:5000/api/books/1
```

---

## Frontend

The frontend is a static single-page application built on AngularJS 1.8.3 with `ngRoute`. Three routes are served:

- **`/books`** — book list with search, category filter, and inline borrow/return/delete actions.
- **`/books/new`**, **`/books/:id/edit`** — a shared form used for both creating and editing books.

`config.js` resolves the API base URL automatically. It returns the relative path `/api`, so the browser always calls the same origin that served the page and never issues a cross-origin or mixed-content request. The only exception is a page opened directly from disk with `file://`, where no proxy exists and it falls back to an absolute `http://localhost:5000/api`.

Because every deployment this project ships — the Nginx image, Docker Compose, and the local `serve.py` — proxies `/api` to the backend, this single rule is correct everywhere. Any static file server works, provided the backend is reachable:

```bash
python3 -m http.server 8000 --directory frontend
```

---

## Testing

### Backend — pytest

```bash
cd backend
pip install -r requirements.txt
pytest -v
```

All **32 tests pass**. Each test runs against its own temporary SQLite database, so the suite never touches development data and remains independent of execution order.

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

### Frontend — Karma + Jasmine

```bash
cd frontend
npm install
CHROME_BIN=$(which google-chrome) npm test
```

All **12 tests pass**. These are unit tests for `BookService` that use `$httpBackend` to stub the API, so the Flask backend does not need to be running. If Chrome is not on your `PATH`, set `CHROME_BIN` to its location, or change the `browsers` entry in `karma.conf.js` to `ChromeHeadless`.

---

## Docker Compose

```bash
docker compose up --build
```

| Service    | URL                                             |
| ---------- | ----------------------------------------------- |
| Frontend   | <http://localhost:8080>                         |
| Backend    | <http://localhost:5000>                         |
| API proxy  | <http://localhost:8080/api>                     |

The seed script runs automatically when the backend container starts.

---

## Design Decisions

**The API is the source of truth for validation.** The frontend performs validation too, but only as a fast feedback layer for the user. Every rule is enforced on the server, so the API behaves correctly regardless of which client calls it.

**Borrowing and returning use a conditional `UPDATE`.** The borrow statement is `UPDATE books SET is_borrowed = 1 ... WHERE id = ? AND is_borrowed = 0`. The availability check and the state change occur in a single statement, so two concurrent requests to borrow the same book cannot both succeed — the second matches no row and receives a `409`. The return endpoint mirrors this with `AND is_borrowed = 1`.

**All SQL is parameterised.** User input is always supplied as a bound parameter and never concatenated into a query string.

**One database connection per request.** The connection is stored on Flask's `g` object and closed when the request context tears down.

**All HTTP calls live in `BookService`.** Controllers depend on it through AngularJS dependency injection and contain no `$http` calls, keeping HTTP details in one place and making the service straightforward to test in isolation.

**An app factory rather than a module-level app.** `create_app()` allows the test suite to build an independent application with its own database path.

**Uniform JSON errors.** Application-wide error handlers convert every failure — including unroutable paths — into a consistent JSON payload, so clients never have to parse an HTML error page.

---

## Future Improvements

- **Pagination and sorting** for `GET /api/books` (`page`, `per_page`, `sort`).
- **Authentication and authorisation**, so only librarians can add, edit, delete, or borrow books.
- **Production WSGI server** — replace the Flask development server with Gunicorn.
- **End-to-end tests** with Cypress, plus a CI pipeline running both test suites.
- **Richer metadata** — book cover images, ISBN, and descriptions.
- **Operational hardening** — rate limiting, structured logging, and request IDs.
- **Borrow history**, so past borrowers are not lost when a book is returned.
- **Due dates and overdue tracking** to complete the borrowing workflow.

---

## Contributing

Contributions are welcome. A few conventions this project follows:

- **Backend code lives in `backend/app/`**, with route handlers in `routes.py` and validation logic in `validators.py`.
- **New endpoints need tests.** The pytest suite lives in `backend/test_app.py`. The `client` fixture creates a temporary SQLite database per test, so tests never touch development data.
- **Frontend HTTP calls go through `BookService`.** Controllers should not contain `$http` calls.
- **Keep responses JSON.** Use the existing error handlers so clients always receive `{ "error": "..." }`.
- Run both suites before opening a pull request:

```bash
cd backend && pytest -v
cd frontend && npm test
```

---

## AI Tools Disclosure

This project was implemented with the assistance of an AI tool (Puku CLI), used to scaffold files, draft the initial implementation, and check edge cases.

The work was reviewed, corrected, and verified by hand rather than accepted as generated. Two bugs found during browser testing were fixed manually: a script load-order issue in `index.html` that broke module registration, and an edit-form prefill bug caused by replacing a bound object in the controller. Every test in both suites was run and passes, and every endpoint was exercised manually with `curl` and in a real browser.
