# Test Strategy

## Goal

Validate business logic, API contract behavior, and integration between application layers.

## Pyramid

- Unit tests (`tests/unit`):
  - deterministic business rules, status transitions.
- API tests (`tests/api`):
  - auth, ACL, negative auth paths, menu CRUD and public read, orders isolation and status rules, payments and idempotency.
- Integration tests (`tests/integration`):
  - event handling and persistence interaction.
- E2E smoke (`tests/e2e`):
  - critical user path: login → create menu item → order → payment.
- API tests also cover admin-only views such as `GET /api/orders/all` with enriched customer fields.

## Principles

- Deterministic data setup.
- Isolation between test cases.
- Fast feedback loop.
- Minimal flaky behavior by replacing external broker calls in API/unit contexts.

## Reporting

- Pytest writes results to `allure-results`.
- CI uploads `allure-results` as artifact.
