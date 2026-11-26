'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/db');
const { createApp } = require('../src/app');

const TOKEN = 'test-token-123';
const valid = {
  name: 'Олена Шевченко', email: 'olena@example.com', instagram: '@olena_design',
  specialization: 'Дизайн', city: 'kyiv', format: 'online', experience: 'lt1',
  price: '15000', description: 'Створюю логотипи та візуальну айдентику для невеликих брендів.'
};

let server;
let base;

test.before(async () => {
  const app = createApp(openDb(':memory:'), { adminToken: TOKEN, postLimit: 8 });
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

const call = (path, options = {}) => fetch(base + path, options);
const json = (body) => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const admin = { 'X-Admin-Token': TOKEN };

test('GET /api/health повертає ok', async () => {
  const res = await call('/api/health');
  assert.equal(res.status, 200);
  assert.equal((await res.json()).status, 'ok');
});

test('GET /api/specialists повертає 3 початкові записи без пошти та службових полів', async () => {
  const res = await call('/api/specialists');
  const data = await res.json();
  assert.equal(res.status, 200);
  assert.equal(data.count, 3);
  for (const item of data.items) {
    assert.ok(!('email' in item) && !('search' in item) && !('status' in item));
  }
});

test('Фільтри за містом, форматом, ціною та досвідом працюють', async () => {
  assert.equal((await (await call('/api/specialists?city=lviv')).json()).count, 1);
  assert.equal((await (await call('/api/specialists?format=online')).json()).count, 2);
  assert.equal((await (await call('/api/specialists?price=lt30')).json()).count, 1);
  assert.equal((await (await call('/api/specialists?exp=gt3')).json()).count, 2);
  assert.equal((await (await call('/api/specialists?city=lviv&price=lt30')).json()).count, 0);
});

test('Пошук нечутливий до регістру кирилиці', async () => {
  const data = await (await call('/api/specialists?q=' + encodeURIComponent('КИЇВ'))).json();
  assert.equal(data.count, 1);
  assert.equal(data.items[0].name, 'Ксенія Антоненко');
});

test('Недопустимі значення фільтрів дають 400', async () => {
  assert.equal((await call('/api/specialists?city=paris')).status, 400);
  assert.equal((await call('/api/specialists?price=free')).status, 400);
});

test('SQL-ін\'єкція в пошуковому запиті не ламає запит і не повертає зайвих даних', async () => {
  const evil = encodeURIComponent("' OR 1=1; DROP TABLE specialists; --");
  const res = await call('/api/specialists?q=' + evil);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).count, 0);
  assert.equal((await (await call('/api/specialists')).json()).count, 3);
});

test('GET /api/specialists/:id: знайдено, не знайдено, некоректний id', async () => {
  assert.equal((await call('/api/specialists/1')).status, 200);
  assert.equal((await call('/api/specialists/999')).status, 404);
  assert.equal((await call('/api/specialists/abc')).status, 400);
});

test('POST з некоректними даними повертає 400 і перелік помилок', async () => {
  const res = await call('/api/specialists', { method: 'POST', ...json({ name: 'Оля', email: 'x@y', instagram: 'olya', description: 'Привіт' }) });
  const data = await res.json();
  assert.equal(res.status, 400);
  for (const field of ['name', 'email', 'instagram', 'specialization', 'city', 'format', 'experience', 'description']) {
    assert.ok(data.errors[field], `немає помилки для ${field}`);
  }
});

test('Повний цикл CRUD: створення, модерація, оновлення, видалення', async () => {
  // CREATE
  const created = await call('/api/specialists', { method: 'POST', ...json(valid) });
  assert.equal(created.status, 201);
  const { id, status } = await created.json();
  assert.equal(status, 'pending');

  // нова заявка не видна в публічному каталозі
  assert.equal((await (await call('/api/specialists')).json()).count, 3);
  assert.equal((await call(`/api/specialists/${id}`)).status, 404);

  // адмін бачить заявку
  const all = await (await call('/api/specialists?status=all', { headers: admin })).json();
  assert.equal(all.count, 4);

  // UPDATE: публікація та зміна поля
  const updated = await call(`/api/specialists/${id}`, { method: 'PUT', headers: { ...admin, 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'published', price: '20000' }) });
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).price, 20000);
  assert.equal((await (await call('/api/specialists')).json()).count, 4);
  assert.equal((await call(`/api/specialists/${id}`)).status, 200);

  // UPDATE з некоректними даними
  const bad = await call(`/api/specialists/${id}`, { method: 'PUT', headers: { ...admin, 'Content-Type': 'application/json' }, body: JSON.stringify({ city: 'mars' }) });
  assert.equal(bad.status, 400);

  // DELETE
  assert.equal((await call(`/api/specialists/${id}`, { method: 'DELETE', headers: admin })).status, 204);
  assert.equal((await call(`/api/specialists/${id}`, { method: 'DELETE', headers: admin })).status, 404);
  assert.equal((await (await call('/api/specialists')).json()).count, 3);
});

test('Адмін-операції без токена або з хибним токеном відхиляються', async () => {
  assert.equal((await call('/api/specialists/1', { method: 'DELETE' })).status, 401);
  assert.equal((await call('/api/specialists/1', { method: 'DELETE', headers: { 'X-Admin-Token': 'wrong' } })).status, 401);
  assert.equal((await call('/api/specialists?status=all')).status, 401);
  assert.equal((await call('/api/specialists/1', { method: 'PUT', ...json({ status: 'pending' }) })).status, 401);
});

test('Некоректний JSON та завеликий запит обробляються коректно', async () => {
  const badJson = await call('/api/specialists', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' });
  assert.equal(badJson.status, 400);
  const big = await call('/api/specialists', { method: 'POST', ...json({ description: 'x'.repeat(20000) }) });
  assert.equal(big.status, 413);
});

test('Відповіді містять заголовки безпеки, X-Powered-By вимкнено', async () => {
  const res = await call('/api/health');
  assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('x-powered-by'), null);
});

test('Невідомий API-маршрут повертає 404 у форматі JSON', async () => {
  const res = await call('/api/unknown');
  assert.equal(res.status, 404);
  assert.ok((await res.json()).error);
});

test('Обмежувач запитів повертає 429 після перевищення ліміту', async () => {
  const app = createApp(openDb(':memory:'), { adminToken: TOKEN, postLimit: 2 });
  const srv = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  const url = `http://127.0.0.1:${srv.address().port}/api/specialists`;
  const statuses = [];
  for (let i = 0; i < 4; i += 1) {
    statuses.push((await fetch(url, { method: 'POST', ...json(valid) })).status);
  }
  srv.close();
  assert.deepEqual(statuses, [201, 201, 429, 429]);
});
