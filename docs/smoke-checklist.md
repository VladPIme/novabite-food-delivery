# NovaBite Smoke Checklist

Короткий ручной чек после изменений в backend/frontend.
Цель: за 5-10 минут убедиться, что критичный функционал жив.

## 0) Pre-check

1. Запуск:
   - `docker compose up --build`
2. Открыть:
   - `http://localhost:8000/app-v2`
   - `http://localhost:8000/workspace`
3. Сделать hard refresh страницы:
   - `Ctrl+F5`

## 1) Auth + Branding

1. Открыть `http://localhost:8000/auth`.
2. Проверить, что в UI и ссылках нет старого названия `Delivery app`.
3. Ожидаемо: отображается `NovaBite v2`.

## 2) Upload photo (admin)

1. Войти как `admin`.
2. В `NovaBite v2` -> `Admin` -> `Menu management` выбрать фото и создать блюдо.
3. Ожидаемо:
   - нет `405 Method Not Allowed`;
   - блюдо создается;
   - фото отображается в карточке/списке.
4. Дополнительно (API): `POST /api/menu/upload-image` и `POST /api/menu/images` возвращают `200` и `{ "url": "/static/uploads/menu/..." }`.

## 3) Save profile contact (customer)

1. Войти как `customer`.
2. Открыть профиль, заполнить `phone` и `delivery_address`, нажать `Save contact`.
3. Ожидаемо:
   - нет `405 Method Not Allowed`;
   - контакт сохраняется;
   - после повторного открытия профиля поля заполнены.
4. Дополнительно (API): `PUT /api/users/me` работает; fallback через `PATCH /api/users/me` не ломает сохранение.

## 4) Admin orders visibility

1. Создать заказ от `customer`.
2. Войти как `admin` и открыть `All orders`:
   - в `app-v2` (карточки),
   - в `workspace` (таблица).
3. Ожидаемо:
   - видны `customer_full_name`, `customer_email`, `customer_phone`, `customer_delivery_address` (если заполнены);
   - при пустом адресе показывается корректный fallback.

## 5) Scroll behavior for All orders

1. Создать/иметь много заказов (больше высоты экрана).
2. Открыть `All orders`.
3. Ожидаемо:
   - список скроллится внутри блока;
   - страница не растягивается бесконечно вниз.

## 6) API sanity

1. `GET /health` -> `200`.
2. `GET /api/orders/all` от `admin` -> `200`.
3. `GET /api/orders/all` от `customer` -> `403`.
4. Ожидаемо: role-based доступ работает корректно.

## 7) Regression quick pass

1. `customer`: menu -> cart -> place order -> payment.
2. `admin`: update status (валидный переход).
3. Ожидаемо: статусы меняются по allowed transitions, UI не падает.

## 8) Automated check

1. Запустить:
   - `python -m pytest -q`
2. Ожидаемо: все тесты green.
