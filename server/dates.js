const MS_PER_DAY = 86_400_000;

/**
 * Returns today's YYYY-MM-DD date in local Europe/Rome calendar time.
 */
export function getTodayISO(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(now);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

/**
 * Parses YYYY-MM-DD into UTC midnight milliseconds to avoid DST/timezone drift.
 */
export function parseISODateUTC(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

export function formatUTCDateISO(dt) {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(iso, deltaDays) {
  const dt = parseISODateUTC(iso);
  if (!dt) return null;
  return formatUTCDateISO(new Date(dt.getTime() + deltaDays * MS_PER_DAY));
}

export function diffDaysISO(fromISO, toISO) {
  const a = parseISODateUTC(fromISO);
  const b = parseISODateUTC(toISO);
  if (!a || !b) return null;
  return Math.round((b.getTime() - a.getTime()) / MS_PER_DAY);
}

function daysInMonthUTC(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

function makeClampedDateUTC(year, monthIndex, day) {
  const maxDay = daysInMonthUTC(year, monthIndex);
  return new Date(Date.UTC(year, monthIndex, Math.min(day, maxDay)));
}

/**
 * Computes the next occurrence, occurrence counter (e.g. Mesiversario #18),
 * buy-by date (occurrence - lead_days), countdowns, and urgency status.
 */
export function computeEventOccurrence(event, referenceDateISO = getTodayISO()) {
  const base = parseISODateUTC(event.base_date);
  const ref = parseISODateUTC(referenceDateISO);
  if (!base || !ref) {
    return {
      ...event,
      next_occurrence: event.base_date,
      occurrence_number: 1,
      display_title: event.title,
      buy_by_date: event.base_date,
      days_until_event: null,
      days_until_buy_by: null,
      window_progress: 0,
      urgency: 'lontano'
    };
  }

  const baseY = base.getUTCFullYear();
  const baseM = base.getUTCMonth();
  const baseD = base.getUTCDate();
  const refY = ref.getUTCFullYear();
  const refM = ref.getUTCMonth();

  let nextDt = base;
  let occurrenceNumber = 1;

  if (event.recurrence === 'yearly') {
    let candidate = makeClampedDateUTC(refY, baseM, baseD);
    if (candidate.getTime() < ref.getTime()) {
      candidate = makeClampedDateUTC(refY + 1, baseM, baseD);
    }
    if (candidate.getTime() < base.getTime()) {
      candidate = base;
    }
    nextDt = candidate;
    occurrenceNumber = Math.max(0, nextDt.getUTCFullYear() - baseY);
  } else if (event.recurrence === 'monthly') {
    let monthsDiff = (refY - baseY) * 12 + (refM - baseM);
    if (monthsDiff < 0) monthsDiff = 0;
    let candidate = makeClampedDateUTC(baseY, baseM + monthsDiff, baseD);
    if (candidate.getTime() < ref.getTime()) {
      monthsDiff += 1;
      candidate = makeClampedDateUTC(baseY, baseM + monthsDiff, baseD);
    }
    nextDt = candidate;
    occurrenceNumber = monthsDiff;
  }

  const nextISO = formatUTCDateISO(nextDt);
  const leadDays = Math.max(0, Number(event.lead_days) || 0);
  const buyByISO = addDaysISO(nextISO, -leadDays);
  const daysUntilEvent = diffDaysISO(referenceDateISO, nextISO);
  const daysUntilBuyBy = diffDaysISO(referenceDateISO, buyByISO);

  let displayTitle = event.title;
  if (event.recurrence === 'monthly' && occurrenceNumber > 0) {
    displayTitle = `${event.title} #${occurrenceNumber}`;
  } else if (event.recurrence === 'yearly' && occurrenceNumber > 0 && event.type === 'anniversary') {
    displayTitle = `${event.title} (${occurrenceNumber}° anno)`;
  }

  let urgency = 'lontano';
  if (daysUntilEvent < 0) {
    urgency = 'passato';
  } else if (daysUntilBuyBy <= 5) {
    urgency = 'prendere_ora';
  } else if (daysUntilBuyBy <= 21) {
    urgency = 'in_arrivo';
  }

  // Progress along a 45-day approach horizon toward the event date
  const horizon = Math.max(leadDays + 20, 45);
  let windowProgress = 10;
  if (daysUntilEvent <= 0) {
    windowProgress = 100;
  } else if (daysUntilEvent < horizon) {
    windowProgress = Math.round(((horizon - daysUntilEvent) / horizon) * 100);
  }

  return {
    ...event,
    next_occurrence: nextISO,
    occurrence_number: occurrenceNumber,
    display_title: displayTitle,
    buy_by_date: buyByISO,
    days_until_event: daysUntilEvent,
    days_until_buy_by: daysUntilBuyBy,
    window_progress: Math.min(100, Math.max(8, windowProgress)),
    urgency
  };
}

/**
 * Enriches a wishlist request with calculated purchase deadline and urgency
 * for the Admin dashboard.
 */
export function enrichRequestForAdmin(reqRow, computedEventsById, referenceDateISO = getTodayISO()) {
  const linkedEvent = reqRow.event_id ? computedEventsById.get(reqRow.event_id) || null : null;
  let buyByDate = null;
  let deadlineSource = 'none';

  if (reqRow.custom_buy_by) {
    buyByDate = reqRow.custom_buy_by;
    deadlineSource = 'custom';
  } else if (linkedEvent) {
    buyByDate = linkedEvent.buy_by_date;
    deadlineSource = 'event';
  } else if (reqRow.desired_date) {
    buyByDate = addDaysISO(reqRow.desired_date, -7);
    deadlineSource = 'desired';
  }

  const daysUntilBuyBy = buyByDate ? diffDaysISO(referenceDateISO, buyByDate) : null;
  const isDone = reqRow.admin_status === 'acquistato' || reqRow.admin_status === 'consegnato' || reqRow.admin_status === 'archiviato';

  let purchaseUrgency = 'nessuna';
  if (isDone) {
    purchaseUrgency = 'completato';
  } else if (daysUntilBuyBy !== null) {
    if (daysUntilBuyBy <= 5) {
      purchaseUrgency = 'prendere_ora';
    } else if (daysUntilBuyBy <= 21) {
      purchaseUrgency = 'in_arrivo';
    } else {
      purchaseUrgency = 'pianificato';
    }
  }

  return {
    ...reqRow,
    linked_event: linkedEvent
      ? {
          id: linkedEvent.id,
          title: linkedEvent.title,
          display_title: linkedEvent.display_title,
          type: linkedEvent.type,
          next_occurrence: linkedEvent.next_occurrence,
          buy_by_date: linkedEvent.buy_by_date,
          days_until_event: linkedEvent.days_until_event
        }
      : null,
    buy_by_date: buyByDate,
    deadline_source: deadlineSource,
    days_until_buy_by: daysUntilBuyBy,
    purchase_urgency: purchaseUrgency
  };
}

export function formatItalianDate(iso) {
  const dt = parseISODateUTC(iso);
  if (!dt) return '—';
  return new Intl.DateTimeFormat('it-IT', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(dt);
}
