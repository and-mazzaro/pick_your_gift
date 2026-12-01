import { formatItalianDate } from './dates.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsv(val) {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

const STATUS_LABELS = {
  da_valutare: 'Da valutare',
  pianificato: 'Pianificato',
  acquistato: 'Acquistato',
  consegnato: 'Consegnato',
  archiviato: 'Archiviato'
};

const PRIORITY_LABELS = {
  sogno: 'Sogno',
  alta: 'Alta',
  media: 'Media',
  bassa: 'Bassa'
};

const EVENT_TYPE_LABELS = {
  anniversary: 'Anniversario',
  mesiversario: 'Mesiversario',
  birthday: 'Compleanno',
  special: 'Evento Speciale'
};

/**
 * Generates an on-demand complete HTML report styled for screen viewing and A4 PDF printing.
 */
export function generateHtmlReport({ generatedAtISO, events, requests, summary }) {
  const urgentItems = requests.filter(
    (r) =>
      r.purchase_urgency === 'prendere_ora' &&
      r.admin_status !== 'acquistato' &&
      r.admin_status !== 'consegnato' &&
      r.admin_status !== 'archiviato'
  );
  const upcomingItems = requests.filter(
    (r) =>
      r.purchase_urgency === 'in_arrivo' &&
      r.admin_status !== 'acquistato' &&
      r.admin_status !== 'consegnato' &&
      r.admin_status !== 'archiviato'
  );
  const unassignedItems = requests.filter(
    (r) =>
      !r.event_id &&
      !r.custom_buy_by &&
      r.admin_status !== 'acquistato' &&
      r.admin_status !== 'consegnato' &&
      r.admin_status !== 'archiviato'
  );
  const completedItems = requests.filter(
    (r) => r.admin_status === 'acquistato' || r.admin_status === 'consegnato'
  );

  const renderRequestRow = (r) => {
    const budgetText =
      r.budget_actual !== null && r.budget_actual !== undefined
        ? `€ ${Number(r.budget_actual).toFixed(0)}`
        : r.price_hint
          ? escapeHtml(r.price_hint)
          : '—';
    const linkHtml = r.link
      ? `<a href="${escapeHtml(r.link)}" target="_blank" rel="noreferrer">Apri link</a>`
      : '—';
    const eventText = r.linked_event
      ? `${escapeHtml(r.linked_event.display_title)} (${formatItalianDate(r.linked_event.next_occurrence)})`
      : 'Non abbinato';

    return `
      <tr>
        <td class="check-col"><span class="box"></span></td>
        <td>
          <strong>${escapeHtml(r.title)}</strong>
          <div class="sub">${escapeHtml(r.category)} · Priorità: ${escapeHtml(PRIORITY_LABELS[r.priority] || r.priority)}</div>
          ${r.description ? `<div class="note">Lei: ${escapeHtml(r.description)}</div>` : ''}
          ${r.admin_notes ? `<div class="secret">Note Admin: ${escapeHtml(r.admin_notes)}</div>` : ''}
        </td>
        <td>${eventText}</td>
        <td class="num">${r.buy_by_date ? `<strong>${formatItalianDate(r.buy_by_date)}</strong>` : '—'}</td>
        <td class="num">${budgetText}</td>
        <td>${escapeHtml(STATUS_LABELS[r.admin_status] || r.admin_status)}</td>
        <td>${linkHtml}</td>
      </tr>
    `;
  };

  const eventCardsHtml =
    events.length === 0
      ? '<p class="empty">Nessuna ricorrenza o data speciale registrata.</p>'
      : events
          .map((ev) => {
            const linked = requests.filter((r) => r.event_id === ev.id);
            const linkedHtml =
              linked.length === 0
                ? '<span class="muted">Nessun regalo ancora collegato</span>'
                : `<ul>${linked
                    .map(
                      (item) =>
                        `<li><strong>${escapeHtml(item.title)}</strong> — ${escapeHtml(STATUS_LABELS[item.admin_status] || item.admin_status)}${item.budget_actual ? ` (€ ${Number(item.budget_actual).toFixed(0)})` : ''}</li>`
                    )
                    .join('')}</ul>`;
            return `
              <div class="event-card ${ev.urgency === 'prendere_ora' ? 'urgent' : ''}">
                <div class="ev-top">
                  <div>
                    <span class="ev-type">${escapeHtml(EVENT_TYPE_LABELS[ev.type] || ev.type)}</span>
                    <h3>${escapeHtml(ev.display_title)}</h3>
                  </div>
                  <div class="ev-dates">
                    <div>Evento: <strong>${formatItalianDate(ev.next_occurrence)}</strong></div>
                    <div>Compra entro: <strong>${formatItalianDate(ev.buy_by_date)}</strong> (anticipo ${ev.lead_days} gg)</div>
                  </div>
                </div>
                ${ev.notes ? `<p class="secret">${escapeHtml(ev.notes)}</p>` : ''}
                <div class="ev-items">${linkedHtml}</div>
              </div>
            `;
          })
          .join('');

  return `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<title>Report Completo Acquisti · ${escapeHtml(generatedAtISO)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; color: #102027; background: #f4f6f7; margin: 0; padding: 32px; line-height: 1.45; }
  .sheet { max-width: 1020px; margin: 0 auto; background: #ffffff; border: 1px solid #d8e1e5; border-radius: 12px; padding: 36px 40px; }
  header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #142d38; padding-bottom: 20px; margin-bottom: 24px; gap: 16px; }
  .brand { font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #2a7b6f; font-weight: 700; margin-bottom: 4px; }
  h1 { margin: 0; font-size: 26px; color: #142d38; }
  .meta { text-align: right; font-size: 13px; color: #465b65; font-variant-numeric: tabular-nums; }
  .print-btn { margin-top: 8px; padding: 8px 14px; background: #142d38; color: #fff; border: 0; border-radius: 6px; font-weight: 600; cursor: pointer; font-size: 13px; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 28px; }
  .kpi { background: #f4f6f7; border: 1px solid #d8e1e5; border-radius: 8px; padding: 14px 16px; }
  .kpi.alert { background: #fff5f2; border-color: #ebb6a7; }
  .kpi span { display: block; font-size: 12px; color: #465b65; }
  .kpi strong { display: block; font-size: 22px; margin-top: 4px; font-variant-numeric: tabular-nums; }
  .kpi.alert strong { color: #d95d39; }
  h2 { font-size: 18px; color: #142d38; margin: 28px 0 12px; border-bottom: 1px solid #e6ecef; padding-bottom: 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; margin-bottom: 16px; }
  th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #546973; padding: 10px; border-bottom: 2px solid #d8e1e5; background: #f8fafb; }
  td { padding: 11px 10px; border-bottom: 1px solid #eef2f4; vertical-align: top; }
  td.num { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .check-col { width: 32px; text-align: center; }
  .box { display: inline-block; width: 15px; height: 15px; border: 1.5px solid #142d38; border-radius: 3px; margin-top: 2px; }
  .sub { font-size: 12px; color: #546973; margin-top: 2px; }
  .note { font-size: 12.5px; color: #334155; margin-top: 4px; }
  .secret { font-size: 12.5px; color: #b54120; margin-top: 4px; background: #fff5f2; padding: 3px 8px; border-radius: 4px; display: inline-block; }
  .event-card { border: 1px solid #d8e1e5; border-radius: 8px; padding: 14px 16px; margin-bottom: 12px; background: #fafbfc; }
  .event-card.urgent { border-color: #d95d39; background: #fff8f6; }
  .ev-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
  .ev-type { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #2a7b6f; }
  .ev-top h3 { margin: 2px 0 0; font-size: 16px; }
  .ev-dates { text-align: right; font-size: 13px; font-variant-numeric: tabular-nums; }
  .ev-items { margin-top: 10px; font-size: 13px; }
  .ev-items ul { margin: 4px 0 0 18px; padding: 0; }
  .muted, .empty { color: #64748b; font-size: 13px; }
  @media print {
    body { background: #fff; padding: 0; }
    .sheet { border: 0; border-radius: 0; padding: 0; max-width: 100%; }
    .print-btn { display: none; }
  }
</style>
</head>
<body>
<div class="sheet">
  <header>
    <div>
      <div class="brand">RottaNoi · Report Riservato Admin</div>
      <h1>Piano Completo Acquisti &amp; Ricorrenze</h1>
    </div>
    <div class="meta">
      <div>Generato il: <strong>${formatItalianDate(generatedAtISO)}</strong></div>
      <div>Documento privato — zero spoiler</div>
      <button class="print-btn" onclick="window.print()">Stampa / Salva PDF</button>
    </div>
  </header>

  <section class="kpis">
    <div class="kpi alert"><span>Da prendere ora</span><strong>${urgentItems.length}</strong></div>
    <div class="kpi"><span>In arrivo (21 gg)</span><strong>${upcomingItems.length}</strong></div>
    <div class="kpi"><span>Richieste attive</span><strong>${summary.activeCount}</strong></div>
    <div class="kpi"><span>Budget allocato</span><strong>€ ${Number(summary.budgetAllocated || 0).toFixed(0)}</strong></div>
  </section>

  <h2>1. Cosa prendere ora (Priorità massima)</h2>
  ${
    urgentItems.length === 0
      ? '<p class="empty">Nessun acquisto urgente nella finestra attuale.</p>'
      : `<table>
          <thead><tr><th></th><th>Articolo &amp; Dettagli</th><th>Occasione</th><th>Compra entro</th><th>Budget</th><th>Stato</th><th>Link</th></tr></thead>
          <tbody>${urgentItems.map(renderRequestRow).join('')}</tbody>
        </table>`
  }

  <h2>2. Prossimi acquisti in finestra (entro 21 giorni)</h2>
  ${
    upcomingItems.length === 0
      ? '<p class="empty">Nessun altro acquisto in arrivo nei prossimi 21 giorni.</p>'
      : `<table>
          <thead><tr><th></th><th>Articolo &amp; Dettagli</th><th>Occasione</th><th>Compra entro</th><th>Budget</th><th>Stato</th><th>Link</th></tr></thead>
          <tbody>${upcomingItems.map(renderRequestRow).join('')}</tbody>
        </table>`
  }

  <h2>3. Calendario Anniversari, Mesiversari ed Eventi Speciali</h2>
  ${eventCardsHtml}

  <h2>4. Altri desideri in lista (da assegnare o futuri)</h2>
  ${
    unassignedItems.length === 0
      ? '<p class="empty">Tutte le richieste attive hanno già un evento o una scadenza assegnata.</p>'
      : `<table>
          <thead><tr><th></th><th>Articolo &amp; Dettagli</th><th>Occasione</th><th>Compra entro</th><th>Budget</th><th>Stato</th><th>Link</th></tr></thead>
          <tbody>${unassignedItems.map(renderRequestRow).join('')}</tbody>
        </table>`
  }

  ${
    completedItems.length > 0
      ? `<h2>5. Già acquistati / consegnati</h2>
         <table>
           <thead><tr><th></th><th>Articolo &amp; Dettagli</th><th>Occasione</th><th>Compra entro</th><th>Budget</th><th>Stato</th><th>Link</th></tr></thead>
           <tbody>${completedItems.map(renderRequestRow).join('')}</tbody>
         </table>`
      : ''
  }
</div>
</body>
</html>`;
}

