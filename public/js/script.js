'use strict';

/* ===== Допоміжні функції ===== */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text; // textContent захищає від XSS
  return node;
}

const LABELS = {
  city: { kyiv: 'Київ', lviv: 'Львів', other: 'Інше' },
  format: { online: 'онлайн', offline: 'офлайн', hybrid: 'гібридно' },
  exp: { lt1: 'до 1 року', '1to3': 'від 1 до 3 років', gt3: 'від 3 років' }
};

/* ===== 1. Робота з API (Fetch, Promise, async/await) ===== */
class ApiError extends Error {
  constructor(message, status, errors) {
    super(message);
    this.status = status;
    this.errors = errors || {};
  }
}

async function request(url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
      ...options
    });
  } catch (error) {
    throw new ApiError('Немає зʼєднання із сервером. Перевірте інтернет і спробуйте ще раз.', 0);
  }

  let data = null;
  if (response.status !== 204) {
    try { data = await response.json(); } catch (error) { data = null; }
  }
  if (!response.ok) {
    const fallback = response.status === 429
      ? 'Забагато запитів. Спробуйте за хвилину.'
      : 'Сервер не зміг виконати запит. Спробуйте пізніше.';
    throw new ApiError((data && data.error) || fallback, response.status, data && data.errors);
  }
  return data;
}

const api = {
  list(params) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => { if (value) query.set(key, value); });
    const qs = query.toString();
    return request('/api/specialists' + (qs ? '?' + qs : ''));
  },
  create(payload) {
    return request('/api/specialists', { method: 'POST', body: JSON.stringify(payload) });
  }
};

/* ===== 2. Мобільна навігація ===== */
function initNavigation() {
  const burger = $('#burger');
  const nav = $('#main-nav');
  if (!burger || !nav) return;

  const setOpen = (isOpen) => {
    nav.classList.toggle('is-open', isOpen);
    burger.setAttribute('aria-expanded', String(isOpen));
    burger.setAttribute('aria-label', isOpen ? 'Закрити меню' : 'Відкрити меню');
  };

  burger.addEventListener('click', () => setOpen(burger.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', (event) => { if (event.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') setOpen(false); });

  const links = $$('.main-nav a[href^="#"]').filter((a) => a.getAttribute('href').length > 1);
  const sections = links.map((a) => $(a.getAttribute('href'))).filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        links.forEach((a) => {
          const active = a.getAttribute('href') === '#' + entry.target.id;
          a.classList.toggle('is-active', active);
          if (active) a.setAttribute('aria-current', 'true');
          else a.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-40% 0px -50% 0px' });
    sections.forEach((section) => observer.observe(section));
  }
}

/* ===== 3. Обране (localStorage) ===== */
const favorites = {
  key: 'skillmate:favorites',
  ids: new Set(),
  load() {
    try {
      const saved = JSON.parse(localStorage.getItem(this.key));
      if (Array.isArray(saved)) this.ids = new Set(saved.filter(Number.isInteger));
    } catch (e) { this.ids = new Set(); }
  },
  save() {
    try { localStorage.setItem(this.key, JSON.stringify([...this.ids])); } catch (e) { /* працюємо без збереження */ }
  },
  toggle(id) {
    if (this.ids.has(id)) this.ids.delete(id);
    else this.ids.add(id);
    this.save();
  }
};

function renderFavorites() {
  $$('.card').forEach((card) => {
    const active = favorites.ids.has(Number(card.dataset.id));
    card.classList.toggle('is-favorite', active);
    const button = $('.fav-btn', card);
    button.setAttribute('aria-pressed', String(active));
    button.textContent = active ? 'В обраному' : 'В обране';
  });
  $('#fav-count').textContent = favorites.ids.size;
}

/* ===== 4. Каталог: завантаження з API, пошук і фільтри ===== */
function instagramUrl(handle) {
  return handle && /^@[A-Za-z0-9._]{2,30}$/.test(handle)
    ? `https://www.instagram.com/${handle.slice(1)}/`
    : 'https://www.instagram.com/';
}

