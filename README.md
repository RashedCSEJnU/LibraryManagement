# Library Book Manager

A full-stack library management application for managing a book catalogue, tracking borrowing, and returning books.

| Layer     | Stack                                          |
| --------- | ---------------------------------------------- |
| Backend   | Python 3.13+ · Flask 3.1 · SQLite              |
| Frontend  | AngularJS 1.8.3 · Bootstrap 5                 |
| Testing   | pytest (36 tests) · Karma + Jasmine (24 tests) |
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
2. **Filter by category** — dropdown filter populated dynamically from the data, defaulting to "All categories".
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

The dev server also accepts a port argument, for example `python3 serve.py 9000`. If the port is already taken it reports the process holding it instead of failing with a traceback.

#### Routing

The app uses AngularJS **hashbang routing**, so the browser URL carries the route in the fragment:

| URL                       | Screen                     |
| ------------------------- | -------------------------- |
| `http://localhost:8080/`  | redirects to `#!/books`    |
| `http://localhost:8080/#!/books` | book list          |
| `http://localhost:8080/#!/books/new` | add-book form  |
| `http://localhost:8080/#!/books/<id>/edit` | edit-book form |

Opening the bare root redirects to `#!/books` because there is no landing route — the book list is the default screen. The hashbang prefix is deliberate: it means the static server needs no SPA rewrite rules, so the Nginx image, Docker Compose, and the local `serve.py` all serve the app without extra configuration.

#### Troubleshooting

**The page loads but the changes I just made are not showing.**

The dev server sends no cache-busting headers, so the browser may serve a stale copy of the JavaScript. Hard-reload the page (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd> in Chrome) after editing anything under `frontend/`.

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
│   ├── test_app.py            # pytest suite — 36 tests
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
│   │   └── services/tests/
│   │       ├── bookService.test.js        # Karma/Jasmine unit tests
│   │       └── controllers.test.js         # Karma/Jasmine controller tests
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
| GET    | `/api/categories`               | 200     | —                                         |
| GET    | `/api/health`                   | 200     | —                                         |
| GET    | `/`                             | 200     | —                                         |

### Filtering

`GET /api/books` accepts two optional query parameters, and both may be combined:

| Parameter  | Behaviour                                                        |
| ---------- | ---------------------------------------------------------------- |
| `search`   | Case-insensitive substring match against the **title or author**. |
| `category` | Exact category match (case-insensitive).                          |

Omitting `category` — or passing it empty — returns books of every category. This is what the "All categories" entry in the filter dropdown sends.

`GET /api/categories` returns the distinct categories across **all** books, as a JSON array of strings:

```json
["Business", "Fiction", "General", "History", "Programming", "Self Help"]
```

It is deliberately not derived from a filtered book list: the frontend needs the full set so the filter dropdown keeps offering every category after one has been selected.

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
curl "http://127.0.0.1:5000/api/books?search=clean&category=Programming"

# Distinct categories, for the filter dropdown
curl http://127.0.0.1:5000/api/categories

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

### The Category Filter Dropdown

Both the list filter and the add/edit form render their category dropdown from an explicitly built list of `{ label, value }` options, rather than letting `ng-options` derive it.

This is deliberate. With `ng-options`, AngularJS takes over the entire `<select>` and rebuilds its `<option>` elements, so a hand-written "All categories" option is not a real entry — it only influences how an unmatched model value is rendered. Because the filter's model starts as the empty string (the value that means "no filter"), and the empty string is not a member of the categories array, AngularJS inserts a synthetic *unknown option* at the top of the list. Being first, it becomes the selected one and renders with an empty label, so the dropdown appears blank. Deriving the options by hand keeps "All categories" a genuine, selectable first entry, and gives every option the plain category string as its value instead of the `string:Fiction` form `ng-options` produces.

The options are always rebuilt from the full category list, so selecting a category never narrows the dropdown — the user can always switch to a different one, or back to "All categories".

---

## Testing

### Backend — pytest

```bash
cd backend
pip install -r requirements.txt
pytest -v
```

All **36 tests pass**. Each test runs against its own temporary SQLite database, so the suite never touches development data and remains independent of execution order.

```
============================= test session starts ==============================
platform linux -- Python 3.14.4, pytest-8.3.4
collected 36 items

test_app.py::test_add_book_returns_201 PASSED                            [  2%]
test_app.py::test_invalid_input_returns_400 PASSED                       [ 25%]
test_app.py::test_borrow_same_book_twice_returns_409 PASSED              [ 50%]
...
============================== 36 passed in 0.39s ==============================
```

### Frontend — Karma + Jasmine

```bash
cd frontend
npm install
CHROME_BIN=$(which google-chrome) npm test
```

All **24 tests pass**. These are unit tests for `BookService` and for the two controllers, using `$httpBackend` to stub the API, so the Flask backend does not need to be running. If Chrome is not on your `PATH`, set `CHROME_BIN` to its location, or change the `browsers` entry in `karma.conf.js` to `ChromeHeadless`.

The controller tests are regression tests for a class of AngularJS bug worth knowing about: `ng-if` and `ng-repeat` each create a **child scope**, so a form controller published onto a child scope, or text typed into a repeated input, is not visible on the controller's own scope. The templates therefore pass the values in explicitly (`save(bookForm)`, `confirmBorrow(book, borrowerInput)`) instead of relying on the controller reading them from `$scope`.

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

**Category dropdown options are built explicitly, not derived by `ng-options`.** See [The Category Filter Dropdown](#the-category-filter-dropdown) for why: `ng-options` discards a hand-written "All categories" option and substitutes a blank synthetic entry, which made the filter appear empty.

**The frontend treats the API as the source of truth for validation.** The browser-side checks are a fast feedback layer only; every rule is re-enforced server-side.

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

The work was reviewed, corrected, and verified by hand rather than accepted as generated. The bugs found and fixed manually during browser and test verification were:

- a script load-order issue in `index.html` that broke module registration;
- an edit-form prefill bug caused by replacing a bound object in the controller;
- two AngularJS child-scope bugs, where a form controller and a repeated borrower input were invisible to their controllers;
- a blank category filter dropdown, caused by `ng-options` discarding the hand-written "All categories" option and substituting a blank synthetic entry;
- two defects in the controller test file, which had been written but never included in the Karma configuration and therefore had never been executed.

Every test in both suites was run and passes, and every endpoint was exercised manually with `curl` and in a real browser.
