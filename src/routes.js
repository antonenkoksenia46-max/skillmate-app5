'use strict';

const express = require('express');
const { validateSpecialist, clean } = require('./validation');
const { buildSearch } = require('./db');
const { CITIES, FORMATS, EXPERIENCES, PRICE_FILTERS } = require('./constants');
const { rateLimit, adminAuth } = require('./security');

const PRICE_SQL = {
  lt30: 'price IS NOT NULL AND price <= 30000',
  mid: 'price IS NOT NULL AND price > 30000 AND price <= 60000',
  gt60: 'price IS NOT NULL AND price >= 60000'
};

const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => '\\' + c);

function parseId(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ error: 'Некоректний ідентифікатор.' });
    return null;
  }
  return id;
}

function createRouter(db, { adminToken, postLimit = 5 } = {}) {
  const router = express.Router();
  const requireAdmin = adminAuth(adminToken);
  const limitPost = rateLimit({ max: postLimit, windowMs: 60 * 1000 });

  const selectOne = db.prepare('SELECT * FROM specialists WHERE id = ?');
  // Службове поле search нікому не віддаємо, а публічний перегляд не містить пошти та статусу
  const adminView = ({ search, ...rest }) => rest;
  const publicView = ({ search, email, status, created_at, ...rest }) => rest;

  router.get('/health', (req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  function list(req, res, all) {
    const { q, price, exp, city, format } = req.query;
    const where = [];
    const params = [];

    if (!all) where.push("status = 'published'");

    if (price !== undefined && price !== '') {
      if (!PRICE_FILTERS.includes(price)) return res.status(400).json({ error: 'Недопустиме значення фільтра price.' });
      where.push(PRICE_SQL[price]);
    }
    if (exp !== undefined && exp !== '') {
      if (!EXPERIENCES.includes(exp)) return res.status(400).json({ error: 'Недопустиме значення фільтра exp.' });
      where.push('experience = ?'); params.push(exp);
    }
    if (city !== undefined && city !== '') {
      if (!CITIES.includes(city)) return res.status(400).json({ error: 'Недопустиме значення фільтра city.' });
      where.push('city = ?'); params.push(city);
    }
    if (format !== undefined && format !== '') {
      if (!FORMATS.includes(format)) return res.status(400).json({ error: 'Недопустиме значення фільтра format.' });
      where.push('format = ?'); params.push(format);
    }
    if (q !== undefined && q !== '') {
      const text = clean(Array.isArray(q) ? q[0] : q).toLowerCase().slice(0, 100);
      if (text) {
        where.push("search LIKE ? ESCAPE '\\'");
        params.push(`%${escapeLike(text)}%`);
      }
    }

    // Усі значення передаються параметрами, тому SQL-ін'єкція неможлива
    const sql = `SELECT * FROM specialists ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id`;
    const rows = db.prepare(sql).all(...params);
    const items = rows.map(all ? adminView : publicView);
    res.json({ count: items.length, items });
  }

  // READ: список (публічний показує лише опубліковані; ?status=all потребує токена)
  router.get('/specialists', (req, res) => {
    if (req.query.status === 'all') return requireAdmin(req, res, () => list(req, res, true));
    return list(req, res, false);
  });

  // READ: один запис
  router.get('/specialists/:id', (req, res) => {
    const id = parseId(req, res);
    if (id === null) return;
    const row = selectOne.get(id);
    if (!row || row.status !== 'published') return res.status(404).json({ error: 'Фахівця не знайдено.' });
    res.json(publicView(row));
  });

  // CREATE: нова заявка (потрапляє на модерацію зі статусом pending)
  router.post('/specialists', limitPost, (req, res) => {
    const { errors, value } = validateSpecialist(req.body);
    if (Object.keys(errors).length) return res.status(400).json({ error: 'Дані не пройшли перевірку.', errors });

    const result = db.prepare(`
      INSERT INTO specialists
        (name, email, instagram, specialization, city, format, experience, price, description, services, status, search)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`)
      .run(value.name, value.email, value.instagram, value.specialization, value.city, value.format,
        value.experience, value.price, value.description, value.services, buildSearch(value));

    res.status(201).json({
      id: Number(result.lastInsertRowid),
      status: 'pending',
      message: 'Заявку отримано. Профіль зʼявиться в каталозі після перевірки модератором.'
    });
  });

  // UPDATE: часткове оновлення (лише адміністратор)
  router.put('/specialists/:id', requireAdmin, (req, res) => {
    const id = parseId(req, res);
    if (id === null) return;
    const current = selectOne.get(id);
    if (!current) return res.status(404).json({ error: 'Фахівця не знайдено.' });

    const { errors, value } = validateSpecialist(req.body, { partial: true });
    if (Object.keys(errors).length) return res.status(400).json({ error: 'Дані не пройшли перевірку.', errors });

    const merged = { ...current, ...value };
    merged.search = buildSearch(merged);
    const columns = [...Object.keys(value), 'search'];
    const sql = `UPDATE specialists SET ${columns.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`;
    db.prepare(sql).run(...columns.map((c) => merged[c]), id);

    res.json(adminView(selectOne.get(id)));
  });

  // DELETE: видалення (лише адміністратор)
  router.delete('/specialists/:id', requireAdmin, (req, res) => {
    const id = parseId(req, res);
    if (id === null) return;
    const result = db.prepare('DELETE FROM specialists WHERE id = ?').run(id);
    if (result.changes === 0) return res.status(404).json({ error: 'Фахівця не знайдено.' });
    res.status(204).end();
  });

  return router;
}

module.exports = { createRouter };
