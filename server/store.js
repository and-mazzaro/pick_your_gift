import path from 'node:path';
import { createPostgresStore } from './store-postgres.js';
import { createSqliteStore } from './store-sqlite.js';

export async function initStore(options = {}) {
  const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL ?? process.env.POSTGRES_URL ?? '';

  if (databaseUrl) {
    return createPostgresStore(databaseUrl);
  }

  if (process.env.VERCEL && !options.allowLocalFallback) {
    throw new Error(
      'Database Postgres non configurato su Vercel: aggiungi un database Postgres (es. Neon o Supabase da Vercel Storage) per impostare DATABASE_URL.'
    );
  }

  const dbPath =
    options.dbPath ||
    process.env.DB_PATH ||
    path.resolve(process.cwd(), 'data', 'wishlist.db');

  return createSqliteStore(dbPath);
}
