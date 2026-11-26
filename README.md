# Skillmate

Вебзастосунок каталогу digital-спеціалістів: клієнтська частина (HTML, CSS, JavaScript), сервер на Node.js і Express, база даних SQLite, REST API.

Лабораторна робота №5 «Розроблення вебзастосунку з використанням технологій вайбкодингу».

## Запуск локально

Потрібен Node.js 22.13 або новіший (https://nodejs.org, версія LTS).

1. Встановити залежності: `npm install`
2. Скопіювати `.env.example` у `.env` і задати `ADMIN_TOKEN` (довгий випадковий рядок).
3. Запустити сервер: `npm start`
4. Відкрити http://localhost:3000 (каталог) і http://localhost:3000/admin.html (панель модератора).
5. Запустити автоматичні тести: `npm test`

## Структура

- `server.js` точка входу, запуск сервера
- `src/app.js` налаштування Express, middleware, обробка помилок
- `src/routes.js` маршрути REST API
- `src/validation.js` перевірка вхідних даних
- `src/security.js` заголовки безпеки, обмеження запитів, перевірка токена
- `src/db.js` схема бази даних SQLite і початкові дані
- `public/` клієнтська частина (index.html, admin.html, css, js)
- `tests/api.test.js` автоматичні тести API

## REST API

| Метод | Маршрут | Опис | Доступ |
|-------|---------|------|--------|
| GET | /api/health | перевірка роботи сервера | публічний |
| GET | /api/specialists | список опублікованих (параметри q, price, exp, city, format) | публічний |
| GET | /api/specialists?status=all | усі записи, включно із заявками | токен |
| GET | /api/specialists/:id | один опублікований запис | публічний |
| POST | /api/specialists | створення заявки (статус pending) | публічний, ліміт 5 на хвилину |
| PUT | /api/specialists/:id | часткове оновлення, публікація | токен |
| DELETE | /api/specialists/:id | видалення | токен |

Токен передається в заголовку `X-Admin-Token`.

## Розгортання на Render

1. Завантажити проєкт у репозиторій GitHub.
2. На https://render.com створити New, Web Service, обрати репозиторій.
3. Build Command: `npm install`, Start Command: `npm start`.
4. У розділі Environment додати змінні `ADMIN_TOKEN` та `NODE_VERSION` зі значенням `22`.
5. Після розгортання відкрити адресу виду https://skillmate-app.onrender.com.

На безкоштовному тарифі файлова система тимчасова: після перезапуску база повертається до початкових даних.
