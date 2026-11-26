'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { CITY_LABELS, FORMAT_LABELS } = require('./constants');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS specialists (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT NOT NULL CHECK (length(name) BETWEEN 3 AND 80),
  email          TEXT NOT NULL,
  instagram      TEXT,
  specialization TEXT NOT NULL,
  city           TEXT NOT NULL CHECK (city IN ('kyiv', 'lviv', 'other')),
  format         TEXT NOT NULL CHECK (format IN ('online', 'offline', 'hybrid')),
  experience     TEXT NOT NULL CHECK (experience IN ('lt1', '1to3', 'gt3')),
  price          INTEGER CHECK (price IS NULL OR price >= 0),
  description    TEXT NOT NULL,
  services       TEXT,
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'published')),
  search         TEXT NOT NULL DEFAULT '',
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_specialists_status ON specialists (status);
`;

const SEED = [
  {
    name: 'Ксенія Антоненко', email: 'ksenia@example.com', instagram: null, specialization: 'SMM',
    city: 'kyiv', format: 'hybrid', experience: '1to3', price: 30000,
    description: 'Допомагаю брендам розвивати Instagram, TikTok і Facebook: від створення контенту до таргетованої реклами.',
    services: 'Зйомка · монтаж · Reels-пак · таргет'
  },
  {
    name: 'Тетяна Коваль', email: 'tetiana@example.com', instagram: null, specialization: 'SMM',
    city: 'lviv', format: 'online', experience: 'gt3', price: 60000,
    description: 'Комплексне навчання з соцмереж, СММ-спеціаліст із 7 роками досвіду. Практика на реальному проєкті.',
    services: 'Зйомка · монтаж · практика на реальному проєкті · таргет'
  },
  {
    name: 'Анастасія Шеремет', email: 'anastasiia@example.com', instagram: null, specialization: 'Таргетована реклама',
    city: 'other', format: 'online', experience: 'gt3', price: null,
    description: 'Курс SMM з нуля на ринку США. Власниця агенції, допоможу вам зробити $ онлайн і зроблю, щоб ваша сторінка працювала.',
    services: 'Маркетинг · таргет · співпраця через повідомлення в Direct'
  }
];

// SQLite LIKE не враховує регістр для кирилиці, тому зберігаємо окреме поле пошуку в нижньому регістрі
function buildSearch(s) {
  return [s.name, s.specialization, s.description, s.services, CITY_LABELS[s.city], FORMAT_LABELS[s.format]]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

function seed(db) {
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM specialists').get();
  if (count > 0) return;
  const insert = db.prepare(`
    INSERT INTO specialists
      (name, email, instagram, specialization, city, format, experience, price, description, services, status, search)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?)`);
  for (const s of SEED) {
    insert.run(s.name, s.email, s.instagram, s.specialization, s.city, s.format, s.experience,
      s.price, s.description, s.services, buildSearch(s));
  }
}

function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  seed(db);
  return db;
}

module.exports = { openDb, buildSearch };
