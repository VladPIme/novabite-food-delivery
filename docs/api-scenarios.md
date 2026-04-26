# API Scenarios

## Scenario 1: Register and login

1. `POST /api/users/register`
2. `POST /api/users/login`
3. Use bearer token in `Authorization` header
4. Optional: `PUT /api/users/me` (or `PATCH /api/users/me`) with `phone` and/or `delivery_address` for courier contact (authenticated user).

## Scenario 2: Admin creates menu item

1. Login as admin.
2. Optional: `POST /api/menu/upload-image` or `POST /api/menu/images` (multipart `file`: JPEG, PNG, or WebP, max 2 MB) -> `{ "url": "/static/uploads/menu/..." }`.
3. `POST /api/menu` with menu payload; include optional `image_url` from step 2 (must start with `/static/uploads/menu/`).
4. Validate item appears in `GET /api/menu` (response includes `image_url` when set).

## Scenario 3: Customer creates order

1. Login as customer.
2. `POST /api/orders` with menu item IDs and quantities.
3. Validate order status is `NEW`.

## Scenario 4: Process payment

1. `POST /api/payments` with `order_id` and `idempotency_key`.
2. Validate payment status (`SUCCESS` or `FAILED`).
3. Consumer updates order status asynchronously through event handling.

## Scenario 5: Idempotency check

1. Send the same `idempotency_key` twice.
2. Second request returns already existing payment entity.

## Scenario 6: Admin lists all orders (with customer identity)

1. Login as `admin`.
2. `GET /api/orders/all` with bearer token.
3. Each order in the response includes optional `customer_email`, `customer_full_name`, `customer_phone`, and `customer_delivery_address` (joined from `users`) for dispatch / support views.
4. `GET /api/orders` as `customer` still returns only that user’s orders and does not expose other customers’ data.
