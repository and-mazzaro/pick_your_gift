import path from 'node:path';
import { createPostgresStore } from './store-postgres.js';
import { createSqliteStore } from './store-sqlite.js';

const PREFERRED_ENV_KEYS = [
  'DATABASE_URL',
  'POSTGRES_URL',
  'POSTGRES_PRISMA_URL',
  'POSTGRES_URL_NON_POOLING',
  'DATABASE_URL_UNPOOLED'
];

export function resolvePostgresUrl(env = process.env) {
  for (const key of PREFERRED_ENV_KEYS) {
    const val = env[key];
    if (val && /^postgres(ql)?:\/\//i.test(val.trim())) {
      return { url: val.trim(), sourceKey: key };
    }
  }

  for (const [key, val] of Object.entries(env)) {
    if (
      val &&
      /(_DATABASE_URL|_POSTGRES_URL|_POSTGRES_PRISMA_URL|_POSTGRES_URL_NON_POOLING)$/i.test(key) &&
      /^postgres(ql)?:\/\//i.test(val.trim())
    ) {
      return { url: val.trim(), sourceKey: key };
    }
  }

  return { url: '', sourceKey: null };
}

export async function initStore(options = {}) {
  const hasExplicitUrl = Object.prototype.hasOwnProperty.call(options, 'databaseUrl');
  const resolved = hasExplicitUrl
    ? { url: options.databaseUrl || '', sourceKey: 'options.databaseUrl' }
    : resolvePostgresUrl(process.env);

  if (resolved.url) {
    return createPostgresStore(resolved.url);
  }

  if (process.env.VERCEL && !options.allowLocalFallback) {
    const relatedKeys = Object.keys(process.env).filter((k) =>
      /(DATABASE|POSTGRES|SUPABASE|NEON)/i.test(k)
    );
    const hint =
      relatedKeys.length > 0
        ? ` Variabili trovate ma non valide come URL Postgres: ${relatedKeys.join(', ')}.`
        : ' Nessuna variabile DATABASE_URL / POSTGRES_URL presente in questo deployment (dopo aver collegato Storage su Vercel è necessario fare Redeploy).';
    throw new Error(
      `Database Postgres non configurato su Vercel.${hint}`
    );
  }

  const dbPath =
    options.dbPath ||
    process.env.DB_PATH ||
    path.resolve(process.cwd(), 'data', 'wishlist.db');

  return createSqliteStore(dbPath);
}
