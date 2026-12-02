import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { initStore, resolvePostgresUrl } from './store.js';
import { createApp } from './app.js';

async function startTestServer() {
  const store = await initStore({ dbPath: ':memory:', databaseUrl: '' });
  const app = createApp({
    store,
    getNow: () => new Date('2026-12-01T10:00:00Z')
  });
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}`, store });
    });
  });
}

async function loginAs(baseUrl, role, password) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role, password })
  });
  const cookie = res.headers.get('set-cookie')?.split(';')[0] || '';
  return { res, cookie };
}

describe('RottaNoi API privacy & workflows', () => {
  let ctx;

  beforeEach(async () => {
    ctx = await startTestServer();
  });

  afterEach(async () => {
    ctx.server.close();
    await ctx.store.close();
  });

  it('rejects unauthenticated requests and prevents partner from accessing admin routes', async () => {
    const unauth = await fetch(`${ctx.baseUrl}/api/partner/requests`);
    assert.equal(unauth.status, 401);

    const { res: loginRes, cookie } = await loginAs(ctx.baseUrl, 'partner', 'amore2026');
    assert.equal(loginRes.status, 200);

    const adminTry = await fetch(`${ctx.baseUrl}/api/admin/overview`, {
      headers: { Cookie: cookie }
    });
    assert.equal(adminTry.status, 403);
  });

  it('strips all admin spoiler fields from partner endpoints', async () => {
    const { cookie: adminCookie } = await loginAs(ctx.baseUrl, 'admin', 'admin2026');
    const { cookie: partnerCookie } = await loginAs(ctx.baseUrl, 'partner', 'amore2026');

    const evRes = await fetch(`${ctx.baseUrl}/api/admin/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        title: 'Mesiversario',
        type: 'mesiversario',
        base_date: '2025-06-14',
        recurrence: 'monthly',
        lead_days: 10
      })
    });
    const { event } = await evRes.json();

    const createRes = await fetch(`${ctx.baseUrl}/api/partner/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: partnerCookie },
      body: JSON.stringify({
        title: 'Borsa cuoio',
        category: 'Moda & Beauty',
        priority: 'alta',
        price_hint: '€ 150'
      })
    });
    assert.equal(createRes.status, 201);
    const { request: created } = await createRes.json();

    await fetch(`${ctx.baseUrl}/api/admin/requests/${created.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        admin_status: 'acquistato',
        event_id: event.id,
        budget_actual: 145,
        admin_notes: 'Presa in segreto!'
      })
    });

    const partnerListRes = await fetch(`${ctx.baseUrl}/api/partner/requests`, {
      headers: { Cookie: partnerCookie }
    });
    const partnerJson = await partnerListRes.json();
    assert.equal(partnerJson.requests.length, 1);
    const row = partnerJson.requests[0];
    assert.equal(row.title, 'Borsa cuoio');
    assert.equal(row.admin_status, undefined);
    assert.equal(row.admin_notes, undefined);
    assert.equal(row.budget_actual, undefined);
    assert.equal(row.event_id, undefined);
  });

  it('generates on-demand HTML, MD, and CSV reports only for admin', async () => {
    const { cookie: partnerCookie } = await loginAs(ctx.baseUrl, 'partner', 'amore2026');
    const partnerRep = await fetch(`${ctx.baseUrl}/api/admin/report`, {
      headers: { Cookie: partnerCookie }
    });
    assert.equal(partnerRep.status, 403);

    const { cookie: adminCookie } = await loginAs(ctx.baseUrl, 'admin', 'admin2026');
    await fetch(`${ctx.baseUrl}/api/admin/seed-demo`, {
      method: 'POST',
      headers: { Cookie: adminCookie }
    });

    const htmlRep = await fetch(`${ctx.baseUrl}/api/admin/report?format=html`, {
      headers: { Cookie: adminCookie }
    });
    assert.equal(htmlRep.status, 200);
    assert.match(htmlRep.headers.get('content-disposition'), /attachment; filename="report-acquisti-2026-12-01\.html"/);
    const htmlBody = await htmlRep.text();
    assert.match(htmlBody, /Borsa tracolla pelle cuoio/);
    assert.match(htmlBody, /Mesiversario #18/);

    const mdRep = await fetch(`${ctx.baseUrl}/api/admin/report?format=md`, {
      headers: { Cookie: adminCookie }
    });
    assert.equal(mdRep.status, 200);
    assert.match(await mdRep.text(), /# Report Completo Acquisti/);

    const csvRep = await fetch(`${ctx.baseUrl}/api/admin/report?format=csv`, {
      headers: { Cookie: adminCookie }
    });
    assert.equal(csvRep.status, 200);
    assert.match(await csvRep.text(), /Borsa tracolla pelle cuoio/);
  });

  it('resolves standard and prefixed Postgres environment variables for Vercel Storage', () => {
    const standard = resolvePostgresUrl({ DATABASE_URL: 'postgresql://user:pass@host/db' });
    assert.equal(standard.sourceKey, 'DATABASE_URL');

    const prefixed = resolvePostgresUrl({ STORAGE_POSTGRES_URL: 'postgres://user:pass@host/db?sslmode=require' });
    assert.equal(prefixed.sourceKey, 'STORAGE_POSTGRES_URL');

    const neon = resolvePostgresUrl({ NEON_DATABASE_URL: 'postgresql://user:pass@ep.neon.tech/neondb' });
    assert.equal(neon.sourceKey, 'NEON_DATABASE_URL');

    const empty = resolvePostgresUrl({ SOME_OTHER_VAR: 'hello' });
    assert.equal(empty.url, '');
  });
});