function createCard(item) {
  const card = el('article', 'card');
  card.dataset.id = item.id;
  card.append(
    el('h3', 'card__name', item.name),
    el('p', 'card__meta', `${item.specialization} · ${LABELS.city[item.city]} · ${LABELS.format[item.format]}`),
    el('p', '', item.description)
  );
  if (item.services) card.append(el('p', '', item.services));
  card.append(
    el('p', '', `Досвід: ${LABELS.exp[item.experience]}`),
    el('p', 'card__price', item.price ? `Вартість від ${item.price.toLocaleString('uk-UA')} ₴` : 'Вартість за домовленістю'),
    el('p', 'card__note', 'Інші послуги за індивідуальною ціною')
  );

  const actions = el('div', 'card__actions');
  const link = el('a', 'card__link', 'Instagram');
  link.href = instagramUrl(item.instagram);
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  const fav = el('button', 'fav-btn', 'В обране');
  fav.type = 'button';
  fav.setAttribute('aria-pressed', 'false');
  actions.append(link, fav);
  card.append(actions);
  return card;
}

const pluralize = (n) => {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'фахівця';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'фахівці';
  return 'фахівців';
};

function initCatalog() {
  const form = $('#search-form');
  const input = $('#query');
  const selects = { price: $('#f-price'), exp: $('#f-exp'), city: $('#f-city'), format: $('#f-format') };
  const cards = $('#cards');
  const info = $('#results-info');
  const empty = $('#empty-msg');
  const loading = $('#loading');
  const errorBox = $('#error-box');
  const errorText = $('#error-text');
  let lastRequest = 0;

  const currentParams = () => ({
    q: input.value.trim(),
    price: selects.price.value,
    exp: selects.exp.value,
    city: selects.city.value,
    format: selects.format.value
  });

  async function load() {
    const requestId = ++lastRequest;
    loading.hidden = false;
    errorBox.hidden = true;
    empty.hidden = true;
    cards.setAttribute('aria-busy', 'true');
    try {
      const data = await api.list(currentParams());
      if (requestId !== lastRequest) return; // відповідь застаріла, є новіший запит
      cards.replaceChildren(...data.items.map(createCard));
      renderFavorites();
      empty.hidden = data.count !== 0;
      info.textContent = data.count ? `Знайдено ${data.count} ${pluralize(data.count)}` : '';
    } catch (error) {
      if (requestId !== lastRequest) return;
      cards.replaceChildren();
      info.textContent = '';
      errorText.textContent = error.message;
      errorBox.hidden = false;
    } finally {
      if (requestId === lastRequest) {
        loading.hidden = true;
        cards.setAttribute('aria-busy', 'false');
      }
    }
  }

  let timer;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 300); });
  Object.values(selects).forEach((select) => select.addEventListener('change', load));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    clearTimeout(timer);
    load();
    $('#catalog').scrollIntoView({ behavior: 'smooth' });
  });
  $('#reset-btn').addEventListener('click', () => {
    form.reset();
    Object.values(selects).forEach((select) => { select.selectedIndex = 0; });
    load();
  });
  $('#retry-btn').addEventListener('click', load);

  // Делегування подій: один обробник на весь список карток
  cards.addEventListener('click', (event) => {
    const button = event.target.closest('.fav-btn');
    if (!button) return;
    favorites.toggle(Number(button.closest('.card').dataset.id));
    renderFavorites();
  });

  favorites.load();
  renderFavorites();
  return load();
}

