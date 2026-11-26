'use strict';

const {
  SPECIALIZATIONS, CITIES, FORMATS, EXPERIENCES, STATUSES
} = require('./constants');

// Видаляємо керівні символи й зайві пробіли, значення завжди приводимо до рядка
function clean(value) {
  if (value === undefined || value === null) return '';
  return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

const rules = {
  name(v) {
    if (!v) return 'Введіть імʼя та прізвище.';
    if (v.length < 3) return 'Імʼя має містити щонайменше 3 символи.';
    if (v.length > 80) return 'Імʼя не може бути довшим за 80 символів.';
    if (!/^[A-Za-zА-Яа-яІіЇїЄєҐґ'’ʼ\s-]+$/.test(v)) return 'Імʼя може містити лише літери, пробіл і дефіс.';
    if (v.split(/\s+/).length < 2) return 'Вкажіть імʼя та прізвище через пробіл.';
    return '';
  },
  email(v) {
    if (!v) return 'Введіть електронну пошту.';
    if (v.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Невірний формат пошти. Приклад: name@example.com.';
    return '';
  },
  instagram(v) {
    if (!v) return 'Вкажіть акаунт Instagram.';
    if (!/^@[A-Za-z0-9._]{2,30}$/.test(v)) return 'Акаунт має починатися з @ і містити 2 до 30 латинських літер, цифр, крапок або підкреслень.';
    return '';
  },
  specialization(v) {
    return SPECIALIZATIONS.includes(v) ? '' : 'Оберіть спеціалізацію зі списку.';
  },
  city(v) {
    return CITIES.includes(v) ? '' : 'Оберіть місто зі списку.';
  },
  format(v) {
    return FORMATS.includes(v) ? '' : 'Оберіть формат роботи зі списку.';
  },
  experience(v) {
    return EXPERIENCES.includes(v) ? '' : 'Оберіть досвід зі списку.';
  },
  price(v) {
    if (v === '') return '';
    if (!/^\d{1,7}$/.test(v)) return 'Ціна має бути цілим невідʼємним числом до 7 цифр.';
    return '';
  },
  description(v) {
    if (!v) return 'Розкажіть коротко про себе.';
    if (v.length < 20) return `Опис занадто короткий: ще мінімум ${20 - v.length} символів.`;
    if (v.length > 300) return 'Опис не може бути довшим за 300 символів.';
    return '';
  },
  services(v) {
    return v.length > 150 ? 'Перелік послуг не може бути довшим за 150 символів.' : '';
  },
  status(v) {
    return STATUSES.includes(v) ? '' : 'Недопустимий статус.';
  }
};

const CREATE_FIELDS = ['name', 'email', 'instagram', 'specialization', 'city', 'format', 'experience', 'price', 'description', 'services'];
const UPDATE_FIELDS = [...CREATE_FIELDS, 'status'];
const OPTIONAL = ['price', 'services'];

/**
 * Перевіряє вхідні дані. Для створення обовʼязкові всі поля, окрім price і services.
 * Для оновлення (partial) перевіряються лише передані поля.
 */
function validateSpecialist(input, { partial = false } = {}) {
  const errors = {};
  const value = {};

  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return { errors: { _body: 'Тіло запиту має бути JSON-обʼєктом.' }, value };
  }

  const fields = partial ? UPDATE_FIELDS : CREATE_FIELDS;

  for (const field of fields) {
    if (partial && !(field in input)) continue;
    const raw = clean(input[field]);

    if (OPTIONAL.includes(field) && raw === '') {
      value[field] = null;
      continue;
    }
    const message = rules[field](raw);
    if (message) errors[field] = message;
    else value[field] = field === 'price' ? Number(raw) : raw;
  }

  if (partial && Object.keys(value).length === 0 && Object.keys(errors).length === 0) {
    errors._body = 'Не передано жодного поля для оновлення.';
  }
  return { errors, value };
}

module.exports = { validateSpecialist, clean };
