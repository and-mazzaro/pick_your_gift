import fs from 'node:fs';
import path from 'node:path';
import { hashPassword, verifyPasswordHash } from './passwords.js';

const PARTNER_COLUMNS =
  'id, title, category, description, link, price_hint, priority, desired_date, created_at, updated_at';

export async function createSqliteStore(dbPath) {
  const { DatabaseSync } = await import('node:sqlite');

  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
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
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('anniversary', 'mesiversario', 'birthday', 'special')),
      base_date TEXT NOT NULL,
      recurrence TEXT NOT NULL CHECK (recurrence IN ('none', 'monthly', 'yearly')),
      lead_days INTEGER NOT NULL DEFAULT 14,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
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
      budget_actual REAL,
      admin_notes TEXT NOT NULL DEFAULT '',
      purchased_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  const getSetting = db.prepare('SELECT value FROM settings WHERE key = ?');
  const setSetting = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');

  const envPartner = process.env.PARTNER_PASSWORD;
  const envAdmin = process.env.ADMIN_PASSWORD;

  if (!getSetting.get('partner_password_hash')) {
    setSetting.run('partner_password_hash', hashPassword(envPartner || 'amore2026'));
  }
  if (!getSetting.get('admin_password_hash')) {
    setSetting.run('admin_password_hash', hashPassword(envAdmin || 'admin2026'));
  }

  return {
    async verifyRolePassword(role, password) {
      const customKey = role === 'admin' ? 'admin_password_customized' : 'partner_password_customized';
      const envPwd = role === 'admin' ? process.env.ADMIN_PASSWORD : process.env.PARTNER_PASSWORD;
      const isCustomized = getSetting.get(customKey)?.value === '1';
      if (!isCustomized && envPwd) {
        return password === envPwd;
      }
      const key = role === 'admin' ? 'admin_password_hash' : 'partner_password_hash';
      const row = getSetting.get(key);
      if (!row) return false;
      return verifyPasswordHash(password, row.value);
    },

    async updateRolePassword(role, newPassword) {
      const key = role === 'admin' ? 'admin_password_hash' : 'partner_password_hash';
      const customKey = role === 'admin' ? 'admin_password_customized' : 'partner_password_customized';
      setSetting.run(key, hashPassword(newPassword));
      setSetting.run(customKey, '1');
    },

    async createSession(token, role, createdAt, expiresAt) {
      db.prepare('INSERT INTO sessions (token, role, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
        token,
        role,
        createdAt,
        expiresAt
      );
    },

    async findSession(token) {
      return db.prepare('SELECT token, role, expires_at FROM sessions WHERE token = ?').get(token) || null;
    },

    async deleteSession(token) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    },

    async listPartnerRequests() {
      return db.prepare(`SELECT ${PARTNER_COLUMNS} FROM requests ORDER BY created_at DESC`).all();
    },

    async getPartnerRequestById(id) {
      return db.prepare(`SELECT ${PARTNER_COLUMNS} FROM requests WHERE id = ?`).get(id) || null;
    },

    async createPartnerRequest(data) {
      const info = db
        .prepare(
          `INSERT INTO requests (title, category, description, link, price_hint, priority, desired_date, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          data.title,
          data.category,
          data.description,
          data.link,
          data.price_hint,
          data.priority,
          data.desired_date,
          data.created_at,
          data.updated_at
        );
      return this.getPartnerRequestById(Number(info.lastInsertRowid));
    },

    async updatePartnerRequest(id, data) {
      db.prepare(
        `UPDATE requests
         SET title = ?, category = ?, description = ?, link = ?, price_hint = ?, priority = ?, desired_date = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        data.title,
        data.category,
        data.description,
        data.link,
        data.price_hint,
        data.priority,
        data.desired_date,
        data.updated_at,
        id
      );
      return this.getPartnerRequestById(id);
    },

    async deleteRequest(id) {
      const info = db.prepare('DELETE FROM requests WHERE id = ?').run(id);
      return info.changes > 0;
    },

    async listAllRequests() {
      return db.prepare('SELECT * FROM requests ORDER BY created_at DESC').all();
    },

    async getAdminRequestById(id) {
      return db.prepare('SELECT * FROM requests WHERE id = ?').get(id) || null;
    },

    async createAdminRequest(data) {
      const info = db
        .prepare(
          `INSERT INTO requests (
            title, category, description, link, price_hint, priority, desired_date,
            admin_status, event_id, custom_buy_by, budget_actual, admin_notes, purchased_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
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
        );
      return Number(info.lastInsertRowid);
    },

    async updateAdminRequest(id, data) {
      db.prepare(
        `UPDATE requests
         SET title = ?, category = ?, description = ?, link = ?, price_hint = ?, priority = ?, desired_date = ?,
             admin_status = ?, event_id = ?, custom_buy_by = ?, budget_actual = ?, admin_notes = ?, purchased_at = ?, updated_at = ?
         WHERE id = ?`
      ).run(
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
      );
    },

    async listEvents() {
      return db.prepare('SELECT * FROM events ORDER BY base_date ASC').all();
    },

    async getEventById(id) {
      return db.prepare('SELECT * FROM events WHERE id = ?').get(id) || null;
    },

    async createEvent(data) {
      const info = db
        .prepare(
          `INSERT INTO events (title, type, base_date, recurrence, lead_days, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(data.title, data.type, data.base_date, data.recurrence, data.lead_days, data.notes, data.created_at);
      return Number(info.lastInsertRowid);
    },

    async updateEvent(id, data) {
      db.prepare(
        `UPDATE events SET title = ?, type = ?, base_date = ?, recurrence = ?, lead_days = ?, notes = ? WHERE id = ?`
      ).run(data.title, data.type, data.base_date, data.recurrence, data.lead_days, data.notes, id);
    },

    async deleteEvent(id) {
      const info = db.prepare('DELETE FROM events WHERE id = ?').run(id);
      return info.changes > 0;
    },

    async countData() {
      const requestsCount = db.prepare('SELECT COUNT(*) AS c FROM requests').get().c;
      const eventsCount = db.prepare('SELECT COUNT(*) AS c FROM events').get().c;
      return { requestsCount, eventsCount };
    },

    async close() {
      db.close();
    }
  };
}