/* ===== 5. Форма заявки: перевірка на клієнті та надсилання на сервер ===== */
const validators = {
  name(v) {
    v = v.trim();
    if (!v) return 'Введіть імʼя та прізвище.';
    if (v.length < 3) return 'Імʼя має містити щонайменше 3 символи.';
    if (!/^[A-Za-zА-Яа-яІіЇїЄєҐґ'’ʼ\s-]+$/.test(v)) return 'Імʼя може містити лише літери, пробіл і дефіс.';
    if (v.split(/\s+/).length < 2) return 'Вкажіть імʼя та прізвище через пробіл.';
    return '';
  },
  email(v) {
    v = v.trim();
    if (!v) return 'Введіть електронну пошту.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Невірний формат пошти. Приклад: name@example.com.';
    return '';
  },
  insta(v) {
    v = v.trim();
    if (!v) return 'Вкажіть акаунт Instagram.';
    if (!/^@[A-Za-z0-9._]{2,30}$/.test(v)) return 'Акаунт має починатися з @ і містити 2 до 30 латинських літер, цифр, крапок або підкреслень.';
    return '';
  },
  spec: (v) => (v ? '' : 'Оберіть спеціалізацію зі списку.'),
  city: (v) => (v ? '' : 'Оберіть місто зі списку.'),
  format: (v) => (v ? '' : 'Оберіть формат роботи зі списку.'),
  exp: (v) => (v ? '' : 'Оберіть досвід зі списку.'),
  price(v) {
    v = v.trim();
    if (v && !/^\d{1,7}$/.test(v)) return 'Ціна має бути цілим невідʼємним числом до 7 цифр.';
    return '';
  },
  msg(v) {
    v = v.trim();
    if (!v) return 'Розкажіть коротко про себе.';
    if (v.length < 20) return `Опис занадто короткий: ще мінімум ${20 - v.length} символів.`;
    return '';
  },
  agree: (checked) => (checked ? '' : 'Потрібна згода на обробку даних.')
};

// Відповідність ключів форми, елементів сторінки та полів API
const FIELD_MAP = {
  name: { id: 'f-name', api: 'name' },
  email: { id: 'f-email', api: 'email' },
  insta: { id: 'f-insta', api: 'instagram' },
  spec: { id: 'f-spec', api: 'specialization' },
  city: { id: 'f-fcity', api: 'city' },
  format: { id: 'f-fformat', api: 'format' },
  exp: { id: 'f-fexp', api: 'experience' },
  price: { id: 'f-fprice', api: 'price' },
  msg: { id: 'f-msg', api: 'description' },
  agree: { id: 'f-agree', api: null }
};

function initForm() {
  const form = $('#spec-form');
  const success = $('#form-success');
  const status = $('#form-status');
  const submit = $('#submit-btn');
  const counter = $('#msg-count');
  const fields = {};
  Object.keys(FIELD_MAP).forEach((key) => { fields[key] = $('#' + FIELD_MAP[key].id); });

  const getValue = (key) => (key === 'agree' ? fields.agree.checked : fields[key].value);

  const showError = (key, message) => {
    $('#err-' + key).textContent = message;
    fields[key].classList.toggle('is-invalid', Boolean(message));
    if (message) fields[key].setAttribute('aria-invalid', 'true');
    else fields[key].removeAttribute('aria-invalid');
  };
  const validateField = (key) => {
    const message = validators[key](getValue(key));
    showError(key, message);
    return !message;
  };

  Object.keys(fields).forEach((key) => {
    const field = fields[key];
    field.addEventListener('blur', () => validateField(key));
    const eventName = field.type === 'checkbox' || field.tagName === 'SELECT' ? 'change' : 'input';
    field.addEventListener(eventName, () => { if (field.classList.contains('is-invalid')) validateField(key); });
  });
  fields.msg.addEventListener('input', () => { counter.textContent = fields.msg.value.length; });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    success.hidden = true;
    status.hidden = true;

    const results = Object.keys(fields).map(validateField);
    if (results.includes(false)) {
      const firstInvalid = $('.is-invalid', form);
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    const payload = {};
    Object.entries(FIELD_MAP).forEach(([key, { api: name }]) => {
      if (name) payload[name] = getValue(key).trim();
    });

    submit.disabled = true;
    submit.textContent = 'Надсилання…';
    try {
      const result = await api.create(payload);
      success.textContent = `Дякуємо, ${payload.name}! ${result.message}`;
      success.hidden = false;
      form.reset();
      counter.textContent = '0';
      Object.keys(fields).forEach((key) => showError(key, ''));
    } catch (error) {
      if (error.status === 400 && Object.keys(error.errors).length) {
        // Помилки, які повернув сервер, показуємо біля відповідних полів
        Object.entries(FIELD_MAP).forEach(([key, { api: name }]) => {
          if (name && error.errors[name]) showError(key, error.errors[name]);
        });
      } else {
        status.textContent = error.message;
        status.hidden = false;
      }
    } finally {
      submit.disabled = false;
      submit.textContent = 'Надіслати заявку';
    }
  });
}

/* ===== Запуск ===== */
initNavigation();
initForm();
initCatalog();
