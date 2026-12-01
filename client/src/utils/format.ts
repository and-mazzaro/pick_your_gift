import type { AdminStatus, EventRecurrence, EventType, RequestPriority } from '../types';

export const CATEGORIES = [
  'Regalo',
  'Esperienza',
  'Moda & Beauty',
  'Tech & Hobby',
  'Casa & Noi',
  'Altro'
];

export const PRIORITY_MAP: Record<RequestPriority, { label: string; tone: string }> = {
  sogno: { label: 'Sogno', tone: 'urgent' },
  alta: { label: 'Alta', tone: 'amber' },
  media: { label: 'Media', tone: 'sage' },
  bassa: { label: 'Bassa', tone: 'neutral' }
};

export const STATUS_MAP: Record<AdminStatus, { label: string; tone: string }> = {
  da_valutare: { label: 'Da valutare', tone: 'amber' },
  pianificato: { label: 'Pianificato', tone: 'sage' },
  acquistato: { label: 'Acquistato', tone: 'sage-solid' },
  consegnato: { label: 'Consegnato', tone: 'neutral' },
  archiviato: { label: 'Archiviato', tone: 'neutral' }
};

export const EVENT_TYPE_MAP: Record<EventType, string> = {
  mesiversario: 'Mesiversario',
  anniversary: 'Anniversario',
  birthday: 'Compleanno',
  special: 'Evento Speciale'
};

export const RECURRENCE_MAP: Record<EventRecurrence, string> = {
  none: 'Data singola',
  monthly: 'Ogni mese (automatico)',
  yearly: 'Ogni anno (automatico)'
};

export function formatDateIT(iso: string | null | undefined): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('it-IT', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(dt);
}

export function formatCountdown(days: number | null): string {
  if (days === null || days === undefined) return 'Senza scadenza';
  if (days < 0) return `Scaduto da ${Math.abs(days)} gg`;
  if (days === 0) return 'Oggi!';
  if (days === 1) return 'Entro domani';
  return `Entro ${days} giorni`;
}
