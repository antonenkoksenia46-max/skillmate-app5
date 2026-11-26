'use strict';

const path = require('node:path');
const { openDb } = require('./src/db');
const { createApp } = require('./src/app');

const PORT = Number(process.env.PORT) || 3000;
const DB_FILE = process.env.DB_FILE || path.join(__dirname, 'data', 'skillmate.db');
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';

const db = openDb(DB_FILE);
const app = createApp(db, { adminToken: ADMIN_TOKEN });

if (!ADMIN_TOKEN) {
  console.warn('Увага: ADMIN_TOKEN не задано, адміністративні функції вимкнені.');
}

app.listen(PORT, () => {
  console.log(`Skillmate запущено: http://localhost:${PORT}`);
});
