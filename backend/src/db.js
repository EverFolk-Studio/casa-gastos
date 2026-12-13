import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function generateInviteCode() {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

export function initDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS expense_lists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'casa',
      owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      invite_code TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS list_members (
      list_id INTEGER NOT NULL REFERENCES expense_lists(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'member',
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (list_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS list_invitations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      list_id INTEGER NOT NULL REFERENCES expense_lists(id) ON DELETE CASCADE,
      invited_email TEXT NOT NULL,
      invited_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#1B6B4A',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS incomes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      list_id INTEGER REFERENCES expense_lists(id) ON DELETE CASCADE,
      scope TEXT NOT NULL DEFAULT 'casa',
      title TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount >= 0),
      member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
      month TEXT NOT NULL,
      is_recurring INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fixed_expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      list_id INTEGER REFERENCES expense_lists(id) ON DELETE CASCADE,
      scope TEXT NOT NULL DEFAULT 'casa',
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'suministros',
      amount REAL NOT NULL CHECK(amount >= 0),
      billing_day INTEGER NOT NULL DEFAULT 1 CHECK(billing_day BETWEEN 1 AND 31),
      frequency TEXT NOT NULL DEFAULT 'monthly',
      member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
      is_shared INTEGER NOT NULL DEFAULT 1,
      is_loan INTEGER NOT NULL DEFAULT 0,
      start_date TEXT,
      end_date TEXT,
      total_amount REAL,
      remaining_override REAL,
      is_active INTEGER NOT NULL DEFAULT 1,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      list_id INTEGER REFERENCES expense_lists(id) ON DELETE CASCADE,
      scope TEXT NOT NULL DEFAULT 'casa',
      title TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount >= 0),
      category TEXT NOT NULL DEFAULT 'supermercado',
      date TEXT NOT NULL,
      member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
      is_shared INTEGER NOT NULL DEFAULT 1,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  for (const table of ['incomes', 'fixed_expenses', 'expenses']) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.some((c) => c.name === 'scope')) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN scope TEXT NOT NULL DEFAULT 'casa';`);
    }
    if (!cols.some((c) => c.name === 'list_id')) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN list_id INTEGER REFERENCES expense_lists(id) ON DELETE CASCADE;`);
    }
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_invitations_email ON list_invitations(invited_email, status);
    CREATE INDEX IF NOT EXISTS idx_incomes_list_month ON incomes(list_id, month, is_recurring);
    CREATE INDEX IF NOT EXISTS idx_fixed_list_active ON fixed_expenses(list_id, is_active);
    CREATE INDEX IF NOT EXISTS idx_expenses_list_date ON expenses(list_id, date);
  `);

  return db;
}

export function createDefaultListsForUser(db, userId) {
  const insertList = db.prepare(
    'INSERT INTO expense_lists (name, kind, owner_id, invite_code) VALUES (?, ?, ?, ?)'
  );
  const insertMember = db.prepare(
    'INSERT INTO list_members (list_id, user_id, role) VALUES (?, ?, ?)'
  );

  const casaInfo = insertList.run('Casa', 'casa', userId, generateInviteCode());
  insertMember.run(casaInfo.lastInsertRowid, userId, 'owner');

  const invInfo = insertList.run('Invernadero', 'invernadero', userId, generateInviteCode());
  insertMember.run(invInfo.lastInsertRowid, userId, 'owner');

  return {
    casaListId: Number(casaInfo.lastInsertRowid),
    invernaderoListId: Number(invInfo.lastInsertRowid)
  };
}

export function seedDemoData(db, currentMonth = new Date().toISOString().slice(0, 7)) {
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (userCount > 0) return;

  const userInfo = db
    .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
    .run('Demo Hogar', 'demo@casagastos.local', hashPassword('demo1234'));
  const userId = Number(userInfo.lastInsertRowid);
  const { casaListId, invernaderoListId } = createDefaultListsForUser(db, userId);

  // Backfill any orphaned legacy rows from prior local DB
  db.prepare('UPDATE incomes SET list_id = ? WHERE list_id IS NULL AND scope = ?').run(casaListId, 'casa');
  db.prepare('UPDATE incomes SET list_id = ? WHERE list_id IS NULL AND scope = ?').run(invernaderoListId, 'invernadero');
  db.prepare('UPDATE fixed_expenses SET list_id = ? WHERE list_id IS NULL AND scope = ?').run(casaListId, 'casa');
  db.prepare('UPDATE fixed_expenses SET list_id = ? WHERE list_id IS NULL AND scope = ?').run(invernaderoListId, 'invernadero');
  db.prepare('UPDATE expenses SET list_id = ? WHERE list_id IS NULL AND scope = ?').run(casaListId, 'casa');
  db.prepare('UPDATE expenses SET list_id = ? WHERE list_id IS NULL AND scope = ?').run(invernaderoListId, 'invernadero');

  const fixedCount = db.prepare('SELECT COUNT(*) AS count FROM fixed_expenses').get().count;
  if (fixedCount > 0) return;

  const insertIncome = db.prepare(
    'INSERT INTO incomes (list_id, scope, title, amount, member_id, month, is_recurring) VALUES (?, ?, ?, ?, NULL, ?, ?)'
  );
  insertIncome.run(casaListId, 'casa', 'Ingresos del Hogar', 3950, currentMonth, 1);
  insertIncome.run(invernaderoListId, 'invernadero', 'Presupuesto Invernadero', 750, currentMonth, 1);

  const insertFixed = db.prepare(`
    INSERT INTO fixed_expenses (
      list_id, scope, name, category, amount, billing_day, frequency, member_id, is_shared,
      is_loan, start_date, end_date, total_amount, remaining_override, is_active, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 1, ?, ?, ?, ?, NULL, 1, ?)
  `);

  insertFixed.run(casaListId, 'casa', 'Hipoteca Casa', 'hipoteca', 720, 5, 'monthly', 1, '2021-06-05', '2046-06-05', 195000, 'Cuota fija mensual');
  insertFixed.run(casaListId, 'casa', 'Préstamo Coche', 'prestamo', 245, 10, 'monthly', 1, '2023-09-10', '2028-09-10', 14700, 'Financiación 5 años');
  insertFixed.run(casaListId, 'casa', 'Luz (Endesa)', 'suministros', 78.5, 14, 'monthly', 0, null, null, null, 'Recibo mensual');
  insertFixed.run(casaListId, 'casa', 'Agua', 'suministros', 48, 20, 'bimonthly', 0, null, null, null, 'Recibo bimestral');
  insertFixed.run(casaListId, 'casa', 'Fibra + Móvil', 'suscripciones', 52, 1, 'monthly', 0, null, null, null, 'Internet hogar');

  insertFixed.run(invernaderoListId, 'invernadero', 'Estructura y Riego', 'prestamo', 120, 15, 'monthly', 1, '2025-01-15', '2027-08-15', 3600, 'Cuota financiación');
  insertFixed.run(invernaderoListId, 'invernadero', 'Agua de riego', 'suministros', 45, 5, 'monthly', 0, null, null, null, 'Suministro continuo');

  const today = new Date().toISOString().slice(0, 10);
  const insertExpense = db.prepare(`
    INSERT INTO expenses (list_id, scope, title, amount, category, date, member_id, is_shared, notes)
    VALUES (?, ?, ?, ?, ?, ?, NULL, 1, ?)
  `);
  insertExpense.run(casaListId, 'casa', 'Compra semanal supermercado', 86.4, 'supermercado', today, 'Compra general');
  insertExpense.run(casaListId, 'casa', 'Farmacia', 24.9, 'salud', today, '');
  insertExpense.run(invernaderoListId, 'invernadero', 'Abono orgánico 25kg', 64.0, 'hogar', today, '');
}
