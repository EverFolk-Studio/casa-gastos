import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createDefaultListsForUser,
  generateInviteCode,
  hashPassword,
  initDatabase,
  seedDemoData,
  verifyPassword
} from './db.js';
import {
  computeLoanMetrics,
  getNextBillingInfo,
  monthlyEquivalent,
  parseISODate,
  round2
} from './calculations.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const ALLOWED_FREQUENCIES = new Set(['monthly', 'bimonthly', 'quarterly', 'annual']);
const ALLOWED_FIXED_CATEGORIES = new Set(['hipoteca', 'prestamo', 'suministros', 'seguros', 'suscripciones', 'otros']);
const ALLOWED_EXPENSE_CATEGORIES = new Set(['supermercado', 'hogar', 'restaurantes', 'transporte', 'salud', 'otros']);
const ALLOWED_LIST_KINDS = new Set(['casa', 'invernadero', 'otro']);
const DEFAULT_CORS_ORIGINS = new Set([
  'http://localhost:3001',
  'http://localhost:5173',
  'http://127.0.0.1:3001',
  'http://127.0.0.1:5173'
]);

function logSecurityEvent(event, req, extra = {}) {
  console.warn(
    JSON.stringify({
      ts: new Date().toISOString(),
      level: 'warn',
      event,
      ip: req?.ip || 'unknown',
      method: req?.method,
      path: req?.originalUrl,
      ...extra
    })
  );
}

function createRateLimiter({ windowMs = 60_000, max = 240 } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.ip || 'local';
    const now = Date.now();
    if (hits.size > 1000) {
      for (const [k, v] of hits.entries()) {
        if (now > v.resetAt) hits.delete(k);
      }
    }
    const entry = hits.get(key);
    if (!entry || now > entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      logSecurityEvent('rate_limit_exceeded', req, { max });
      return res.status(429).json({ error: 'Demasiadas peticiones. Inténtalo en un minuto.' });
    }
    return next();
  };
}

async function verifyTurnstileIfEnabled(req, res) {
  if (!process.env.TURNSTILE_SECRET_KEY) return true;
  const email = clampString(req.body?.email, 120).toLowerCase();
  const cfToken = clampString(req.body?.cf_turnstile_token, 2048);
  if (!cfToken) {
    res.status(400).json({ error: 'Verificación anti-bots requerida' });
    return false;
  }
  const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY, response: cfToken })
  });
  const verifyJson = await verifyRes.json().catch(() => ({}));
  if (!verifyJson.success) {
    logSecurityEvent('turnstile_failed', req, { email });
    res.status(403).json({ error: 'Verificación anti-bots fallida' });
    return false;
  }
  return true;
}

function parseSessionCookie(cookieHeader) {
  if (!cookieHeader || typeof cookieHeader !== 'string') return '';
  for (const part of cookieHeader.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === 'cg_session') return decodeURIComponent(rest.join('='));
  }
  return '';
}

function setSessionCookie(req, res, token) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https' || process.env.NODE_ENV === 'production';
  const attrs = [
    `cg_session=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${30 * 24 * 60 * 60}`
  ];
  if (isHttps) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', 'cg_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
}

function clampString(val, maxLen) {
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
}

