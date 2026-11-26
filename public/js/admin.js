'use strict';

const $ = (selector, root = document) => root.querySelector(selector);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const TOKEN_KEY = 'skillmate:admin-token';
let token = '';
let items = [];
let editingId = null;

async function call(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      ...options,
      headers: { 'X-Admin-Token': token, ...(options.body ? { 'Content-Type': 'application/json' } : {}) }
    });
  } catch (error) {
    throw new Error('Немає зʼєднання із сервером.');
  }
  let data = null;
  if (response.status !== 204) {
    try { data = await response.json(); } catch (error) { data = null; }
  }
  if (!response.ok) {
    const details = data && data.errors ? ' ' + Object.values(data.errors).join(' ') : '';
    const err = new Error(((data && data.error) || 'Помилка сервера.') + details);
    err.status = response.status;
    throw err;
  }
  return data;
}

function setMessage(text) { $('#admin-msg').textContent = text; }

async function loadList() {
  try {
    const data = await call('/api/specialists?status=all');
    items = data.items;
    $('#table').hidden = false;
    render();
    setMessage(`Записів: ${data.count}. Заявок на перевірці: ${items.filter((i) => i.status === 'pending').length}.`);
  } catch (error) {
    $('#table').hidden = true;
    if (error.status === 401) sessionStorage.removeItem(TOKEN_KEY);
    setMessage(error.message);
  }
}

function render() {
  const rows = items.map((item) => {
    const tr = el('tr');
    tr.append(el('td', '', String(item.id)), el('td', '', item.name), el('td', '', item.specialization), el('td', '', item.email));

    const statusCell = el('td');
    statusCell.append(el('span', `badge badge--${item.status}`, item.status === 'published' ? 'Опубліковано' : 'На перевірці'));

    const actions = el('div', 'table__actions');
    const toggle = el('button', 'btn btn--primary btn--small', item.status === 'published' ? 'Приховати' : 'Опублікувати');
    toggle.type = 'button';
    toggle.dataset.action = 'toggle';
    const edit = el('button', 'btn btn--ghost btn--small', 'Редагувати');
    edit.type = 'button';
    edit.dataset.action = 'edit';
    const del = el('button', 'btn btn--danger btn--small', 'Видалити');
    del.type = 'button';
    del.dataset.action = 'delete';
    actions.append(toggle, edit, del);

    const actionCell = el('td');
    actionCell.append(actions);
    tr.dataset.id = item.id;
    tr.append(statusCell, actionCell);
    return tr;
  });
  $('#rows').replaceChildren(...rows);
}

// Делегування: один обробник на всю таблицю
$('#rows').addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const id = Number(button.closest('tr').dataset.id);
  const item = items.find((i) => i.id === id);

  try {
    if (button.dataset.action === 'toggle') {
      await call(`/api/specialists/${id}`, { method: 'PUT', body: JSON.stringify({ status: item.status === 'published' ? 'pending' : 'published' }) });
      await loadList();
    } else if (button.dataset.action === 'delete') {
      if (!window.confirm(`Видалити запис «${item.name}»?`)) return;
      await call(`/api/specialists/${id}`, { method: 'DELETE' });
      await loadList();
    } else if (button.dataset.action === 'edit') {
      openEdit(item);
    }
  } catch (error) {
    setMessage(error.message);
  }
});

function openEdit(item) {
  editingId = item.id;
  $('#e-name').value = item.name;
  $('#e-spec').value = item.specialization;
  $('#e-city').value = item.city;
  $('#e-format').value = item.format;
  $('#e-exp').value = item.experience;
  $('#e-price').value = item.price === null ? '' : String(item.price);
  $('#e-desc').value = item.description;
  $('#e-error').textContent = '';
  $('#edit-dialog').showModal();
}

$('#e-cancel').addEventListener('click', () => $('#edit-dialog').close());

$('#edit-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const body = {
    name: $('#e-name').value,
    specialization: $('#e-spec').value,
    city: $('#e-city').value,
    format: $('#e-format').value,
    experience: $('#e-exp').value,
    price: $('#e-price').value,
    description: $('#e-desc').value
  };
  try {
    await call(`/api/specialists/${editingId}`, { method: 'PUT', body: JSON.stringify(body) });
    $('#edit-dialog').close();
    await loadList();
  } catch (error) {
    $('#e-error').textContent = error.message;
  }
});

$('#login-form').addEventListener('submit', (event) => {
  event.preventDefault();
  token = $('#token').value.trim();
  if (!token) return;
  sessionStorage.setItem(TOKEN_KEY, token);
  loadList();
});

// Відновлюємо токен у межах сесії вкладки
token = sessionStorage.getItem(TOKEN_KEY) || '';
if (token) {
  $('#token').value = token;
  loadList();
}
