import { useState, type FormEvent } from 'react';
import { Trash2, X } from 'lucide-react';
import { api } from '../api';
import type { AdminRequest, AdminStatus, ComputedEvent, RequestPriority } from '../types';
import { CATEGORIES, formatDateIT } from '../utils/format';

interface AdminRequestDrawerProps {
  request: AdminRequest | null; // null when creating a new request from Admin
  events: ComputedEvent[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function AdminRequestDrawer({
  request,
  events,
  onClose,
  onSaved
}: AdminRequestDrawerProps) {
  const isNew = request === null;
  const [title, setTitle] = useState(request?.title || '');
  const [category, setCategory] = useState(request?.category || 'Regalo');
  const [priority, setPriority] = useState<RequestPriority>(request?.priority || 'media');
  const [priceHint, setPriceHint] = useState(request?.price_hint || '');
  const [link, setLink] = useState(request?.link || '');
  const [description, setDescription] = useState(request?.description || '');

  const [adminStatus, setAdminStatus] = useState<AdminStatus>(request?.admin_status || 'da_valutare');
  const [eventId, setEventId] = useState<string>(request?.event_id ? String(request.event_id) : '');
  const [customBuyBy, setCustomBuyBy] = useState(request?.custom_buy_by || '');
  const [budgetActual, setBudgetActual] = useState(
    request?.budget_actual !== null && request?.budget_actual !== undefined
      ? String(request.budget_actual)
      : ''
  );
  const [adminNotes, setAdminNotes] = useState(request?.admin_notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        title,
        category,
        priority,
        price_hint: priceHint,
        link,
        description,
        admin_status: adminStatus,
        event_id: eventId ? Number(eventId) : null,
        custom_buy_by: customBuyBy || null,
        budget_actual: budgetActual !== '' ? Number(budgetActual) : null,
        admin_notes: adminNotes
      };
      if (isNew) {
        await api.createAdminRequest(payload);
      } else {
        await api.updateAdminRequest(request.id, payload);
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore nel salvataggio.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!request) return;
    setSaving(true);
    try {
      await api.deleteAdminRequest(request.id);
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossibile eliminare.');
      setSaving(false);
    }
  }

  const selectedEvent = eventId ? events.find((e) => e.id === Number(eventId)) : null;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label={isNew ? 'Nuova richiesta' : `Dettagli ${request.title}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-head">
          <h3>{isNew ? 'Nuova richiesta / idea' : 'Pianificazione segreta Admin'}</h3>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Chiudi">
            <X size={18} />
          </button>
        </div>

        <form id="admin-req-form" className="drawer-body" onSubmit={handleSubmit}>
          {error && (
            <div className="alert alert-error">
              <span>{error}</span>
            </div>
          )}

          <div className="field">
            <label htmlFor="dr-title">Titolo desiderio</label>
            <input
              id="dr-title"
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="dr-status">Stato riservato Admin</label>
              <select
                id="dr-status"
                className="select"
                value={adminStatus}
                onChange={(e) => setAdminStatus(e.target.value as AdminStatus)}
              >
                <option value="da_valutare">Da valutare</option>
                <option value="pianificato">Pianificato</option>
                <option value="acquistato">Acquistato</option>
                <option value="consegnato">Consegnato</option>
                <option value="archiviato">Archiviato</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="dr-budget">Budget effettivo (€)</label>
              <input
                id="dr-budget"
                type="number"
                min={0}
                step="0.01"
                className="input tabular"
                value={budgetActual}
                onChange={(e) => setBudgetActual(e.target.value)}
                placeholder="Es. 145"
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="dr-event">Abbina a ricorrenza o evento speciale</label>
            <select
              id="dr-event"
              className="select"
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
            >
              <option value="">Nessun evento abbinato</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.display_title} — Evento {formatDateIT(ev.next_occurrence)} (Compra entro {formatDateIT(ev.buy_by_date)})
                </option>
              ))}
            </select>
            {selectedEvent && !customBuyBy && (
              <span style={{ fontSize: 12.5, color: 'var(--accent-sage-text)' }}>
                Finestra calcolata automaticamente: compra entro <strong>{formatDateIT(selectedEvent.buy_by_date)}</strong> ({selectedEvent.lead_days} gg prima).
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="dr-custom-date">Oppure imposta data manuale "Compra entro" (opzionale)</label>
            <input
              id="dr-custom-date"
              type="date"
              className="input"
              value={customBuyBy}
              onChange={(e) => setCustomBuyBy(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="dr-admin-notes">Note segrete Admin (mai visibili a lei)</label>
            <textarea
              id="dr-admin-notes"
              className="textarea"
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              placeholder="Negozio, codice sconto, dove nasconderlo, taglia esatta..."
            />
          </div>

          <hr style={{ border: 0, borderTop: '1px solid var(--border-light)', margin: '4px 0' }} />

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="dr-cat">Categoria</label>
              <select
                id="dr-cat"
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="dr-prio">Priorità espressa da lei</label>
              <select
                id="dr-prio"
                className="select"
                value={priority}
                onChange={(e) => setPriority(e.target.value as RequestPriority)}
              >
                <option value="sogno">Sogno</option>
                <option value="alta">Alta</option>
                <option value="media">Media</option>
                <option value="bassa">Bassa</option>
              </select>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="dr-price-hint">Fascia prezzo indicata</label>
              <input
                id="dr-price-hint"
                className="input"
                value={priceHint}
                onChange={(e) => setPriceHint(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="dr-link">Link</label>
              <input
                id="dr-link"
                className="input"
                value={link}
                onChange={(e) => setLink(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="dr-desc">Note inserite da lei</label>
            <textarea
              id="dr-desc"
              className="textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </form>

        <div className="drawer-foot">
          {!isNew ? (
            <button
              type="button"
              className="btn"
              onClick={handleDelete}
              disabled={saving}
              style={{ color: 'var(--accent-coral-text)' }}
            >
              <Trash2 size={15} />
              Elimina
            </button>
          ) : (
            <div />
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn" onClick={onClose}>
              Annulla
            </button>
            <button type="submit" form="admin-req-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Salvataggio...' : 'Salva'}
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
