# NovaBite Food Delivery Web Application (Backend + QA Automation)

![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.110%2B-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker%20Compose-ready-2496ED?logo=docker&logoColor=white)
![Pytest](https://img.shields.io/badge/Tests-pytest-0A9EDC?logo=pytest&logoColor=white)

Production-like pet project focused on backend quality and QA automation for a food delivery domain.
Now includes a full-featured frontend dashboard for customer and admin workflows.

## Table of contents

- [Stack](#stack)
- [Features](#features)
- [Quick review (3 minutes)](#quick-review-3-minutes)
- [For reviewers](#for-reviewers)
- [Demo credentials](#demo-credentials)
- [Recent improvements](#recent-improvements)
- [Quick start](#quick-start)
- [Frontend demo flow](#frontend-demo-flow)
- [QA commands](#qa-commands)
- [Project structure](#project-structure)
- [Docs](#docs)
- [CI](#ci)

## Stack

- Python 3.11+
- FastAPI + Pydantic v2
- SQLAlchemy 2 + Alembic
- PostgreSQL
- RabbitMQ
- Pytest + Allure
- Docker Compose
- GitHub Actions

## Features

- JWT authentication with user roles (`admin`, `customer`); profile contact fields (`phone`, `delivery_address`) via `PUT /api/users/me` (and `PATCH /api/users/me` compatibility).
- Frontend dashboard with role-aware navigation and state.
- Multi-page frontend: landing (`/`), auth (`/auth`), operator workspace (`/workspace`), and customer-facing delivery UI (`/app-v2`, English copy).
- Menu API with admin-only write operations; optional dish photo via `POST /api/menu/upload-image` (alias `POST /api/menu/images`) and `image_url` on create/update.
- Admin menu management UI: create, edit, delete.
- Order creation and status workflow.
- Payment processing with idempotency key.
- Async status updates via RabbitMQ consumer.
- Product-style UX: filters, search, sort, pagination, sticky table headers.
- Action menus in order rows and quick payment-fill flow.
- Skeleton loading states and toast notifications for smoother interactions.
- Swagger/OpenAPI documentation.
- Test pyramid: unit (order rules), broad API coverage (auth, menu CRUD, orders ACL, payments), integration (RabbitMQ consumer handler), e2e smoke (full flow).

## Quick review (3 minutes)

1. Start the app with Docker:
   - `docker compose up --build`
2. Open:
   - [http://localhost:8000/app-v2](http://localhost:8000/app-v2)
   - [http://localhost:8000/workspace](http://localhost:8000/workspace)
   - [http://localhost:8000/docs](http://localhost:8000/docs)
3. Login with demo accounts below.
4. Customer path: menu -> cart -> place order -> payment.
5. Admin path: menu CRUD -> All orders -> status update.

## For reviewers

- Primary UI: [http://localhost:8000/app-v2](http://localhost:8000/app-v2)
- Secondary UI (workspace): [http://localhost:8000/workspace](http://localhost:8000/workspace)
- API docs: [http://localhost:8000/docs](http://localhost:8000/docs)
- Fast verification checklist: `docs/smoke-checklist.md`
- API scenario checklist: `docs/api-scenarios.md`

## Demo credentials

- `customer@example.com` / `strongpass123`
- `admin@example.com` / `strongpass123`

## Recent improvements

- Fixed `405 Method Not Allowed` edge-cases for profile save and menu image upload (with compatible API routes/methods).
- Unified product naming across frontend to `NovaBite v2`.
- Enriched admin order visibility with customer phone and delivery address fields.
- Improved admin UX with internal scrolling for large `All orders` lists.
- Added focused smoke documentation for quick release validation.

## Frontend demo flow

1. Open the landing page and go to **Sign In** (or open `/workspace` / `/app-v2` directly; unauthenticated users are sent to `/auth?next=…` and return after login).
2. Use demo credentials from the auth page helper buttons (or from the section above).
3. **Workspace** (`/workspace`): classic dashboard — customer: menu → cart → place order → pay; admin: menu CRUD and **All orders** table (order rows can show linked customer name/email when loaded from `GET /api/orders/all`).
4. **NovaBite v2** (`/app-v2`): English, streamlined client flow; admin block lists all orders with customer fields from the API (including phone and delivery address when set).

## Required applications (Windows)

1. Git
2. Python 3.11+ (3.12 is also fine)
3. Docker Desktop (with WSL2 backend enabled)
4. Cursor or VS Code
5. Java JRE/JDK (for local `allure serve`)

Optional but useful:
- Postman or Insomnia
- DBeaver or pgAdmin

## Quick start

1) Copy environment:

```bash
cp .env.example .env
```

2) Start infrastructure and app:

```bash
docker compose up --build
```

3) Open:
- Web app: [http://localhost:8000](http://localhost:8000)
- Delivery UI: [http://localhost:8000/app-v2](http://localhost:8000/app-v2)
- Workspace: [http://localhost:8000/workspace](http://localhost:8000/workspace)
- API docs: [http://localhost:8000/docs](http://localhost:8000/docs)
- RabbitMQ UI: [http://localhost:15672](http://localhost:15672) (`guest/guest`)

## Local dev (without Docker app container)

```bash
python -m pip install -e .[dev]
python -m uvicorn src.main:app --reload
```

Run consumer in another terminal:

```bash
python -m src.consumers.order_status_consumer
```

## Database migrations

```bash
python -m alembic upgrade head
```

## QA commands

```bash
python -m ruff check .
python -m black --check .
python -m pytest
```

Allure results are written to `allure-results/`.

## Project structure

- `src/api/` - API routers aggregation
- `src/apps/users/` - auth and users domain
- `src/apps/menu/` - menu domain
- `src/apps/orders/` - order domain
- `src/apps/payments/` - payment domain
- `src/consumers/` - RabbitMQ consumers
- `src/core/` - settings, security, dependencies
- `src/db/` - SQLAlchemy base/session and model imports
- `frontend/` - HTML/CSS/JS frontend application
- `tests/` - test pyramid
- `docs/` - reviewer docs (architecture, API scenarios, smoke checklist, test strategy)

## Docs

- `docs/architecture.md` - system overview and domain boundaries.
- `docs/api-scenarios.md` - key API scenarios for manual validation.
- `docs/smoke-checklist.md` - fast release smoke checklist.
- `docs/test-strategy.md` - test pyramid and QA approach.

## CI

GitHub Actions workflow runs:
- lint (`ruff`, `black --check`)
- tests (`pytest`)
- allure-results artifact upload
