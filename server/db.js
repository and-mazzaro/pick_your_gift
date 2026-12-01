import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPasswordHash(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, originalHex] = stored.split(':');
  const derived = crypto.scryptSync(String(password), salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

/**
 * Initializes SQLite database with tables for settings, sessions, events, and requests.
 */
export function initDatabase(dbPath) {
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

  const defaultPartnerPwd = process.env.PARTNER_PASSWORD || 'amore2026';
  const defaultAdminPwd = process.env.ADMIN_PASSWORD || 'admin2026';

  const getSetting = db.prepare('SELECT value FROM settings WHERE key = ?');
  const setSetting = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');

  if (!getSetting.get('partner_password_hash')) {
    setSetting.run('partner_password_hash', hashPassword(defaultPartnerPwd));
  }
  if (!getSetting.get('admin_password_hash')) {
    setSetting.run('admin_password_hash', hashPassword(defaultAdminPwd));
  }

  return {
    db,
    verifyRolePassword(role, password) {
      const key = role === 'admin' ? 'admin_password_hash' : 'partner_password_hash';
      const row = getSetting.get(key);
      if (!row) return false;
      return verifyPasswordHash(password, row.value);
    },
    updateRolePassword(role, newPassword) {
      const key = role === 'admin' ? 'admin_password_hash' : 'partner_password_hash';
      setSetting.run(key, hashPassword(newPassword));
    }
  };
}
