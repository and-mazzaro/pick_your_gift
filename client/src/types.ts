export type UserRole = 'partner' | 'admin';

export type RequestPriority = 'sogno' | 'alta' | 'media' | 'bassa';

export type AdminStatus =
  | 'da_valutare'
  | 'pianificato'
  | 'acquistato'
  | 'consegnato'
  | 'archiviato';

export type EventType = 'anniversary' | 'mesiversario' | 'birthday' | 'special';
export type EventRecurrence = 'none' | 'monthly' | 'yearly';

export interface PartnerRequest {
  id: number;
  title: string;
  category: string;
  description: string;
  link: string;
  price_hint: string;
  priority: RequestPriority;
  desired_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface ComputedEvent {
  id: number;
  title: string;
  display_title: string;
  type: EventType;
  base_date: string;
  recurrence: EventRecurrence;
  lead_days: number;
  notes: string;
  next_occurrence: string;
  occurrence_number: number;
  buy_by_date: string;
  days_until_event: number;
  days_until_buy_by: number;
  window_progress: number;
  urgency: 'prendere_ora' | 'in_arrivo' | 'lontano' | 'passato';
}

export interface AdminRequest extends PartnerRequest {
  admin_status: AdminStatus;
  event_id: number | null;
  custom_buy_by: string | null;
  budget_actual: number | null;
  admin_notes: string;
  purchased_at: string | null;
  linked_event: {
    id: number;
    title: string;
    display_title: string;
    type: EventType;
    next_occurrence: string;
    buy_by_date: string;
    days_until_event: number;
  } | null;
  buy_by_date: string | null;
  deadline_source: 'custom' | 'event' | 'desired' | 'none';
  days_until_buy_by: number | null;
  purchase_urgency: 'prendere_ora' | 'in_arrivo' | 'pianificato' | 'completato' | 'nessuna';
}

export interface AdminOverview {
  todayISO: string;
  events: ComputedEvent[];
  requests: AdminRequest[];
  summary: {
    totalRequests: number;
    activeCount: number;
    buyNowCount: number;
    plannedCount: number;
    purchasedCount: number;
    budgetAllocated: number;
    nextEvent: ComputedEvent | null;
  };
}
