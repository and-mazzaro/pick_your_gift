import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Compass,
  ExternalLink,
  LogOut,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import { api } from '../api';
import type { PartnerRequest, RequestPriority } from '../types';
import { CATEGORIES, PRIORITY_MAP, formatDateIT } from '../utils/format';

interface PartnerViewProps {
  embedded?: boolean;
  onLogout?: () => void;
}

const EMPTY_FORM = {
  title: '',
  category: 'Regalo',
  priority: 'media' as RequestPriority,
  price_hint: '',
  link: '',
  desired_date: '',
  description: ''
};

export function PartnerView({ embedded = false, onLogout }: PartnerViewProps) {
  const [items, setItems] = useState<PartnerRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('Tutte');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await api.getPartnerRequests();
      setItems(data.requests);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore nel caricamento.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (catFilter !== 'Tutte' && item.category !== catFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [items, search, catFilter]);

  function startCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  }

  function startEdit(item: PartnerRequest) {
    setEditingId(item.id);
    setForm({
      title: item.title,
      category: item.category,
      priority: item.priority,
      price_hint: item.price_hint,
      link: item.link,
      desired_date: item.desired_date || '',
      description: item.description
    });
    setFormOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) return;
    setSaving(true);
    setError('');
    try {
      const payload = {
        ...form,
        desired_date: form.desired_date || null
      };
      if (editingId !== null) {
        const { request } = await api.updatePartnerRequest(editingId, payload);
        setItems((prev) => prev.map((it) => (it.id === editingId ? request : it)));
      } else {
        const { request } = await api.createPartnerRequest(payload);
        setItems((prev) => [request, ...prev]);
      }
      setFormOpen(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Salvataggio non riuscito.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    try {
      await api.deletePartnerRequest(id);
      setItems((prev) => prev.filter((it) => it.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Eliminazione non riuscita.');
    }
  }

  const content = (
    <main className={embedded ? '' : 'partner-main'} style={embedded ? { display: 'flex', flexDirection: 'column', gap: 20 } : undefined}>
      <div className="topbar" style={embedded ? { borderBottom: 'none', paddingBottom: 0 } : undefined}>
        <div>
          <h1>La tua lista dei desideri</h1>
          <p className="topbar-sub">
            Aggiungi regali, esperienze, link o idee che ti piacerebbero. Solo tu e lui potete accedere.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={startCreate}>
          <Plus size={16} />
          Nuovo desiderio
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>
              {editingId !== null ? 'Modifica desiderio' : 'Aggiungi alla lista'}
            </h2>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => setFormOpen(false)}
              aria-label="Chiudi modulo"
            >
              <X size={18} />
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="field">
              <label htmlFor="wish-title">Cosa ti piacerebbe?</label>
              <input
                id="wish-title"
                className="input"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Es. Borsa a tracolla cuoio, Weekend alle terme, Profumo..."
                required
              />
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="wish-category">Categoria</label>
                <select
                  id="wish-category"
                  className="select"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="wish-priority">Quanto lo desideri?</label>
                <select
                  id="wish-priority"
                  className="select"
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value as RequestPriority })}
                >
                  <option value="sogno">Sogno (lo vorrei tantissimo)</option>
                  <option value="alta">Alta priorità</option>
                  <option value="media">Media</option>
                  <option value="bassa">Idea futura</option>
                </select>
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="wish-price">Prezzo indicativo (opzionale)</label>
                <input
                  id="wish-price"
                  className="input"
                  value={form.price_hint}
                  onChange={(e) => setForm({ ...form, price_hint: e.target.value })}
                  placeholder="Es. € 50 - 70"
                />
              </div>

              <div className="field">
                <label htmlFor="wish-date">Per una data precisa? (opzionale)</label>
                <input
                  id="wish-date"
                  type="date"
                  className="input"
                  value={form.desired_date}
                  onChange={(e) => setForm({ ...form, desired_date: e.target.value })}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="wish-link">Link diretto al prodotto o ispirazione (opzionale)</label>
              <input
                id="wish-link"
                className="input"
                value={form.link}
                onChange={(e) => setForm({ ...form, link: e.target.value })}
                placeholder="https://..."
              />
            </div>

            <div className="field">
              <label htmlFor="wish-desc">Dettagli utili (taglia, colore, note)</label>
              <textarea
                id="wish-desc"
                className="textarea"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Es. Colore beige, taglia M, oppure dove l'hai visto..."
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn" onClick={() => setFormOpen(false)}>
                Annulla
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving || !form.title.trim()}>
                {saving ? 'Salvataggio...' : editingId !== null ? 'Salva modifiche' : 'Salva nella lista'}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="panel">
        <div className="search-toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cerca nei tuoi desideri..."
              aria-label="Cerca desideri"
            />
          </div>
          <div className="filter-bar">
            {['Tutte', ...CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                className={`chip ${catFilter === cat ? 'active' : ''}`}
                onClick={() => setCatFilter(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="wish-list-grid">
          <div className="wish-card">
            <div className="skeleton-bar" style={{ width: '65%' }} />
            <div className="skeleton-bar" style={{ width: '90%' }} />
          </div>
          <div className="wish-card">
            <div className="skeleton-bar" style={{ width: '50%' }} />
            <div className="skeleton-bar" style={{ width: '80%' }} />
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="panel">
          <div className="empty-state">
            <Sparkles size={28} color="#d95d39" />
            <h3>{items.length === 0 ? 'La lista è ancora vuota' : 'Nessun risultato per questo filtro'}</h3>
            <p>
              {items.length === 0
                ? 'Inserisci qui il primo regalo, esperienza o piccolo pensiero che vorresti ricevere.'
                : 'Prova a cambiare categoria o parola chiave di ricerca.'}
            </p>
            {items.length === 0 && (
              <button type="button" className="btn btn-primary" onClick={startCreate}>
                <Plus size={16} />
                Aggiungi il primo desiderio
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="wish-list-grid">
          {filtered.map((item) => {
            const p = PRIORITY_MAP[item.priority] || PRIORITY_MAP.media;
            return (
              <article key={item.id} className="wish-card">
                <div>
                  <div className="wish-card-top">
                    <h3>{item.title}</h3>
                    <span className={`badge badge-${p.tone}`}>{p.label}</span>
                  </div>
                  <div className="item-sub" style={{ marginTop: 6 }}>
                    <span className="badge badge-neutral">{item.category}</span>
                    {item.price_hint && <span className="tabular">{item.price_hint}</span>}
                    {item.desired_date && (
                      <span className="tabular">Per il {formatDateIT(item.desired_date)}</span>
                    )}
                  </div>
                  {item.description && <p className="wish-desc">{item.description}</p>}
                </div>

                <div className="wish-card-foot">
                  <span className="tabular">Aggiunto il {formatDateIT(item.created_at.slice(0, 10))}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {item.link && (
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-sm"
                        aria-label={`Apri link per ${item.title}`}
                      >
                        <ExternalLink size={14} />
                        Link
                      </a>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm btn-icon"
                      onClick={() => startEdit(item)}
                      aria-label={`Modifica ${item.title}`}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-icon"
                      onClick={() => handleDelete(item.id)}
                      aria-label={`Elimina ${item.title}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );

  if (embedded) return content;

  return (
    <div className="partner-shell">
      <header className="partner-header">
        <div className="brand-mark" style={{ fontSize: 19 }}>
          <Compass size={21} color="#e87a58" />
          <div>
            Rotta<span>Noi</span>
          </div>
        </div>
        {onLogout && (
          <button type="button" className="btn btn-sm btn-logout" style={{ width: 'auto' }} onClick={onLogout}>
            <LogOut size={15} />
            Esci
          </button>
        )}
      </header>
      {content}
    </div>
  );
}