function parsePositiveId(raw) {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function normalizeMonth(raw) {
  if (typeof raw === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) {
    return raw;
  }
  return new Date().toISOString().slice(0, 7);
}

function monthDateRange(month) {
  const [yearStr, monthStr] = month.split('-');
  const year = Number(yearStr);
  const m = Number(monthStr);
  const start = `${yearStr}-${monthStr}-01`;
  const nextYear = m === 12 ? year + 1 : year;
  const nextMonth = m === 12 ? 1 : m + 1;
  const endExclusive = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;
  return { start, endExclusive };
}

function validateOptionalISODate(val, fieldName) {
  if (val === undefined || val === null || val === '') return null;
  if (typeof val !== 'string' || !parseISODate(val)) {
    throw Object.assign(new Error(`Formato de fecha inválido en ${fieldName} (esperado YYYY-MM-DD)`), { status: 400 });
  }
  return val.trim();
}

export function createApp({ dbPath = process.env.DB_PATH || path.join(__dirname, '../data/casagastos.db'), seed = true } = {}) {
  const db = initDatabase(dbPath);
  if (seed && (process.env.NODE_ENV !== 'production' || process.env.SEED_DEMO === 'true')) {
    seedDemoData(db);
  }

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self';"
    );
    next();
  });

  const allowedOrigins = process.env.CORS_ORIGIN
    ? new Set(process.env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean))
    : DEFAULT_CORS_ORIGINS;

  app.use(
    cors({
      credentials: true,
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(Object.assign(new Error('Origen CORS no permitido'), { status: 403 }));
      }
    })
  );
  app.use('/api', createRateLimiter());
  const strictAuthLimiter = createRateLimiter({ windowMs: 60_000, max: 15 });
  app.use('/api/auth/login', strictAuthLimiter);
  app.use('/api/auth/register', strictAuthLimiter);
  app.use('/api/auth/forgot-password', strictAuthLimiter);
  app.use('/api/auth/reset-password', strictAuthLimiter);
  app.use('/api/lists/join', strictAuthLimiter);
  app.use(express.json({ limit: '64kb' }));

  // Prune expired sessions on startup
  db.prepare("DELETE FROM sessions WHERE expires_at < datetime('now')").run();

  const loginFailures = new Map();
  const LOGIN_MAX_FAILURES = 5;
  const LOGIN_LOCK_MS = 15 * 60 * 1000;
  const pruneLoginFailures = (now) => {
    if (loginFailures.size <= 1000) return;
    for (const [key, entry] of loginFailures.entries()) {
      if (entry.lockedUntil && now > entry.lockedUntil) loginFailures.delete(key);
    }
  };

  const createSession = (userId) => {
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expiresAt);
    return token;
  };

  const requireAuth = (req, res, next) => {
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const cookieToken = parseSessionCookie(req.headers.cookie);

    // CSRF: cookie-authenticated mutations must be same-origin (Bearer tokens are exempt)
    if (!bearerToken && cookieToken && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const fetchSite = req.headers['sec-fetch-site'];
      const origin = req.headers.origin;
      if (fetchSite === 'cross-site' || (origin && !allowedOrigins.has(origin))) {
        logSecurityEvent('csrf_blocked', req);
        return res.status(403).json({ error: 'Petición bloqueada por protección CSRF' });
      }
    }

    const token = bearerToken || cookieToken;
    if (!token) {
      logSecurityEvent('auth_missing', req);
      return res.status(401).json({ error: 'Sesión requerida. Inicia sesión para continuar.' });
    }
    const row = db
      .prepare(`
        SELECT s.token, s.expires_at, u.id, u.name, u.email
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token = ?
      `)
      .get(token);

    if (!row || new Date(row.expires_at).getTime() < Date.now()) {
      if (row) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
      logSecurityEvent('auth_invalid_or_expired', req);
      return res.status(401).json({ error: 'Sesión caducada o inválida' });
    }
    req.user = { id: row.id, name: row.name, email: row.email };
    req.sessionToken = token;
    next();
  };

  const getUserLists = (userId) => {
    const lists = db
      .prepare(`
        SELECT l.id, l.name, l.kind, l.owner_id, o.name AS owner_name, l.invite_code, lm.role
        FROM expense_lists l
        JOIN list_members lm ON lm.list_id = l.id
        JOIN users o ON o.id = l.owner_id
        WHERE lm.user_id = ?
        ORDER BY l.id ASC
      `)
      .all(userId);

    const getMembersStmt = db.prepare(`
      SELECT u.id, u.name, lm.role
      FROM list_members lm
      JOIN users u ON u.id = lm.user_id
      WHERE lm.list_id = ?
      ORDER BY lm.joined_at ASC
    `);

    return lists.map((l) => ({
      ...l,
      members: getMembersStmt.all(l.id)
    }));
  };

  const resolveAuthorizedList = (userId, rawListId) => {
    if (rawListId !== undefined && rawListId !== null && rawListId !== '') {
      const listId = parsePositiveId(rawListId);
      if (!listId) return null;
      const membership = db
        .prepare('SELECT l.* FROM expense_lists l JOIN list_members lm ON lm.list_id = l.id WHERE l.id = ? AND lm.user_id = ?')
        .get(listId, userId);
      return membership || null;
    }
    return db
      .prepare('SELECT l.* FROM expense_lists l JOIN list_members lm ON lm.list_id = l.id WHERE lm.user_id = ? ORDER BY l.id ASC LIMIT 1')
      .get(userId) || null;
  };

  const enrichFixed = (row) => {
    const billing = getNextBillingInfo(row.billing_day);
    const hasEndDate = Boolean(row.end_date);
    const base = {
      ...row,
      is_shared: Boolean(row.is_shared),
      is_loan: Boolean(row.is_loan || hasEndDate),
      is_indefinite: !hasEndDate,
      is_active: Boolean(row.is_active),
      monthly_equivalent: monthlyEquivalent(row.amount, row.frequency),
      ...billing
    };
    if (base.is_loan || hasEndDate) {
      const metrics = computeLoanMetrics(row);
      return {
        ...base,
        ...metrics,
        is_finished: hasEndDate && metrics.months_remaining === 0
      };
    }
    return { ...base, is_finished: false };
  };

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'casa-gastos' });
  });

  // Auth
  app.post('/api/auth/register', async (req, res) => {
    if (req.body?.website) {
      logSecurityEvent('honeypot_triggered', req);
      return res.status(400).json({ error: 'Solicitud rechazada' });
    }
    const name = clampString(req.body?.name, 80);
    const email = clampString(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!(await verifyTurnstileIfEnabled(req, res))) return;

    if (!name) return res.status(400).json({ error: 'El nombre es obligatorio' });
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Introduce un email válido' });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'Ya existe una cuenta con ese email' });
    }

    const info = db
      .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
      .run(name, email, hashPassword(password));
    const userId = Number(info.lastInsertRowid);
    createDefaultListsForUser(db, userId);

    const token = createSession(userId);
    setSessionCookie(req, res, token);
    res.status(201).json({
      token,
      user: { id: userId, name, email },
      lists: getUserLists(userId),
      invitations: []
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    const email = clampString(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    const now = Date.now();
    pruneLoginFailures(now);
    const failure = loginFailures.get(email);
    if (failure?.lockedUntil && failure.lockedUntil > now) {
      logSecurityEvent('account_locked', req, { email });
      return res.status(429).json({ error: 'Cuenta bloqueada temporalmente por intentos fallidos. Inténtalo en 15 minutos.' });
    }
    if (failure?.lockedUntil && failure.lockedUntil <= now) loginFailures.delete(email);

    if (!(await verifyTurnstileIfEnabled(req, res))) return;

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      const count = (failure?.count || 0) + 1;
      if (count >= LOGIN_MAX_FAILURES) {
        loginFailures.set(email, { count: 0, lockedUntil: now + LOGIN_LOCK_MS });
        logSecurityEvent('account_locked', req, { email });
        return res.status(429).json({ error: 'Cuenta bloqueada temporalmente por intentos fallidos. Inténtalo en 15 minutos.' });
      }
      loginFailures.set(email, { count, lockedUntil: 0 });
      logSecurityEvent('login_failed', req, { email });
      return res.status(401).json({ error: 'Email o contraseña incorrectos' });
    }
    loginFailures.delete(email);

    const token = createSession(user.id);
    setSessionCookie(req, res, token);
    const invitations = db
      .prepare(`
        SELECT i.id, i.list_id, l.name AS list_name, l.kind AS list_kind, u.name AS invited_by_name, i.created_at
        FROM list_invitations i
        JOIN expense_lists l ON l.id = i.list_id
        JOIN users u ON u.id = i.invited_by
        WHERE i.invited_email = ? AND i.status = 'pending'
        ORDER BY i.id DESC
      `)
      .all(user.email);

    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email },
      lists: getUserLists(user.id),
      invitations
    });
  });

  app.post('/api/auth/forgot-password', async (req, res) => {
    if (!(await verifyTurnstileIfEnabled(req, res))) return;
    const email = clampString(req.body?.email, 120).toLowerCase();
    const user = email ? db.prepare('SELECT id FROM users WHERE email = ?').get(email) : null;
    if (user) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      db.prepare('INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(tokenHash, user.id, expiresAt);
      logSecurityEvent('password_reset_requested', req, { userId: user.id });
      if (process.env.NODE_ENV !== 'production') {
        return res.json({ message: 'Si el email existe, se ha generado el código de recuperación', reset_token: rawToken });
      }
    }
    res.json({ message: 'Si el email existe, se ha generado el código de recuperación' });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const rawToken = clampString(req.body?.token, 128);
    const newPassword = typeof req.body?.new_password === 'string' ? req.body.new_password : '';
    if (!rawToken || newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ error: 'Token inválido o contraseña menor de 6 caracteres' });
    }
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const row = db.prepare('SELECT * FROM password_resets WHERE token_hash = ? AND used = 0').get(tokenHash);
    if (!row || new Date(row.expires_at).getTime() < Date.now()) {
      logSecurityEvent('password_reset_invalid', req);
      return res.status(400).json({ error: 'Token de recuperación inválido o caducado' });
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), row.user_id);
    db.prepare('UPDATE password_resets SET used = 1 WHERE token_hash = ?').run(tokenHash);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);
    res.json({ message: 'Contraseña actualizada correctamente' });
  });

  app.post('/api/auth/logout', requireAuth, (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(req.sessionToken);
    clearSessionCookie(res);
    res.status(204).send();
  });

  app.delete('/api/auth/account', requireAuth, (req, res) => {
    db.prepare('DELETE FROM list_invitations WHERE invited_email = ?').run(req.user.email);
    db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
    clearSessionCookie(res);
    res.status(204).send();
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    const invitations = db
      .prepare(`
        SELECT i.id, i.list_id, l.name AS list_name, l.kind AS list_kind, u.name AS invited_by_name, i.created_at
        FROM list_invitations i
        JOIN expense_lists l ON l.id = i.list_id
        JOIN users u ON u.id = i.invited_by
        WHERE i.invited_email = ? AND i.status = 'pending'
        ORDER BY i.id DESC
      `)
      .all(req.user.email);

    res.json({
      user: req.user,
      lists: getUserLists(req.user.id),
      invitations
    });
  });

  // Shared Expense Lists & Invitations
  app.get('/api/lists', requireAuth, (req, res) => {
    res.json(getUserLists(req.user.id));
  });

  app.post('/api/lists', requireAuth, (req, res) => {
    const name = clampString(req.body?.name, 60);
    const kind = ALLOWED_LIST_KINDS.has(req.body?.kind) ? req.body.kind : 'otro';
    if (!name) return res.status(400).json({ error: 'El nombre de la lista es obligatorio' });

    const info = db
      .prepare('INSERT INTO expense_lists (name, kind, owner_id, invite_code) VALUES (?, ?, ?, ?)')
      .run(name, kind, req.user.id, generateInviteCode());
    db.prepare('INSERT INTO list_members (list_id, user_id, role) VALUES (?, ?, ?)').run(info.lastInsertRowid, req.user.id, 'owner');

    const created = getUserLists(req.user.id).find((l) => l.id === Number(info.lastInsertRowid));
    res.status(201).json(created);
  });

  app.post('/api/lists/:id/invite', requireAuth, (req, res) => {
    const listId = parsePositiveId(req.params.id);
    if (!listId) return res.status(400).json({ error: 'ID de lista inválido' });

    const list = resolveAuthorizedList(req.user.id, listId);
    if (!list) return res.status(403).json({ error: 'No tienes acceso a esta lista' });

    const invitedEmail = clampString(req.body?.email, 120).toLowerCase();
    if (!invitedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invitedEmail)) {
      return res.status(400).json({ error: 'Introduce un email válido para invitar' });
    }
    if (invitedEmail === req.user.email) {
      return res.status(400).json({ error: 'Ya formas parte de esta lista' });
    }

    const alreadyMember = db
      .prepare('SELECT 1 FROM list_members lm JOIN users u ON u.id = lm.user_id WHERE lm.list_id = ? AND u.email = ?')
      .get(listId, invitedEmail);
    if (alreadyMember) {
      return res.status(409).json({ error: 'Ese usuario ya está en esta lista' });
    }

    const existingInvite = db
      .prepare("SELECT id FROM list_invitations WHERE list_id = ? AND invited_email = ? AND status = 'pending'")
      .get(listId, invitedEmail);
    if (existingInvite) {
      return res.status(409).json({ error: 'Ya hay una invitación pendiente para ese email' });
    }

    const info = db
      .prepare('INSERT INTO list_invitations (list_id, invited_email, invited_by) VALUES (?, ?, ?)')
      .run(listId, invitedEmail, req.user.id);

    res.status(201).json({
      id: Number(info.lastInsertRowid),
      list_id: listId,
      invited_email: invitedEmail,
      status: 'pending'
    });
  });

  app.post('/api/lists/join', requireAuth, (req, res) => {
    const code = clampString(req.body?.invite_code, 16).toUpperCase();
    if (!code) return res.status(400).json({ error: 'Código de invitación obligatorio' });

    const list = db.prepare('SELECT * FROM expense_lists WHERE invite_code = ?').get(code);
    if (!list) return res.status(404).json({ error: 'Código de invitación no encontrado' });

    db.prepare('INSERT OR IGNORE INTO list_members (list_id, user_id, role) VALUES (?, ?, ?)').run(list.id, req.user.id, 'member');
    db.prepare("UPDATE list_invitations SET status = 'accepted' WHERE list_id = ? AND invited_email = ? AND status = 'pending'").run(list.id, req.user.email);

    const joined = getUserLists(req.user.id).find((l) => l.id === list.id);
    res.json(joined);
  });

  app.delete('/api/lists/:id/members/:userId', requireAuth, (req, res) => {
    const listId = parsePositiveId(req.params.id);
    const targetUserId = parsePositiveId(req.params.userId);
    if (!listId || !targetUserId) return res.status(400).json({ error: 'ID inválido' });

    const list = resolveAuthorizedList(req.user.id, listId);
    if (!list) return res.status(403).json({ error: 'Sin acceso a esta lista' });
    if (list.owner_id !== req.user.id && targetUserId !== req.user.id) {
      return res.status(403).json({ error: 'Solo el propietario puede eliminar miembros' });
    }
    if (targetUserId === list.owner_id) {
      return res.status(400).json({ error: 'El propietario no puede abandonar su propia lista' });
    }

    db.prepare('DELETE FROM list_members WHERE list_id = ? AND user_id = ?').run(listId, targetUserId);
    res.status(204).send();
  });

  app.delete('/api/lists/:id', requireAuth, (req, res) => {
    const listId = parsePositiveId(req.params.id);
    if (!listId) return res.status(400).json({ error: 'ID inválido' });

    const list = db.prepare('SELECT * FROM expense_lists WHERE id = ?').get(listId);
    if (!list) return res.status(404).json({ error: 'Lista no encontrada' });
    if (list.owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Solo el propietario puede eliminar esta lista' });
    }

    const totalLists = db.prepare('SELECT COUNT(*) AS count FROM list_members WHERE user_id = ?').get(req.user.id).count;
    if (totalLists <= 1) {
      return res.status(400).json({ error: 'Debes conservar al menos una lista activa' });
    }

    db.prepare('DELETE FROM expense_lists WHERE id = ?').run(listId);
    res.status(204).send();
  });

  app.post('/api/invitations/:id/accept', requireAuth, (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: 'ID inválido' });

    const inv = db
      .prepare("SELECT * FROM list_invitations WHERE id = ? AND invited_email = ? AND status = 'pending'")
      .get(id, req.user.email);
    if (!inv) return res.status(404).json({ error: 'Invitación no encontrada' });

    db.prepare('INSERT OR IGNORE INTO list_members (list_id, user_id, role) VALUES (?, ?, ?)').run(inv.list_id, req.user.id, 'member');
    db.prepare("UPDATE list_invitations SET status = 'accepted' WHERE id = ?").run(id);
    res.json({ status: 'accepted', list_id: inv.list_id });
  });

  app.post('/api/invitations/:id/decline', requireAuth, (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: 'ID inválido' });

    const result = db
      .prepare("UPDATE list_invitations SET status = 'declined' WHERE id = ? AND invited_email = ? AND status = 'pending'")
      .run(id, req.user.email);
    if (result.changes === 0) return res.status(404).json({ error: 'Invitación no encontrada' });
    res.json({ status: 'declined' });
  });

  // Incomes
  app.get('/api/incomes', requireAuth, (req, res) => {
    const list = resolveAuthorizedList(req.user.id, req.query.list_id);
    if (!list) return res.status(403).json({ error: 'Sin acceso a esta lista' });

    const month = normalizeMonth(req.query.month);
    const rows = db
      .prepare('SELECT * FROM incomes WHERE list_id = ? AND (month = ? OR is_recurring = 1) ORDER BY id DESC')
      .all(list.id, month);
    res.json(rows.map((r) => ({ ...r, is_recurring: Boolean(r.is_recurring) })));
  });

  app.post('/api/incomes', requireAuth, (req, res) => {
    const list = resolveAuthorizedList(req.user.id, req.body?.list_id);
    if (!list) return res.status(403).json({ error: 'Sin acceso a esta lista' });

    const title = clampString(req.body?.title, 120);
    if (!title) return res.status(400).json({ error: 'El concepto es obligatorio' });

    const numAmount = Number(req.body?.amount);
    if (!Number.isFinite(numAmount) || numAmount < 0) {
      return res.status(400).json({ error: 'Importe inválido' });
    }
    const targetMonth = normalizeMonth(req.body?.month);
    const isRecurring = req.body?.is_recurring !== false;

    const info = db
      .prepare('INSERT INTO incomes (list_id, scope, title, amount, member_id, month, is_recurring) VALUES (?, ?, ?, ?, NULL, ?, ?)')
      .run(list.id, list.kind, title, round2(numAmount), targetMonth, isRecurring ? 1 : 0);

    const created = db.prepare('SELECT * FROM incomes WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ ...created, is_recurring: Boolean(created.is_recurring) });
  });

  app.delete('/api/incomes/:id', requireAuth, (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: 'ID inválido' });
    const row = db.prepare('SELECT list_id FROM incomes WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'Ingreso no encontrado' });
    if (!resolveAuthorizedList(req.user.id, row.list_id)) return res.status(403).json({ error: 'Sin acceso' });

    db.prepare('DELETE FROM incomes WHERE id = ?').run(id);
    res.status(204).send();
  });

  // Fixed Expenses & Loans
  app.get('/api/fixed-expenses', requireAuth, (req, res) => {
    const list = resolveAuthorizedList(req.user.id, req.query.list_id);
    if (!list) return res.status(403).json({ error: 'Sin acceso a esta lista' });

    const rows = db
      .prepare('SELECT * FROM fixed_expenses WHERE list_id = ? ORDER BY is_loan DESC, billing_day ASC, id ASC')
      .all(list.id);
    res.json(rows.map(enrichFixed));
  });

  app.post('/api/fixed-expenses', requireAuth, (req, res, next) => {
    try {
      const b = req.body || {};
      const list = resolveAuthorizedList(req.user.id, b.list_id);
      if (!list) return res.status(403).json({ error: 'Sin acceso a esta lista' });

      const safeName = clampString(b.name, 120);
      if (!safeName) return res.status(400).json({ error: 'El nombre es obligatorio' });

      const amount = Number(b.amount);
      if (!Number.isFinite(amount) || amount < 0) {
        return res.status(400).json({ error: 'Importe inválido' });
      }
      const rawDay = b.billing_day !== undefined ? Number(b.billing_day) : 1;
      if (!Number.isFinite(rawDay) || rawDay < 1 || rawDay > 31) {
        return res.status(400).json({ error: 'El día de cobro debe estar entre 1 y 31' });
      }
      const billingDay = Math.trunc(rawDay);
      const startDate = validateOptionalISODate(b.start_date, 'start_date');
      const endDate = validateOptionalISODate(b.end_date, 'end_date');

      let totalAmount = null;
      if (b.total_amount !== undefined && b.total_amount !== null && b.total_amount !== '') {
        const parsedTotal = Number(b.total_amount);
        if (!Number.isFinite(parsedTotal) || parsedTotal < 0) {
          return res.status(400).json({ error: 'Importe total inicial inválido' });
        }
        totalAmount = round2(parsedTotal);
      }

      const isLoan = endDate ? 1 : (b.is_loan ? 1 : 0);
      const category = ALLOWED_FIXED_CATEGORIES.has(b.category) ? b.category : (isLoan ? 'prestamo' : 'suministros');
      const frequency = ALLOWED_FREQUENCIES.has(b.frequency) ? b.frequency : 'monthly';

      const info = db
        .prepare(`
          INSERT INTO fixed_expenses (
            list_id, scope, name, category, amount, billing_day, frequency, member_id, is_shared,
            is_loan, start_date, end_date, total_amount, remaining_override, is_active, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 1, ?, ?, ?, ?, NULL, ?, ?)
        `)
        .run(
          list.id,
          list.kind,
          safeName,
          category,
          round2(amount),
          billingDay,
          frequency,
          isLoan,
          startDate,
          endDate,
          totalAmount,
          b.is_active === false ? 0 : 1,
          clampString(b.notes, 500)
        );

      const created = db.prepare('SELECT * FROM fixed_expenses WHERE id = ?').get(info.lastInsertRowid);
      res.status(201).json(enrichFixed(created));
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/fixed-expenses/:id', requireAuth, (req, res, next) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'ID inválido' });

      const existing = db.prepare('SELECT * FROM fixed_expenses WHERE id = ?').get(id);
      if (!existing) return res.status(404).json({ error: 'Gasto fijo no encontrado' });
      if (!resolveAuthorizedList(req.user.id, existing.list_id)) return res.status(403).json({ error: 'Sin acceso' });

      const b = req.body || {};
      const name = clampString(b.name, 120) || existing.name;
      const amount = b.amount !== undefined ? Number(b.amount) : existing.amount;
      if (!Number.isFinite(amount) || amount < 0) {
        return res.status(400).json({ error: 'Importe inválido' });
      }
      const rawDay = b.billing_day !== undefined ? Number(b.billing_day) : existing.billing_day;
      if (!Number.isFinite(rawDay) || rawDay < 1 || rawDay > 31) {
        return res.status(400).json({ error: 'El día de cobro debe estar entre 1 y 31' });
      }
      const billingDay = Math.trunc(rawDay);

      const nextStartDate = b.start_date !== undefined ? validateOptionalISODate(b.start_date, 'start_date') : existing.start_date;
      const nextEndDate = b.end_date !== undefined ? validateOptionalISODate(b.end_date, 'end_date') : existing.end_date;

      let nextTotalAmount = existing.total_amount;
      if (b.total_amount !== undefined) {
        if (b.total_amount === null || b.total_amount === '') {
          nextTotalAmount = null;
        } else {
          const parsedTotal = Number(b.total_amount);
          if (!Number.isFinite(parsedTotal) || parsedTotal < 0) {
            return res.status(400).json({ error: 'Importe total inicial inválido' });
          }
          nextTotalAmount = round2(parsedTotal);
        }
      }

      const isLoan = nextEndDate ? 1 : (b.is_loan !== undefined ? (b.is_loan ? 1 : 0) : 0);
      const category = b.category !== undefined && ALLOWED_FIXED_CATEGORIES.has(b.category) ? b.category : existing.category;
      const frequency = b.frequency !== undefined && ALLOWED_FREQUENCIES.has(b.frequency) ? b.frequency : existing.frequency;

      db.prepare(`
        UPDATE fixed_expenses SET
          name = ?, category = ?, amount = ?, billing_day = ?, frequency = ?,
          is_loan = ?, start_date = ?, end_date = ?, total_amount = ?, is_active = ?, notes = ?
        WHERE id = ?
      `).run(
        name,
        category,
        round2(amount),
        billingDay,
        frequency,
        isLoan,
        nextStartDate,
        nextEndDate,
        nextTotalAmount,
        b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing.is_active,
        b.notes !== undefined ? clampString(b.notes, 500) : existing.notes,
        id
      );

      const updated = db.prepare('SELECT * FROM fixed_expenses WHERE id = ?').get(id);
      res.json(enrichFixed(updated));
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/fixed-expenses/:id', requireAuth, (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: 'ID inválido' });
    const row = db.prepare('SELECT list_id FROM fixed_expenses WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'Gasto fijo no encontrado' });
    if (!resolveAuthorizedList(req.user.id, row.list_id)) return res.status(403).json({ error: 'Sin acceso' });

    db.prepare('DELETE FROM fixed_expenses WHERE id = ?').run(id);
    res.status(204).send();
  });

  // Variable Expenses (Compras)
  app.get('/api/expenses', requireAuth, (req, res) => {
    const list = resolveAuthorizedList(req.user.id, req.query.list_id);
    if (!list) return res.status(403).json({ error: 'Sin acceso a esta lista' });

    const month = normalizeMonth(req.query.month);
    const { start, endExclusive } = monthDateRange(month);
    const category = typeof req.query.category === 'string' && req.query.category !== 'all' ? req.query.category : null;

    let sql = 'SELECT * FROM expenses WHERE list_id = ? AND date >= ? AND date < ?';
    const params = [list.id, start, endExclusive];
    if (category) {
      sql += ' AND category = ?';
      params.push(category);
    }
    sql += ' ORDER BY date DESC, id DESC';

    const rows = db.prepare(sql).all(...params);
    res.json(rows.map((r) => ({ ...r, is_shared: Boolean(r.is_shared) })));
  });

  app.post('/api/expenses', requireAuth, (req, res, next) => {
    try {
      const b = req.body || {};
      const list = resolveAuthorizedList(req.user.id, b.list_id);
      if (!list) return res.status(403).json({ error: 'Sin acceso a esta lista' });

      const safeTitle = clampString(b.title, 120);
      if (!safeTitle) return res.status(400).json({ error: 'El concepto es obligatorio' });

      const amount = Number(b.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ error: 'El importe debe ser mayor que 0' });
      }
      const date = b.date ? validateOptionalISODate(b.date, 'date') : new Date().toISOString().slice(0, 10);
      const category = ALLOWED_EXPENSE_CATEGORIES.has(b.category) ? b.category : 'supermercado';

      const info = db
        .prepare('INSERT INTO expenses (list_id, scope, title, amount, category, date, member_id, is_shared, notes) VALUES (?, ?, ?, ?, ?, ?, NULL, 1, ?)')
        .run(list.id, list.kind, safeTitle, round2(amount), category, date, clampString(b.notes, 500));

      const created = db.prepare('SELECT * FROM expenses WHERE id = ?').get(info.lastInsertRowid);
      res.status(201).json({ ...created, is_shared: Boolean(created.is_shared) });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/expenses/:id', requireAuth, (req, res, next) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'ID inválido' });
      const existing = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
      if (!existing) return res.status(404).json({ error: 'Compra no encontrada' });
      if (!resolveAuthorizedList(req.user.id, existing.list_id)) return res.status(403).json({ error: 'Sin acceso' });

      const b = req.body || {};
      const title = clampString(b.title, 120) || existing.title;
      const amount = b.amount !== undefined ? Number(b.amount) : existing.amount;
      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ error: 'El importe debe ser mayor que 0' });
      }
      const date = b.date !== undefined ? validateOptionalISODate(b.date, 'date') : existing.date;
      const category = b.category !== undefined && ALLOWED_EXPENSE_CATEGORIES.has(b.category) ? b.category : existing.category;

      db.prepare('UPDATE expenses SET title = ?, amount = ?, category = ?, date = ?, notes = ? WHERE id = ?')
        .run(title, round2(amount), category, date || existing.date, b.notes !== undefined ? clampString(b.notes, 500) : existing.notes, id);

      const updated = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
      res.json({ ...updated, is_shared: Boolean(updated.is_shared) });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/expenses/:id', requireAuth, (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: 'ID inválido' });
    const row = db.prepare('SELECT list_id FROM expenses WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'Compra no encontrada' });
    if (!resolveAuthorizedList(req.user.id, row.list_id)) return res.status(403).json({ error: 'Sin acceso' });

    db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
    res.status(204).send();
  });

  // Monthly Summary
  app.get('/api/summary', requireAuth, (req, res) => {
    const list = resolveAuthorizedList(req.user.id, req.query.list_id);
    if (!list) return res.status(403).json({ error: 'Sin acceso a esta lista' });

    const month = normalizeMonth(req.query.month);
    const { start, endExclusive } = monthDateRange(month);

    const incomes = db
      .prepare('SELECT * FROM incomes WHERE list_id = ? AND (month = ? OR is_recurring = 1)')
      .all(list.id, month);
    const fixedRows = db
      .prepare('SELECT * FROM fixed_expenses WHERE list_id = ? AND is_active = 1')
      .all(list.id)
      .map(enrichFixed);
    const activeFixedRows = fixedRows.filter((f) => !f.is_finished);

    const variableRows = db
      .prepare('SELECT * FROM expenses WHERE list_id = ? AND date >= ? AND date < ? ORDER BY date DESC, id DESC')
      .all(list.id, start, endExclusive);

    const totalIncome = round2(incomes.reduce((acc, i) => acc + Number(i.amount), 0));
    const totalFixed = round2(activeFixedRows.reduce((acc, f) => acc + f.monthly_equivalent, 0));
    const totalVariable = round2(variableRows.reduce((acc, e) => acc + Number(e.amount), 0));
    const available = round2(totalIncome - totalFixed - totalVariable);

    const categoryTotals = new Map();
    for (const f of activeFixedRows) {
      categoryTotals.set(f.category, round2((categoryTotals.get(f.category) || 0) + f.monthly_equivalent));
    }
    for (const e of variableRows) {
      categoryTotals.set(e.category, round2((categoryTotals.get(e.category) || 0) + Number(e.amount)));
    }
    const categories = Array.from(categoryTotals.entries())
      .map(([category, total]) => ({ category, total }))
      .sort((a, b) => b.total - a.total);

    const upcomingBills = activeFixedRows
      .filter((f) => f.days_until <= 15)
      .sort((a, b) => a.days_until - b.days_until);

    const loans = activeFixedRows.filter((f) => f.is_loan);
    const totalDebtRemaining = round2(loans.reduce((acc, l) => acc + (l.remaining_amount || 0), 0));

    res.json({
      month,
      list_id: list.id,
      totals: {
        income: totalIncome,
        fixed: totalFixed,
        variable: totalVariable,
        spent: round2(totalFixed + totalVariable),
        available,
        debt_remaining: totalDebtRemaining
      },
      categories,
      upcoming_bills: upcomingBills,
      loans,
      members: []
    });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Ruta de API no encontrada' });
  });

  // Serve built web frontend if present
  const webDist = path.join(__dirname, '../../web/dist');
  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get(/^(?!\/api).*/, (req, res) => {
      const status = req.path === '/' ? 200 : 404;
      res.status(status).sendFile(path.join(webDist, 'index.html'));
    });
  }

  // Global error handler
  app.use((err, req, res, _next) => {
    const status = err?.status || (err?.type === 'entity.parse.failed' ? 400 : 500);
    if (status === 403) logSecurityEvent('forbidden_or_cors', req, { error: err?.message });
    const message = status >= 500 ? 'Error interno del servidor' : (err?.message || 'Solicitud inválida');
    res.status(status).json({ error: message });
  });

  return { app, db };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3001;
  const { app } = createApp();
  app.listen(port, () => {
    console.log(`CasaGastos API listening on http://localhost:${port}`);
  });
}
