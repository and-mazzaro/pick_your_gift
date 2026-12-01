import crypto from 'node:crypto';
import express from 'express';
import {
  computeEventOccurrence,
  enrichRequestForAdmin,
  getTodayISO,
  parseISODateUTC
} from './dates.js';
import {
  generateCsvReport,
  generateHtmlReport,
  generateMarkdownReport
} from './report.js';

const SESSION_COOKIE = 'rottanoi_sid';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

const VALID_PRIORITIES = new Set(['sogno', 'alta', 'media', 'bassa']);
const VALID_STATUSES = new Set(['da_valutare', 'pianificato', 'acquistato', 'consegnato', 'archiviato']);
const VALID_EVENT_TYPES = new Set(['anniversary', 'mesiversario', 'birthday', 'special']);
const VALID_RECURRENCES = new Set(['none', 'monthly', 'yearly']);

function parseCookies(cookieHeader = '') {
  const out = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function sanitizeLink(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(s)) return `https://${s}`;
  return '';
}

function sanitizeOptionalDate(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  return parseISODateUTC(s) ? s : null;
}

const PARTNER_SELECT = `
  SELECT id, title, category, description, link, price_hint, priority, desired_date, created_at, updated_at
  FROM requests
`;

export function createApp({ db, verifyRolePassword, updateRolePassword, getNow = () => new Date() }) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const insertSession = db.prepare(
    'INSERT INTO sessions (token, role, created_at, expires_at) VALUES (?, ?, ?, ?)'
  );
  const findSession = db.prepare('SELECT token, role, expires_at FROM sessions WHERE token = ?');
  const deleteSession = db.prepare('DELETE FROM sessions WHERE token = ?');

  app.use((req, _res, next) => {
    const cookies = parseCookies(req.headers.cookie || '');
    const token = cookies[SESSION_COOKIE];
    req.auth = { authenticated: false, role: null, token: null };
    if (token) {
      const row = findSession.get(token);
      if (row) {
        if (new Date(row.expires_at).getTime() > Date.now()) {
          req.auth = { authenticated: true, role: row.role, token: row.token };
        } else {
          deleteSession.run(token);
        }
      }
    }
    next();
  });

  function requireAuth(req, res, next) {
    if (!req.auth.authenticated) {
      return res.status(401).json({ error: 'Accesso richiesto. Effettua il login.' });
    }
    next();
  }

  function requireAdmin(req, res, next) {
    if (!req.auth.authenticated) {
      return res.status(401).json({ error: 'Accesso richiesto.' });
    }
    if (req.auth.role !== 'admin') {
      return res.status(403).json({ error: 'Permesso riservato esclusivamente all\'Admin.' });
    }
    next();
  }

  function buildAdminSnapshot() {
    const todayISO = getTodayISO(getNow());
    const rawEvents = db.prepare('SELECT * FROM events ORDER BY base_date ASC').all();
    const computedEvents = rawEvents
      .map((ev) => computeEventOccurrence(ev, todayISO))
      .sort((a, b) => a.next_occurrence.localeCompare(b.next_occurrence));

    const eventsMap = new Map(computedEvents.map((ev) => [ev.id, ev]));
    const rawRequests = db.prepare('SELECT * FROM requests ORDER BY created_at DESC').all();
    const enrichedRequests = rawRequests
      .map((r) => enrichRequestForAdmin(r, eventsMap, todayISO))
      .sort((a, b) => {
        const aDone = a.purchase_urgency === 'completato' ? 1 : 0;
        const bDone = b.purchase_urgency === 'completato' ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        if (a.buy_by_date && b.buy_by_date) {
          return a.buy_by_date.localeCompare(b.buy_by_date);
        }
        if (a.buy_by_date) return -1;
        if (b.buy_by_date) return 1;
        return b.created_at.localeCompare(a.created_at);
      });

    const activeItems = enrichedRequests.filter(
      (r) => r.admin_status !== 'acquistato' && r.admin_status !== 'consegnato' && r.admin_status !== 'archiviato'
    );
    const buyNowCount = activeItems.filter((r) => r.purchase_urgency === 'prendere_ora').length;
    const plannedCount = enrichedRequests.filter((r) => r.admin_status === 'pianificato').length;
    const purchasedCount = enrichedRequests.filter(
      (r) => r.admin_status === 'acquistato' || r.admin_status === 'consegnato'
    ).length;
    const budgetAllocated = enrichedRequests
      .filter((r) => r.admin_status !== 'archiviato' && r.budget_actual !== null && r.budget_actual !== undefined)
      .reduce((sum, r) => sum + Number(r.budget_actual || 0), 0);

    return {
      todayISO,
      events: computedEvents,
      requests: enrichedRequests,
      summary: {
        totalRequests: enrichedRequests.length,
        activeCount: activeItems.length,
        buyNowCount,
        plannedCount,
        purchasedCount,
        budgetAllocated,
        nextEvent: computedEvents.find((ev) => ev.days_until_event >= 0) || computedEvents[0] || null
      }
    };
  }

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, today: getTodayISO(getNow()) });
  });

  // Auth
  app.get('/api/auth/me', (req, res) => {
    res.json({ authenticated: req.auth.authenticated, role: req.auth.role });
  });

  app.post('/api/auth/login', (req, res) => {
    const role = req.body?.role === 'admin' ? 'admin' : req.body?.role === 'partner' ? 'partner' : null;
    const password = String(req.body?.password || '');

    if (!role || !password) {
      return res.status(400).json({ error: 'Seleziona il profilo e inserisci la password.' });
    }

    if (!verifyRolePassword(role, password)) {
      return res.status(401).json({ error: 'Password non corretta.' });
    }

    const token = crypto.randomBytes(32).toString('hex');
    const now = new Date();
    const expires = new Date(now.getTime() + SESSION_TTL_MS);
    insertSession.run(token, role, now.toISOString(), expires.toISOString());

    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
    );
    res.json({ authenticated: true, role });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (req.auth.token) {
      deleteSession.run(req.auth.token);
    }
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
    res.json({ ok: true });
  });

  // Partner endpoints (STRICTLY NO SPOILERS: only partner fields exposed)
  app.get('/api/partner/requests', requireAuth, (_req, res) => {
    const rows = db.prepare(`${PARTNER_SELECT} ORDER BY created_at DESC`).all();
    res.json({ requests: rows });
  });

  app.post('/api/partner/requests', requireAuth, (req, res) => {
    const title = String(req.body?.title || '').trim();
    if (!title) {
      return res.status(400).json({ error: 'Inserisci almeno il titolo del desiderio o regalo.' });
    }

    const category = String(req.body?.category || 'Regalo').trim() || 'Regalo';
    const description = String(req.body?.description || '').trim();
    const link = sanitizeLink(req.body?.link);
    const priceHint = String(req.body?.price_hint || '').trim();
    const priority = VALID_PRIORITIES.has(req.body?.priority) ? req.body.priority : 'media';
    const desiredDate = sanitizeOptionalDate(req.body?.desired_date);
    const nowISO = new Date().toISOString();

    const info = db
      .prepare(
        `INSERT INTO requests (title, category, description, link, price_hint, priority, desired_date, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(title, category, description, link, priceHint, priority, desiredDate, nowISO, nowISO);

    const created = db.prepare(`${PARTNER_SELECT} WHERE id = ?`).get(info.lastInsertRowid);
    res.status(201).json({ request: created });
  });

  app.patch('/api/partner/requests/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare(`${PARTNER_SELECT} WHERE id = ?`).get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Richiesta non trovata.' });
    }

    const title = req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
    if (!title) {
      return res.status(400).json({ error: 'Il titolo non può essere vuoto.' });
    }
    const category = req.body?.category !== undefined ? String(req.body.category).trim() || 'Regalo' : existing.category;
    const description = req.body?.description !== undefined ? String(req.body.description).trim() : existing.description;
    const link = req.body?.link !== undefined ? sanitizeLink(req.body.link) : existing.link;
    const priceHint = req.body?.price_hint !== undefined ? String(req.body.price_hint).trim() : existing.price_hint;
    const priority = req.body?.priority !== undefined && VALID_PRIORITIES.has(req.body.priority) ? req.body.priority : existing.priority;
    const desiredDate = req.body?.desired_date !== undefined ? sanitizeOptionalDate(req.body.desired_date) : existing.desired_date;
    const nowISO = new Date().toISOString();

    db.prepare(
      `UPDATE requests
       SET title = ?, category = ?, description = ?, link = ?, price_hint = ?, priority = ?, desired_date = ?, updated_at = ?
       WHERE id = ?`
    ).run(title, category, description, link, priceHint, priority, desiredDate, nowISO, id);

    const updated = db.prepare(`${PARTNER_SELECT} WHERE id = ?`).get(id);
    res.json({ request: updated });
  });

  app.delete('/api/partner/requests/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const info = db.prepare('DELETE FROM requests WHERE id = ?').run(id);
    if (info.changes === 0) {
      return res.status(404).json({ error: 'Richiesta non trovata.' });
    }
    res.json({ ok: true });
  });

  // Admin endpoints
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    res.json(buildAdminSnapshot());
  });

  app.post('/api/admin/requests', requireAdmin, (req, res) => {
    const title = String(req.body?.title || '').trim();
    if (!title) {
      return res.status(400).json({ error: 'Inserisci il titolo della richiesta.' });
    }

    const category = String(req.body?.category || 'Regalo').trim() || 'Regalo';
    const description = String(req.body?.description || '').trim();
    const link = sanitizeLink(req.body?.link);
    const priceHint = String(req.body?.price_hint || '').trim();
    const priority = VALID_PRIORITIES.has(req.body?.priority) ? req.body.priority : 'media';
    const desiredDate = sanitizeOptionalDate(req.body?.desired_date);
    const adminStatus = VALID_STATUSES.has(req.body?.admin_status) ? req.body.admin_status : 'da_valutare';
    const eventId = req.body?.event_id ? Number(req.body.event_id) : null;
    const customBuyBy = sanitizeOptionalDate(req.body?.custom_buy_by);
    const budgetActual = req.body?.budget_actual !== '' && req.body?.budget_actual !== null && req.body?.budget_actual !== undefined
      ? Number(req.body.budget_actual)
      : null;
    const adminNotes = String(req.body?.admin_notes || '').trim();
    const nowISO = new Date().toISOString();

    const info = db
      .prepare(
        `INSERT INTO requests (
          title, category, description, link, price_hint, priority, desired_date,
          admin_status, event_id, custom_buy_by, budget_actual, admin_notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        title,
        category,
        description,
        link,
        priceHint,
        priority,
        desiredDate,
        adminStatus,
        eventId,
        customBuyBy,
        Number.isFinite(budgetActual) ? budgetActual : null,
        adminNotes,
        nowISO,
        nowISO
      );

    const snapshot = buildAdminSnapshot();
    const created = snapshot.requests.find((r) => r.id === Number(info.lastInsertRowid));
    res.status(201).json({ request: created });
  });

  app.patch('/api/admin/requests/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM requests WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Richiesta non trovata.' });
    }

    const title = req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
    if (!title) {
      return res.status(400).json({ error: 'Il titolo non può essere vuoto.' });
    }

    const category = req.body?.category !== undefined ? String(req.body.category).trim() || 'Regalo' : existing.category;
    const description = req.body?.description !== undefined ? String(req.body.description).trim() : existing.description;
    const link = req.body?.link !== undefined ? sanitizeLink(req.body.link) : existing.link;
    const priceHint = req.body?.price_hint !== undefined ? String(req.body.price_hint).trim() : existing.price_hint;
    const priority = req.body?.priority !== undefined && VALID_PRIORITIES.has(req.body.priority) ? req.body.priority : existing.priority;
    const desiredDate = req.body?.desired_date !== undefined ? sanitizeOptionalDate(req.body.desired_date) : existing.desired_date;
    const adminStatus = req.body?.admin_status !== undefined && VALID_STATUSES.has(req.body.admin_status)
      ? req.body.admin_status
      : existing.admin_status;

    let eventId = existing.event_id;
    if (req.body?.event_id !== undefined) {
      eventId = req.body.event_id === null || req.body.event_id === '' ? null : Number(req.body.event_id);
      if (eventId !== null) {
        const ev = db.prepare('SELECT id FROM events WHERE id = ?').get(eventId);
        if (!ev) return res.status(400).json({ error: 'Evento selezionato non valido.' });
      }
    }

    const customBuyBy = req.body?.custom_buy_by !== undefined ? sanitizeOptionalDate(req.body.custom_buy_by) : existing.custom_buy_by;

    let budgetActual = existing.budget_actual;
    if (req.body?.budget_actual !== undefined) {
      if (req.body.budget_actual === null || req.body.budget_actual === '') {
        budgetActual = null;
      } else {
        const parsed = Number(req.body.budget_actual);
        budgetActual = Number.isFinite(parsed) && parsed >= 0 ? parsed : existing.budget_actual;
      }
    }

    const adminNotes = req.body?.admin_notes !== undefined ? String(req.body.admin_notes).trim() : existing.admin_notes;
    const nowISO = new Date().toISOString();
    const purchasedAt =
      (adminStatus === 'acquistato' || adminStatus === 'consegnato') && !existing.purchased_at
        ? nowISO
        : adminStatus !== 'acquistato' && adminStatus !== 'consegnato'
          ? null
          : existing.purchased_at;

    db.prepare(
      `UPDATE requests
       SET title = ?, category = ?, description = ?, link = ?, price_hint = ?, priority = ?, desired_date = ?,
           admin_status = ?, event_id = ?, custom_buy_by = ?, budget_actual = ?, admin_notes = ?, purchased_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      title,
      category,
      description,
      link,
      priceHint,
      priority,
      desiredDate,
      adminStatus,
      eventId,
      customBuyBy,
      budgetActual,
      adminNotes,
      purchasedAt,
      nowISO,
      id
    );

    const snapshot = buildAdminSnapshot();
    const updated = snapshot.requests.find((r) => r.id === id);
    res.json({ request: updated });
  });

  app.delete('/api/admin/requests/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const info = db.prepare('DELETE FROM requests WHERE id = ?').run(id);
    if (info.changes === 0) {
      return res.status(404).json({ error: 'Richiesta non trovata.' });
    }
    res.json({ ok: true });
  });

  // Events CRUD
  app.get('/api/admin/events', requireAdmin, (_req, res) => {
    const snapshot = buildAdminSnapshot();
    res.json({ events: snapshot.events });
  });

  app.post('/api/admin/events', requireAdmin, (req, res) => {
    const title = String(req.body?.title || '').trim();
    const type = VALID_EVENT_TYPES.has(req.body?.type) ? req.body.type : 'special';
    const baseDate = sanitizeOptionalDate(req.body?.base_date);
    const defaultRecurrence =
      type === 'mesiversario' ? 'monthly' : type === 'anniversary' || type === 'birthday' ? 'yearly' : 'none';
    const recurrence = VALID_RECURRENCES.has(req.body?.recurrence) ? req.body.recurrence : defaultRecurrence;
    const leadDays = Math.max(0, Math.min(180, Number(req.body?.lead_days ?? 14) || 0));
    const notes = String(req.body?.notes || '').trim();

    if (!title || !baseDate) {
      return res.status(400).json({ error: 'Inserisci nome evento e una data valida.' });
    }

    const nowISO = new Date().toISOString();
    const info = db
      .prepare(
        `INSERT INTO events (title, type, base_date, recurrence, lead_days, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(title, type, baseDate, recurrence, leadDays, notes, nowISO);

    const snapshot = buildAdminSnapshot();
    const created = snapshot.events.find((e) => e.id === Number(info.lastInsertRowid));
    res.status(201).json({ event: created });
  });

  app.patch('/api/admin/events/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Evento non trovato.' });
    }

    const title = req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
    const type = req.body?.type !== undefined && VALID_EVENT_TYPES.has(req.body.type) ? req.body.type : existing.type;
    const baseDate = req.body?.base_date !== undefined ? sanitizeOptionalDate(req.body.base_date) : existing.base_date;
    const recurrence = req.body?.recurrence !== undefined && VALID_RECURRENCES.has(req.body.recurrence)
      ? req.body.recurrence
      : existing.recurrence;
    const leadDays = req.body?.lead_days !== undefined
      ? Math.max(0, Math.min(180, Number(req.body.lead_days) || 0))
      : existing.lead_days;
    const notes = req.body?.notes !== undefined ? String(req.body.notes).trim() : existing.notes;

    if (!title || !baseDate) {
      return res.status(400).json({ error: 'Titolo e data sono obbligatori.' });
    }

    db.prepare(
      `UPDATE events SET title = ?, type = ?, base_date = ?, recurrence = ?, lead_days = ?, notes = ? WHERE id = ?`
    ).run(title, type, baseDate, recurrence, leadDays, notes, id);

    const snapshot = buildAdminSnapshot();
    const updated = snapshot.events.find((e) => e.id === id);
    res.json({ event: updated });
  });

  app.delete('/api/admin/events/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const info = db.prepare('DELETE FROM events WHERE id = ?').run(id);
    if (info.changes === 0) {
      return res.status(404).json({ error: 'Evento non trovato.' });
    }
    res.json({ ok: true });
  });

  // On-demand Report endpoint (generated ONLY when explicitly requested via click)
  app.get('/api/admin/report', requireAdmin, (req, res) => {
    const format = String(req.query.format || 'html').toLowerCase();
    const snapshot = buildAdminSnapshot();
    const stamp = snapshot.todayISO;

    if (format === 'md' || format === 'markdown') {
      const content = generateMarkdownReport({
        generatedAtISO: stamp,
        events: snapshot.events,
        requests: snapshot.requests,
        summary: snapshot.summary
      });
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="report-acquisti-${stamp}.md"`);
      return res.send(content);
    }

    if (format === 'csv') {
      const content = generateCsvReport({ requests: snapshot.requests });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="report-acquisti-${stamp}.csv"`);
      return res.send('\uFEFF' + content);
    }

    const html = generateHtmlReport({
      generatedAtISO: stamp,
      events: snapshot.events,
      requests: snapshot.requests,
      summary: snapshot.summary
    });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="report-acquisti-${stamp}.html"`);
    return res.send(html);
  });

  // Optional 1-click demo seeder (only works when explicitly triggered by Admin)
  app.post('/api/admin/seed-demo', requireAdmin, (_req, res) => {
    const existingCount = db.prepare('SELECT COUNT(*) AS c FROM requests').get().c;
    const existingEvCount = db.prepare('SELECT COUNT(*) AS c FROM events').get().c;
    if (existingCount > 0 || existingEvCount > 0) {
      return res.status(400).json({ error: 'Sono già presenti dati nel database.' });
    }

    const nowISO = new Date().toISOString();
    const ev1 = db
      .prepare('INSERT INTO events (title, type, base_date, recurrence, lead_days, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run('Mesiversario', 'mesiversario', '2025-06-14', 'monthly', 10, 'Ricorrenza mensile del 14.', nowISO).lastInsertRowid;
    const ev2 = db
      .prepare('INSERT INTO events (title, type, base_date, recurrence, lead_days, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run('Natale insieme', 'special', '2026-12-25', 'none', 14, 'Cena a casa e scambio regali sotto l\'albero.', nowISO).lastInsertRowid;
    const ev3 = db
      .prepare('INSERT INTO events (title, type, base_date, recurrence, lead_days, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run('Nostro Anniversario', 'anniversary', '2025-01-18', 'yearly', 21, 'Secondo anniversario importante!', nowISO).lastInsertRowid;

    const insertReq = db.prepare(
      `INSERT INTO requests (title, category, description, link, price_hint, priority, desired_date, admin_status, event_id, budget_actual, admin_notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    insertReq.run('Borsa tracolla pelle cuoio', 'Moda & Beauty', 'Quella compatta color cognac con tracolla regolabile.', 'https://example.com/borsa', '€ 120 - 160', 'alta', null, 'da_valutare', ev1, 145, 'Controllare negozio in centro o spedizione express.', nowISO, nowISO);
    insertReq.run('Set pennelli acquerello professionali', 'Tech & Hobby', 'Punta fine n. 2, 4, 8 in custodia arrotolabile.', '', '€ 50 - 65', 'media', null, 'pianificato', ev1, 58, 'Disponibile su negozio belle arti.', nowISO, nowISO);
    insertReq.run('Vinile edizione limitata', 'Tech & Hobby', 'Album acustico stampato su vinile trasparente.', 'https://example.com/vinile', '€ 40', 'alta', null, 'pianificato', ev2, 42, 'Ordinare entro questa settimana.', nowISO, nowISO);
    insertReq.run('Profumo fico e cedro 50ml', 'Moda & Beauty', 'Lo avevo provato in profumeria e mi era piaciuto tantissimo.', '', '€ 90 - 100', 'alta', null, 'acquistato', ev2, 95, 'Già preso e nascosto nell\'armadio.', nowISO, nowISO);
    insertReq.run('Weekend terme in Toscana', 'Esperienza', 'Due giorni di relax con spa e colazione.', '', '€ 250 - 300', 'sogno', null, 'da_valutare', ev3, 280, 'Verificare disponibilità camere per metà gennaio.', nowISO, nowISO);
    insertReq.run('Lampada lettura ricaricabile', 'Casa & Noi', 'Luce calda da comodino per leggere la sera.', '', '€ 35', 'bassa', null, 'da_valutare', null, null, '', nowISO, nowISO);

    res.json(buildAdminSnapshot());
  });

  // Update passwords from Admin settings
  app.post('/api/admin/settings/passwords', requireAdmin, (req, res) => {
    const currentAdminPassword = String(req.body?.currentAdminPassword || '');
    const targetRole = req.body?.targetRole === 'admin' ? 'admin' : req.body?.targetRole === 'partner' ? 'partner' : null;
    const newPassword = String(req.body?.newPassword || '').trim();

    if (!targetRole || !currentAdminPassword || newPassword.length < 4) {
      return res.status(400).json({ error: 'Inserisci la password attuale Admin e una nuova password (min. 4 caratteri).' });
    }

    if (!verifyRolePassword('admin', currentAdminPassword)) {
      return res.status(401).json({ error: 'Password attuale Admin non valida.' });
    }

    updateRolePassword(targetRole, newPassword);
    res.json({ ok: true });
  });

  return app;
}
