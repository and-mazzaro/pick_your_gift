import { useState, type FormEvent } from 'react';
import { Calendar, Pencil, Plus, Trash2, X } from 'lucide-react';
import { api } from '../api';
import type { ComputedEvent, EventRecurrence, EventType } from '../types';
import { EVENT_TYPE_MAP, RECURRENCE_MAP, formatCountdown, formatDateIT } from '../utils/format';

interface AdminEventsTabProps {
  events: ComputedEvent[];
  onRefresh: () => Promise<void>;
}

const DEFAULT_EVENT_FORM = {
  title: '',
  type: 'mesiversario' as EventType,
  base_date: '',
  recurrence: 'monthly' as EventRecurrence,
  lead_days: 10,
  notes: ''
};

export function AdminEventsTab({ events, onRefresh }: AdminEventsTabProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(DEFAULT_EVENT_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function openNew() {
    setEditingId(null);
    setForm(DEFAULT_EVENT_FORM);
    setFormOpen(true);
  }

  function openEdit(ev: ComputedEvent) {
    setEditingId(ev.id);
    setForm({
      title: ev.title,
      type: ev.type,
      base_date: ev.base_date,
      recurrence: ev.recurrence,
      lead_days: ev.lead_days,
      notes: ev.notes
    });
    setFormOpen(true);
  }

  function handleTypeChange(nextType: EventType) {
    const nextRecurrence: EventRecurrence =
      nextType === 'mesiversario'
        ? 'monthly'
        : nextType === 'anniversary' || nextType === 'birthday'
          ? 'yearly'
          : 'none';
    const nextLead = nextType === 'anniversary' ? 21 : nextType === 'mesiversario' ? 10 : 14;
    setForm((prev) => ({
      ...prev,
      type: nextType,
      recurrence: nextRecurrence,
      lead_days: editingId === null ? nextLead : prev.lead_days
    }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editingId !== null) {
        await api.updateEvent(editingId, form);
      } else {
        await api.createEvent(form);
      }
      setFormOpen(false);
      setEditingId(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore nel salvataggio evento.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    try {
      await api.deleteEvent(id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore nella rimozione.');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 19 }}>Anniversari, Mesiversari ed Eventi Speciali</h2>
          <p className="topbar-sub">
            Imposta le date e i giorni di anticipo: il sistema calcola automaticamente la data limite "Prendi entro".
          </p>
        </div>
        <button type="button" className="btn btn-rail" onClick={openNew}>
          <Plus size={16} />
          Nuova data speciale
        </button>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setError('')}>
            <X size={15} />
          </button>
        </div>
      )}

      {formOpen && (
        <form className="wish-form-card" onSubmit={handleSubmit}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: 17 }}>
              {editingId !== null ? 'Modifica evento' : 'Aggiungi anniversario, mesiversario o evento'}
            </h3>
            <button type="button" className="btn btn-ghost btn-icon" onClick={() => setFormOpen(false)}>
              <X size={18} />
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="ev-title">Nome ricorrenza / evento</label>
                <input
                  id="ev-title"
                  className="input"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Es. Mesiversario, Nostro Anniversario, Compleanno..."
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="ev-type">Tipologia</label>
                <select
                  id="ev-type"
                  className="select"
                  value={form.type}
                  onChange={(e) => handleTypeChange(e.target.value as EventType)}
                >
                  <option value="mesiversario">Mesiversario (ogni mese)</option>
                  <option value="anniversary">Anniversario (ogni anno)</option>
                  <option value="birthday">Compleanno</option>
                  <option value="special">Evento Speciale</option>
                </select>
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="ev-date">
                  {form.recurrence === 'none' ? 'Data evento' : 'Data di inizio / prima ricorrenza'}
                </label>
                <input
                  id="ev-date"
                  type="date"
                  className="input"
                  value={form.base_date}
                  onChange={(e) => setForm({ ...form, base_date: e.target.value })}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="ev-rec">Ripetizione automatica</label>
                <select
                  id="ev-rec"
                  className="select"
                  value={form.recurrence}
                  onChange={(e) => setForm({ ...form, recurrence: e.target.value as EventRecurrence })}
                >
                  <option value="monthly">Ogni mese (calcola il numero #N)</option>
                  <option value="yearly">Ogni anno (calcola gli anni)</option>
                  <option value="none">Data singola</option>
                </select>
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="ev-lead">Giorni di anticipo per comprare</label>
                <input
                  id="ev-lead"
                  type="number"
                  min={0}
                  max={180}
                  className="input"
                  value={form.lead_days}
                  onChange={(e) => setForm({ ...form, lead_days: Number(e.target.value) })}
                />
              </div>
              <div className="field">
                <label htmlFor="ev-notes">Note private Admin</label>
                <input
                  id="ev-notes"
                  className="input"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Es. Prenotare ristorante o controllare spedizioni..."
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn" onClick={() => setFormOpen(false)}>
                Annulla
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Salvataggio...' : editingId !== null ? 'Aggiorna evento' : 'Salva evento'}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="panel">
        {events.length === 0 ? (
          <div className="empty-state">
            <Calendar size={28} color="#2a7b6f" />
            <h3>Nessuna data inserita</h3>
            <p>
              Inserisci la data di inizio del vostro mesiversario, il vostro anniversario o i prossimi eventi speciali per attivare il calcolo automatico "quando prendere cosa".
            </p>
            <button type="button" className="btn btn-primary" onClick={openNew}>
              <Plus size={16} />
              Inserisci prima data
            </button>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ricorrenza</th>
                  <th>Tipologia</th>
                  <th>Prossima data</th>
                  <th>Anticipo</th>
                  <th>Prendi entro</th>
                  <th>Urgenza</th>
                  <th style={{ textAlign: 'right' }}>Azioni</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr key={ev.id} className={ev.urgency === 'prendere_ora' ? 'row-urgent' : ''}>
                    <td>
                      <span className="item-title">{ev.display_title}</span>
                      {ev.notes && <span className="item-sub">{ev.notes}</span>}
                    </td>
                    <td>
                      <span className="badge badge-neutral">{EVENT_TYPE_MAP[ev.type]}</span>
                      <div className="item-sub">{RECURRENCE_MAP[ev.recurrence]}</div>
                    </td>
                    <td className="tabular">{formatDateIT(ev.next_occurrence)}</td>
                    <td className="tabular">{ev.lead_days} gg</td>
                    <td className="tabular">
                      <strong>{formatDateIT(ev.buy_by_date)}</strong>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          ev.urgency === 'prendere_ora'
                            ? 'badge-urgent'
                            : ev.urgency === 'in_arrivo'
                              ? 'badge-amber'
                              : 'badge-sage'
                        } tabular`}
                      >
                        {formatCountdown(ev.days_until_buy_by)}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-icon"
                        style={{ marginRight: 6 }}
                        onClick={() => openEdit(ev)}
                        aria-label={`Modifica ${ev.display_title}`}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-icon"
                        onClick={() => handleDelete(ev.id)}
                        aria-label={`Elimina ${ev.display_title}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
