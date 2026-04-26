# Architecture

## Overview

The project uses a modular monolith approach with clear domain boundaries and service/repository layers.

## Layers

- API layer: FastAPI routers and request/response schemas.
- Service layer: business rules and orchestration.
- Repository layer: SQLAlchemy data access.
- Infrastructure layer: DB session, message bus, settings.

## Main flow

```mermaid
flowchart LR
customer[Customer] --> api[FastAPI]
api --> orderService[OrderService]
orderService --> postgres[(PostgreSQL)]
orderService --> queue[(RabbitMQQueue)]
queue --> paymentService[PaymentService]
paymentService --> queue
queue --> orderStatusConsumer[OrderStatusConsumer]
orderStatusConsumer --> postgres
```

## Domain boundaries

- Users: registration, login, roles.
- Menu: create and read menu items.
- Orders: order creation, item lines, status transitions.
- Payments: idempotent payment processing and payment events.

## Presentation (frontend)

FastAPI serves static assets under `/static` and HTML shells for `/`, `/auth`, `/workspace`, and `/app-v2`. The browser calls JSON under `/api/*` with JWT; 401 responses trigger redirect to `/auth` with a safe `next` query so the user returns to the intended route after login.

## Why this architecture

- Easy to reason about for reviewers.
- Clear testing seams.
- Close to real production services while staying compact for a pet project.