export function generateMarkdownReport({ generatedAtISO, events, requests, summary }) {
  const lines = [
    `# Report Completo Acquisti & Ricorrenze (Admin)`,
    ``,
    `- **Data generazione:** ${formatItalianDate(generatedAtISO)}`,
    `- **Da prendere ora:** ${summary.buyNowCount}`,
    `- **Richieste attive:** ${summary.activeCount}`,
    `- **Budget allocato:** € ${Number(summary.budgetAllocated || 0).toFixed(0)}`,
    ``,
    `## Cosa prendere ora / Finestre aperte`,
    ``
  ];

  const active = requests.filter(
    (r) => r.admin_status !== 'acquistato' && r.admin_status !== 'consegnato' && r.admin_status !== 'archiviato'
  );

  if (active.length === 0) {
    lines.push('_Nessuna richiesta attiva al momento._');
  } else {
    for (const r of active) {
      const occ = r.linked_event ? r.linked_event.display_title : 'Nessuna occasione';
      const by = r.buy_by_date ? formatItalianDate(r.buy_by_date) : 'Da definire';
      const budget = r.budget_actual ? `€ ${Number(r.budget_actual).toFixed(0)}` : r.price_hint || '—';
      lines.push(
        `- [ ] **${r.title}** (${r.category}, priorità ${PRIORITY_LABELS[r.priority] || r.priority}) — *${occ}* — **Compra entro:** ${by} — **Budget:** ${budget} — Stato: ${STATUS_LABELS[r.admin_status] || r.admin_status}`
      );
      if (r.link) lines.push(`  - Link: ${r.link}`);
      if (r.admin_notes) lines.push(`  - Note Admin: ${r.admin_notes}`);
    }
  }

  lines.push(``, `## Calendario Eventi Speciali`, ``);
  if (events.length === 0) {
    lines.push('_Nessun evento configurato._');
  } else {
    for (const ev of events) {
      lines.push(
        `- **${ev.display_title}** (${EVENT_TYPE_LABELS[ev.type] || ev.type}) — Data: ${formatItalianDate(ev.next_occurrence)} — Compra entro: ${formatItalianDate(ev.buy_by_date)} (anticipo ${ev.lead_days} gg)`
      );
    }
  }

  return lines.join('\n');
}

export function generateCsvReport({ requests }) {
  const headers = [
    'ID',
    'Titolo',
    'Categoria',
    'Priorita',
    'Stato_Admin',
    'Urgenza',
    'Occasione',
    'Data_Evento',
    'Compra_Entro',
    'Budget_EUR',
    'Indicazione_Prezzo',
    'Link',
    'Note_Partner',
    'Note_Admin'
  ];
  const rows = [headers.join(',')];
  for (const r of requests) {
    rows.push(
      [
        r.id,
        r.title,
        r.category,
        r.priority,
        STATUS_LABELS[r.admin_status] || r.admin_status,
        r.purchase_urgency,
        r.linked_event ? r.linked_event.display_title : '',
        r.linked_event ? r.linked_event.next_occurrence : '',
        r.buy_by_date || '',
        r.budget_actual ?? '',
        r.price_hint || '',
        r.link || '',
        r.description || '',
        r.admin_notes || ''
      ]
        .map(escapeCsv)
        .join(',')
    );
  }
  return rows.join('\r\n');
}
