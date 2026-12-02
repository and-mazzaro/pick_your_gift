import pg from 'pg';
import { hashPassword, verifyPasswordHash } from './passwords.js';

const { Pool } = pg;

const PARTNER_COLUMNS =
  'id, title, category, description, link, price_hint, priority, desired_date, created_at, updated_at';

function normalizeRequestRow(row) {
  if (!row) return null;
  return {
    ...row,
    id: Number(row.id),
    event_id: row.event_id !== null && row.event_id !== undefined ? Number(row.event_id) : null,
    budget_actual:
      row.budget_actual !== null && row.budget_actual !== undefined ? Number(row.budget_actual) : null
  };
}

function normalizeEventRow(row) {
  if (!row) return null;
  return {
    ...row,
    id: Number(row.id),
    lead_days: Number(row.lead_days)
  };
}

export async function createPostgresStore(connectionString) {
  const isLocal = /localhost|127\.0\.0\.1/i.test(connectionString);
  const pool = new Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 5
  });

  await pool.query(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      role TEXT NOT NULL CHECK (role IN ('partner', 'admin')),
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS events (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('anniversary', 'mesiversario', 'birthday', 'special')),
      base_date TEXT NOT NULL,
      recurrence TEXT NOT NULL CHECK (recurrence IN ('none', 'monthly', 'yearly')),
      lead_days INTEGER NOT NULL DEFAULT 14,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS requests (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Regalo',
      description TEXT NOT NULL DEFAULT '',
      link TEXT NOT NULL DEFAULT '',
      price_hint TEXT NOT NULL DEFAULT '',
      priority TEXT NOT NULL DEFAULT 'media' CHECK (priority IN ('sogno', 'alta', 'media', 'bassa')),
      desired_date TEXT,
      admin_status TEXT NOT NULL DEFAULT 'da_valutare' CHECK (admin_status IN ('da_valutare', 'pianificato', 'acquistato', 'consegnato', 'archiviato')),
      event_id INTEGER REFERENCES events(id) ON DELETE SET NULL,
      custom_buy_by TEXT,
      budget_actual DOUBLE PRECISION,
      admin_notes TEXT NOT NULL DEFAULT '',
      purchased_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  async function getSetting(key) {
    const res = await pool.query('SELECT value FROM settings WHERE key = $1', [key]);
    return res.rows[0]?.value ?? null;
  }

  async function setSetting(key, value) {
    await pool.query(
      `INSERT INTO settings (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [key, value]
    );
  }

  if (!(await getSetting('partner_password_hash'))) {
    await setSetting('partner_password_hash', hashPassword(process.env.PARTNER_PASSWORD || 'amore2026'));
  }
  if (!(await getSetting('admin_password_hash'))) {
    await setSetting('admin_password_hash', hashPassword(process.env.ADMIN_PASSWORD || 'admin2026'));
  }

  return {
    async verifyRolePassword(role, password) {
      const customKey = role === 'admin' ? 'admin_password_customized' : 'partner_password_customized';
      const envPwd = role === 'admin' ? process.env.ADMIN_PASSWORD : process.env.PARTNER_PASSWORD;
      const isCustomized = (await getSetting(customKey)) === '1';
      if (!isCustomized && envPwd) {
        return password === envPwd;
      }
      const key = role === 'admin' ? 'admin_password_hash' : 'partner_password_hash';
      const stored = await getSetting(key);
      if (!stored) return false;
      return verifyPasswordHash(password, stored);
    },

    async updateRolePassword(role, newPassword) {
      const key = role === 'admin' ? 'admin_password_hash' : 'partner_password_hash';
      const customKey = role === 'admin' ? 'admin_password_customized' : 'partner_password_customized';
      await setSetting(key, hashPassword(newPassword));
      await setSetting(customKey, '1');
    },

    async createSession(token, role, createdAt, expiresAt) {
      await pool.query('INSERT INTO sessions (token, role, created_at, expires_at) VALUES ($1, $2, $3, $4)', [
        token,
        role,
        createdAt,
        expiresAt
      ]);
    },

    async findSession(token) {
      const res = await pool.query('SELECT token, role, expires_at FROM sessions WHERE token = $1', [token]);
      return res.rows[0] || null;
    },

    async deleteSession(token) {
      await pool.query('DELETE FROM sessions WHERE token = $1', [token]);
    },

    async listPartnerRequests() {
      const res = await pool.query(`SELECT ${PARTNER_COLUMNS} FROM requests ORDER BY created_at DESC`);
      return res.rows.map((r) => ({ ...r, id: Number(r.id) }));
    },

    async getPartnerRequestById(id) {
      const res = await pool.query(`SELECT ${PARTNER_COLUMNS} FROM requests WHERE id = $1`, [id]);
      const row = res.rows[0];
      return row ? { ...row, id: Number(row.id) } : null;
    },

    async createPartnerRequest(data) {
      const res = await pool.query(
        `INSERT INTO requests (title, category, description, link, price_hint, priority, desired_date, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING ${PARTNER_COLUMNS}`,
        [
          data.title,
          data.category,
          data.description,
          data.link,
          data.price_hint,
          data.priority,
          data.desired_date,
          data.created_at,
          data.updated_at
        ]
      );
      return { ...res.rows[0], id: Number(res.rows[0].id) };
    },

    async updatePartnerRequest(id, data) {
      const res = await pool.query(
        `UPDATE requests
         SET title = $1, category = $2, description = $3, link = $4, price_hint = $5, priority = $6, desired_date = $7, updated_at = $8
         WHERE id = $9
         RETURNING ${PARTNER_COLUMNS}`,
        [
          data.title,
          data.category,
          data.description,
          data.link,
          data.price_hint,
          data.priority,
          data.desired_date,
          data.updated_at,
          id
        ]
      );
      const row = res.rows[0];
      return row ? { ...row, id: Number(row.id) } : null;
    },

    async deleteRequest(id) {
      const res = await pool.query('DELETE FROM requests WHERE id = $1', [id]);
      return res.rowCount > 0;
    },

    async listAllRequests() {
      const res = await pool.query('SELECT * FROM requests ORDER BY created_at DESC');
      return res.rows.map(normalizeRequestRow);
    },

    async getAdminRequestById(id) {
      const res = await pool.query('SELECT * FROM requests WHERE id = $1', [id]);
      return normalizeRequestRow(res.rows[0]);
    },

    async createAdminRequest(data) {
      const res = await pool.query(
        `INSERT INTO requests (
          title, category, description, link, price_hint, priority, desired_date,
          admin_status, event_id, custom_buy_by, budget_actual, admin_notes, purchased_at, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
        RETURNING id`,
        [
          data.title,
          data.category,
          data.description,
          data.link,
          data.price_hint,
          data.priority,
          data.desired_date,
          data.admin_status,
          data.event_id,
          data.custom_buy_by,
          data.budget_actual,
          data.admin_notes,
          data.purchased_at,
          data.created_at,
          data.updated_at
        ]
      );
      return Number(res.rows[0].id);
    },

    async updateAdminRequest(id, data) {
      await pool.query(
        `UPDATE requests
         SET title = $1, category = $2, description = $3, link = $4, price_hint = $5, priority = $6, desired_date = $7,
             admin_status = $8, event_id = $9, custom_buy_by = $10, budget_actual = $11, admin_notes = $12, purchased_at = $13, updated_at = $14
         WHERE id = $15`,
        [
          data.title,
          data.category,
          data.description,
          data.link,
          data.price_hint,
          data.priority,
          data.desired_date,
          data.admin_status,
          data.event_id,
          data.custom_buy_by,
          data.budget_actual,
          data.admin_notes,
          data.purchased_at,
          data.updated_at,
          id
        ]
      );
    },

    async listEvents() {
      const res = await pool.query('SELECT * FROM events ORDER BY base_date ASC');
      return res.rows.map(normalizeEventRow);
    },

    async getEventById(id) {
      const res = await pool.query('SELECT * FROM events WHERE id = $1', [id]);
      return normalizeEventRow(res.rows[0]);
    },

    async createEvent(data) {
      const res = await pool.query(
        `INSERT INTO events (title, type, base_date, recurrence, lead_days, notes, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
        [data.title, data.type, data.base_date, data.recurrence, data.lead_days, data.notes, data.created_at]
      );
      return Number(res.rows[0].id);
    },

    async updateEvent(id, data) {
      await pool.query(
        `UPDATE events SET title = $1, type = $2, base_date = $3, recurrence = $4, lead_days = $5, notes = $6 WHERE id = $7`,
        [data.title, data.type, data.base_date, data.recurrence, data.lead_days, data.notes, id]
      );
    },

    async deleteEvent(id) {
      const res = await pool.query('DELETE FROM events WHERE id = $1', [id]);
      return res.rowCount > 0;
    },

    async countData() {
      const r1 = await pool.query('SELECT COUNT(*)::int AS c FROM requests');
      const r2 = await pool.query('SELECT COUNT(*)::int AS c FROM events');
      return { requestsCount: r1.rows[0].c, eventsCount: r2.rows[0].c };
    },

    async close() {
      await pool.end();
    }
  };
}
