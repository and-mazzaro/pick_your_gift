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

function isHttpsRequest(req) {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

export function createApp({ store, getNow = () => new Date() }) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.use(async (req, _res, next) => {
    const cookies = parseCookies(req.headers.cookie || '');
    const token = cookies[SESSION_COOKIE];
    req.auth = { authenticated: false, role: null, token: null };
    if (token) {
      const row = await store.findSession(token);
      if (row) {
        if (new Date(row.expires_at).getTime() > Date.now()) {
          req.auth = { authenticated: true, role: row.role, token: row.token };
        } else {
          await store.deleteSession(token);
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

  async function buildAdminSnapshot() {
    const todayISO = getTodayISO(getNow());
    const rawEvents = await store.listEvents();
    const computedEvents = rawEvents
      .map((ev) => computeEventOccurrence(ev, todayISO))
      .sort((a, b) => a.next_occurrence.localeCompare(b.next_occurrence));

    const eventsMap = new Map(computedEvents.map((ev) => [ev.id, ev]));
    const rawRequests = await store.listAllRequests();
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

  app.post('/api/auth/login', async (req, res) => {
    const role = req.body?.role === 'admin' ? 'admin' : req.body?.role === 'partner' ? 'partner' : null;
    const password = String(req.body?.password || '');

    if (!role || !password) {
      return res.status(400).json({ error: 'Seleziona il profilo e inserisci la password.' });
    }

    if (!(await store.verifyRolePassword(role, password))) {
      return res.status(401).json({ error: 'Password non corretta.' });
    }

    const token = crypto.randomBytes(32).toString('hex');
    const now = new Date();
    const expires = new Date(now.getTime() + SESSION_TTL_MS);
    await store.createSession(token, role, now.toISOString(), expires.toISOString());

    const secureFlag = isHttpsRequest(req) ? '; Secure' : '';
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${secureFlag}`
    );
    res.json({ authenticated: true, role });
  });

  app.post('/api/auth/logout', async (req, res) => {
    if (req.auth.token) {
      await store.deleteSession(req.auth.token);
    }
    const secureFlag = isHttpsRequest(req) ? '; Secure' : '';
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag}`);
    res.json({ ok: true });
  });

  // Partner endpoints (STRICTLY NO SPOILERS: only partner fields exposed)
  app.get('/api/partner/requests', requireAuth, async (_req, res) => {
    const rows = await store.listPartnerRequests();
    res.json({ requests: rows });
  });

  app.post('/api/partner/requests', requireAuth, async (req, res) => {
    const title = String(req.body?.title || '').trim();
    if (!title) {
      return res.status(400).json({ error: 'Inserisci almeno il titolo del desiderio o regalo.' });
    }

    const nowISO = new Date().toISOString();
    const created = await store.createPartnerRequest({
      title,
      category: String(req.body?.category || 'Regalo').trim() || 'Regalo',
      description: String(req.body?.description || '').trim(),
      link: sanitizeLink(req.body?.link),
      price_hint: String(req.body?.price_hint || '').trim(),
      priority: VALID_PRIORITIES.has(req.body?.priority) ? req.body.priority : 'media',
      desired_date: sanitizeOptionalDate(req.body?.desired_date),
      created_at: nowISO,
      updated_at: nowISO
    });

    res.status(201).json({ request: created });
  });

  app.patch('/api/partner/requests/:id', requireAuth, async (req, res) => {
    const id = Number(req.params.id);
    const existing = await store.getPartnerRequestById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Richiesta non trovata.' });
    }

    const title = req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
    if (!title) {
      return res.status(400).json({ error: 'Il titolo non può essere vuoto.' });
    }

    const updated = await store.updatePartnerRequest(id, {
      title,
      category: req.body?.category !== undefined ? String(req.body.category).trim() || 'Regalo' : existing.category,
      description: req.body?.description !== undefined ? String(req.body.description).trim() : existing.description,
      link: req.body?.link !== undefined ? sanitizeLink(req.body.link) : existing.link,
      price_hint: req.body?.price_hint !== undefined ? String(req.body.price_hint).trim() : existing.price_hint,
      priority: req.body?.priority !== undefined && VALID_PRIORITIES.has(req.body.priority) ? req.body.priority : existing.priority,
      desired_date: req.body?.desired_date !== undefined ? sanitizeOptionalDate(req.body.desired_date) : existing.desired_date,
      updated_at: new Date().toISOString()
    });

    res.json({ request: updated });
  });

  app.delete('/api/partner/requests/:id', requireAuth, async (req, res) => {
    const id = Number(req.params.id);
    const ok = await store.deleteRequest(id);
    if (!ok) {
      return res.status(404).json({ error: 'Richiesta non trovata.' });
    }
    res.json({ ok: true });
  });

  // Admin endpoints
  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    res.json(await buildAdminSnapshot());
  });

  app.post('/api/admin/requests', requireAdmin, async (req, res) => {
    const title = String(req.body?.title || '').trim();
    if (!title) {
      return res.status(400).json({ error: 'Inserisci il titolo della richiesta.' });
    }

    const adminStatus = VALID_STATUSES.has(req.body?.admin_status) ? req.body.admin_status : 'da_valutare';
    const eventId = req.body?.event_id ? Number(req.body.event_id) : null;
    if (eventId !== null && !(await store.getEventById(eventId))) {
      return res.status(400).json({ error: 'Evento selezionato non valido.' });
    }

    const budgetActual =
      req.body?.budget_actual !== '' && req.body?.budget_actual !== null && req.body?.budget_actual !== undefined
        ? Number(req.body.budget_actual)
        : null;
    const nowISO = new Date().toISOString();
    const purchasedAt = adminStatus === 'acquistato' || adminStatus === 'consegnato' ? nowISO : null;

    const newId = await store.createAdminRequest({
      title,
      category: String(req.body?.category || 'Regalo').trim() || 'Regalo',
      description: String(req.body?.description || '').trim(),
      link: sanitizeLink(req.body?.link),
      price_hint: String(req.body?.price_hint || '').trim(),
      priority: VALID_PRIORITIES.has(req.body?.priority) ? req.body.priority : 'media',
      desired_date: sanitizeOptionalDate(req.body?.desired_date),
      admin_status: adminStatus,
      event_id: eventId,
      custom_buy_by: sanitizeOptionalDate(req.body?.custom_buy_by),
      budget_actual: Number.isFinite(budgetActual) ? budgetActual : null,
      admin_notes: String(req.body?.admin_notes || '').trim(),
      purchased_at: purchasedAt,
      created_at: nowISO,
      updated_at: nowISO
    });

    const snapshot = await buildAdminSnapshot();
    const created = snapshot.requests.find((r) => r.id === newId);
    res.status(201).json({ request: created });
  });

  app.patch('/api/admin/requests/:id', requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const existing = await store.getAdminRequestById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Richiesta non trovata.' });
    }

    const title = req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
    if (!title) {
      return res.status(400).json({ error: 'Il titolo non può essere vuoto.' });
    }

    const adminStatus =
      req.body?.admin_status !== undefined && VALID_STATUSES.has(req.body.admin_status)
        ? req.body.admin_status
        : existing.admin_status;

    let eventId = existing.event_id;
    if (req.body?.event_id !== undefined) {
      eventId = req.body.event_id === null || req.body.event_id === '' ? null : Number(req.body.event_id);
      if (eventId !== null && !(await store.getEventById(eventId))) {
        return res.status(400).json({ error: 'Evento selezionato non valido.' });
      }
    }

    let budgetActual = existing.budget_actual;
    if (req.body?.budget_actual !== undefined) {
      if (req.body.budget_actual === null || req.body.budget_actual === '') {
        budgetActual = null;
      } else {
        const parsed = Number(req.body.budget_actual);
        budgetActual = Number.isFinite(parsed) && parsed >= 0 ? parsed : existing.budget_actual;
      }
    }

    const nowISO = new Date().toISOString();
    const purchasedAt =
      (adminStatus === 'acquistato' || adminStatus === 'consegnato') && !existing.purchased_at
        ? nowISO
        : adminStatus !== 'acquistato' && adminStatus !== 'consegnato'
          ? null
          : existing.purchased_at;

    await store.updateAdminRequest(id, {
      title,
      category: req.body?.category !== undefined ? String(req.body.category).trim() || 'Regalo' : existing.category,
      description: req.body?.description !== undefined ? String(req.body.description).trim() : existing.description,
      link: req.body?.link !== undefined ? sanitizeLink(req.body.link) : existing.link,
      price_hint: req.body?.price_hint !== undefined ? String(req.body.price_hint).trim() : existing.price_hint,
      priority: req.body?.priority !== undefined && VALID_PRIORITIES.has(req.body.priority) ? req.body.priority : existing.priority,
      desired_date: req.body?.desired_date !== undefined ? sanitizeOptionalDate(req.body.desired_date) : existing.desired_date,
      admin_status: adminStatus,
      event_id: eventId,
      custom_buy_by: req.body?.custom_buy_by !== undefined ? sanitizeOptionalDate(req.body.custom_buy_by) : existing.custom_buy_by,
      budget_actual: budgetActual,
      admin_notes: req.body?.admin_notes !== undefined ? String(req.body.admin_notes).trim() : existing.admin_notes,
      purchased_at: purchasedAt,
      updated_at: nowISO
    });

    const snapshot = await buildAdminSnapshot();
    const updated = snapshot.requests.find((r) => r.id === id);
    res.json({ request: updated });
  });

  app.delete('/api/admin/requests/:id', requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const ok = await store.deleteRequest(id);
    if (!ok) {
      return res.status(404).json({ error: 'Richiesta non trovata.' });
    }
    res.json({ ok: true });
  });

  // Events CRUD
  app.get('/api/admin/events', requireAdmin, async (_req, res) => {
    const snapshot = await buildAdminSnapshot();
    res.json({ events: snapshot.events });
  });

  app.post('/api/admin/events', requireAdmin, async (req, res) => {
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

    const newId = await store.createEvent({
      title,
      type,
      base_date: baseDate,
      recurrence,
      lead_days: leadDays,
      notes,
      created_at: new Date().toISOString()
    });

    const snapshot = await buildAdminSnapshot();
    const created = snapshot.events.find((e) => e.id === newId);
    res.status(201).json({ event: created });
  });

  app.patch('/api/admin/events/:id', requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const existing = await store.getEventById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Evento non trovato.' });
    }

    const title = req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
    const type = req.body?.type !== undefined && VALID_EVENT_TYPES.has(req.body.type) ? req.body.type : existing.type;
    const baseDate = req.body?.base_date !== undefined ? sanitizeOptionalDate(req.body.base_date) : existing.base_date;
    const recurrence =
      req.body?.recurrence !== undefined && VALID_RECURRENCES.has(req.body.recurrence)
        ? req.body.recurrence
        : existing.recurrence;
    const leadDays =
      req.body?.lead_days !== undefined ? Math.max(0, Math.min(180, Number(req.body.lead_days) || 0)) : existing.lead_days;
    const notes = req.body?.notes !== undefined ? String(req.body.notes).trim() : existing.notes;

    if (!title || !baseDate) {
      return res.status(400).json({ error: 'Titolo e data sono obbligatori.' });
    }

    await store.updateEvent(id, {
      title,
      type,
      base_date: baseDate,
      recurrence,
      lead_days: leadDays,
      notes
    });

    const snapshot = await buildAdminSnapshot();
    const updated = snapshot.events.find((e) => e.id === id);
    res.json({ event: updated });
  });

  app.delete('/api/admin/events/:id', requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const ok = await store.deleteEvent(id);
    if (!ok) {
      return res.status(404).json({ error: 'Evento non trovato.' });
    }
    res.json({ ok: true });
  });

  // On-demand Report endpoint (generated ONLY when explicitly requested via click)
  app.get('/api/admin/report', requireAdmin, async (req, res) => {
    const format = String(req.query.format || 'html').toLowerCase();
    const snapshot = await buildAdminSnapshot();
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
  app.post('/api/admin/seed-demo', requireAdmin, async (_req, res) => {
    const { requestsCount, eventsCount } = await store.countData();
    if (requestsCount > 0 || eventsCount > 0) {
      return res.status(400).json({ error: 'Sono già presenti dati nel database.' });
    }

    const nowISO = new Date().toISOString();
    const ev1 = await store.createEvent({
      title: 'Mesiversario',
      type: 'mesiversario',
      base_date: '2025-06-14',
      recurrence: 'monthly',
      lead_days: 10,
      notes: 'Ricorrenza mensile del 14.',
      created_at: nowISO
    });
    const ev2 = await store.createEvent({
      title: 'Natale insieme',
      type: 'special',
      base_date: '2026-12-25',
      recurrence: 'none',
      lead_days: 14,
      notes: "Cena a casa e scambio regali sotto l'albero.",
      created_at: nowISO
    });
    const ev3 = await store.createEvent({
      title: 'Nostro Anniversario',
      type: 'anniversary',
      base_date: '2025-01-18',
      recurrence: 'yearly',
      lead_days: 21,
      notes: 'Secondo anniversario importante!',
      created_at: nowISO
    });

    const demoRequests = [
      {
        title: 'Borsa tracolla pelle cuoio',
        category: 'Moda & Beauty',
        description: 'Quella compatta color cognac con tracolla regolabile.',
        link: 'https://example.com/borsa',
        price_hint: '€ 120 - 160',
        priority: 'alta',
        desired_date: null,
        admin_status: 'da_valutare',
        event_id: ev1,
        custom_buy_by: null,
        budget_actual: 145,
        admin_notes: 'Controllare negozio in centro o spedizione express.',
        purchased_at: null
      },
      {
        title: 'Set pennelli acquerello professionali',
        category: 'Tech & Hobby',
        description: 'Punta fine n. 2, 4, 8 in custodia arrotolabile.',
        link: '',
        price_hint: '€ 50 - 65',
        priority: 'media',
        desired_date: null,
        admin_status: 'pianificato',
        event_id: ev1,
        custom_buy_by: null,
        budget_actual: 58,
        admin_notes: 'Disponibile su negozio belle arti.',
        purchased_at: null
      },
      {
        title: 'Vinile edizione limitata',
        category: 'Tech & Hobby',
        description: 'Album acustico stampato su vinile trasparente.',
        link: 'https://example.com/vinile',
        price_hint: '€ 40',
        priority: 'alta',
        desired_date: null,
        admin_status: 'pianificato',
        event_id: ev2,
        custom_buy_by: null,
        budget_actual: 42,
        admin_notes: 'Ordinare entro questa settimana.',
        purchased_at: null
      },
      {
        title: 'Profumo fico e cedro 50ml',
        category: 'Moda & Beauty',
        description: 'Lo avevo provato in profumeria e mi era piaciuto tantissimo.',
        link: '',
        price_hint: '€ 90 - 100',
        priority: 'alta',
        desired_date: null,
        admin_status: 'acquistato',
        event_id: ev2,
        custom_buy_by: null,
        budget_actual: 95,
        admin_notes: "Già preso e nascosto nell'armadio.",
        purchased_at: nowISO
      },
      {
        title: 'Weekend terme in Toscana',
        category: 'Esperienza',
        description: 'Due giorni di relax con spa e colazione.',
        link: '',
        price_hint: '€ 250 - 300',
        priority: 'sogno',
        desired_date: null,
        admin_status: 'da_valutare',
        event_id: ev3,
        custom_buy_by: null,
        budget_actual: 280,
        admin_notes: 'Verificare disponibilità camere per metà gennaio.',
        purchased_at: null
      },
      {
        title: 'Lampada lettura ricaricabile',
        category: 'Casa & Noi',
        description: 'Luce calda da comodino per leggere la sera.',
        link: '',
        price_hint: '€ 35',
        priority: 'bassa',
        desired_date: null,
        admin_status: 'da_valutare',
        event_id: null,
        custom_buy_by: null,
        budget_actual: null,
        admin_notes: '',
        purchased_at: null
      }
    ];

    for (const item of demoRequests) {
      await store.createAdminRequest({ ...item, created_at: nowISO, updated_at: nowISO });
    }

    res.json(await buildAdminSnapshot());
  });

  // Update passwords from Admin settings
  app.post('/api/admin/settings/passwords', requireAdmin, async (req, res) => {
    const currentAdminPassword = String(req.body?.currentAdminPassword || '');
    const targetRole = req.body?.targetRole === 'admin' ? 'admin' : req.body?.targetRole === 'partner' ? 'partner' : null;
    const newPassword = String(req.body?.newPassword || '').trim();

    if (!targetRole || !currentAdminPassword || newPassword.length < 4) {
      return res.status(400).json({ error: 'Inserisci la password attuale Admin e una nuova password (min. 4 caratteri).' });
    }

    if (!(await store.verifyRolePassword('admin', currentAdminPassword))) {
      return res.status(401).json({ error: 'Password attuale Admin non valida.' });
    }

    await store.updateRolePassword(targetRole, newPassword);
    res.json({ ok: true });
  });

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Errore interno del server.' });
  });

  return app;
}
