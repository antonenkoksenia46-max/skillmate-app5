'use strict';

const crypto = require('node:crypto');

// Заголовки безпеки (аналог helmet без зовнішніх залежностей)
function securityHeaders(req, res, next) {
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ].join('; '));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
}

// Простий обмежувач кількості запитів за IP (у памʼяті)
function rateLimit({ max, windowMs }) {
  const hits = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) if (entry.reset <= now) hits.delete(key);
  }, windowMs);
  timer.unref();

  return function limiter(req, res, next) {
    const key = req.ip || 'unknown';
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || entry.reset <= now) {
      entry = { count: 0, reset: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      res.setHeader('Retry-After', Math.ceil((entry.reset - now) / 1000));
      return res.status(429).json({ error: 'Забагато запитів. Спробуйте пізніше.' });
    }
    next();
  };
}

// Перевірка токена адміністратора (порівняння за сталий час)
function adminAuth(token) {
  return function auth(req, res, next) {
    if (!token) {
      return res.status(503).json({ error: 'Адміністративні функції вимкнені: не задано ADMIN_TOKEN.' });
    }
    const provided = String(req.get('x-admin-token') || '');
    const a = crypto.createHash('sha256').update(provided).digest();
    const b = crypto.createHash('sha256').update(token).digest();
    if (!crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ error: 'Невірний або відсутній токен адміністратора.' });
    }
    next();
  };
}

module.exports = { securityHeaders, rateLimit, adminAuth };
