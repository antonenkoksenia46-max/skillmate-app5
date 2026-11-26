'use strict';

const path = require('node:path');
const express = require('express');
const { securityHeaders } = require('./security');
const { createRouter } = require('./routes');

function createApp(db, { adminToken = '', postLimit } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // за проксі хмарної платформи, щоб коректно визначати IP

  app.use(securityHeaders);
  app.use(express.json({ limit: '10kb' }));

  app.use('/api', createRouter(db, { adminToken, postLimit }));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Маршрут не знайдено.' }));

  app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: '1h' }));

  // Централізована обробка помилок: деталі не розкриваються клієнту
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Некоректний JSON у тілі запиту.' });
    if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'Занадто великий обсяг даних.' });
    console.error(err);
    res.status(500).json({ error: 'Внутрішня помилка сервера.' });
  });

  return app;
}

module.exports = { createApp };
