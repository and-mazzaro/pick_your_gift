import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Compass,
  Download,
  ExternalLink,
  Eye,
  Gift,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  X
} from 'lucide-react';
import { api } from '../api';
import type { AdminOverview, AdminRequest, AdminStatus } from '../types';
import {
  CATEGORIES,
  PRIORITY_MAP,
  STATUS_MAP,
  formatCountdown,
  formatDateIT
} from '../utils/format';
import { AdminEventsTab } from './AdminEventsTab';
import { AdminRequestDrawer } from './AdminRequestDrawer';
import { AdminSettingsTab } from './AdminSettingsTab';
import { PartnerView } from './PartnerView';

type AdminTab = 'cabina' | 'richieste' | 'eventi' | 'preview' | 'impostazioni';
type FilterScope = 'prendere_ora' | 'in_arrivo' | 'tutte' | 'non_abbinate' | 'completati';

interface AdminViewProps {
  onLogout: () => void;
}

export function AdminView({ onLogout }: AdminViewProps) {
  const [tab, setTab] = useState<AdminTab>('cabina');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [scope, setScope] = useState<FilterScope>('tutte');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('Tutte');

  const [reportFormat, setReportFormat] = useState<'html' | 'md' | 'csv'>('html');
  const [downloadingReport, setDownloadingReport] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<AdminRequest | null>(null);

  const loadOverview = useCallback(async () => {
    setError('');
    try {
      const data = await api.getAdminOverview();
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore caricamento dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function handleDownloadReport() {
    setDownloadingReport(true);
    setError('');
    setNotice('');
    try {
      const filename = await api.downloadReport(reportFormat);
      setNotice(`Report generato e scaricato: ${filename}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore generazione report.');
    } finally {
      setDownloadingReport(false);
    }
  }

  async function handleQuickStatusChange(req: AdminRequest, nextStatus: AdminStatus) {
    try {
      await api.updateAdminRequest(req.id, { admin_status: nextStatus });
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Aggiornamento stato fallito.');
    }
  }

  const filteredRequests = useMemo(() => {
    if (!overview) return [];
    const q = search.trim().toLowerCase();
    return overview.requests.filter((r) => {
      if (catFilter !== 'Tutte' && r.category !== catFilter) return false;
      if (scope === 'prendere_ora' && r.purchase_urgency !== 'prendere_ora') return false;
      if (
        scope === 'in_arrivo' &&
        r.purchase_urgency !== 'prendere_ora' &&
        r.purchase_urgency !== 'in_arrivo'
      ) {
        return false;
      }
      if (scope === 'non_abbinate' && (r.event_id !== null || r.custom_buy_by !== null)) return false;
      if (scope === 'completati' && r.purchase_urgency !== 'completato') return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.admin_notes.toLowerCase().includes(q) ||
        (r.linked_event?.display_title.toLowerCase().includes(q) ?? false)
      );
    });
  }, [overview, scope, search, catFilter]);

  const topThreeEvents = useMemo(() => {
    if (!overview) return [];
    const upcoming = overview.events.filter((ev) => ev.days_until_event >= 0);
    return (upcoming.length > 0 ? upcoming : overview.events).slice(0, 3);
  }, [overview]);

  const requestCountByEvent = useMemo(() => {
    const map = new Map<number, { count: number; budget: number }>();
    if (!overview) return map;
    for (const r of overview.requests) {
      if (!r.event_id || r.admin_status === 'archiviato') continue;
      const cur = map.get(r.event_id) || { count: 0, budget: 0 };
      cur.count += 1;
      cur.budget += Number(r.budget_actual || 0);
      map.set(r.event_id, cur);
    }
    return map;
  }, [overview]);

  function openNewRequest() {
    setSelectedRequest(null);
    setDrawerOpen(true);
  }

  function openEditRequest(r: AdminRequest) {
    setSelectedRequest(r);
    setDrawerOpen(true);
  }

  function selectTab(next: AdminTab) {
    setTab(next);
    setMobileMenuOpen(false);
    if (next === 'richieste') setScope('tutte');
  }

  const buyNowCount = overview?.summary.buyNowCount || 0;
  const nextEv = overview?.summary.nextEvent;

  return (
    <>
      <div className="mobile-admin-bar">
        <div className="brand-mark" style={{ fontSize: 18 }}>
          <Compass size={20} color="#e87a58" />
          <div>
            Rotta<span>Noi</span>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-logout"
          style={{ width: 'auto' }}
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-label="Menu navigazione"
        >
          {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          Menu
        </button>
      </div>

      <div className="app-shell">
        {mobileMenuOpen && (
          <div
            className="drawer-backdrop"
            style={{ zIndex: 15 }}
            onClick={() => setMobileMenuOpen(false)}
          />
        )}
        <aside className={`rail ${mobileMenuOpen ? 'open' : ''}`}>
          <div className="rail-top">
            <div className="brand-mark">
              <Compass size={22} color="#e87a58" />
              <div>
                Rotta<span>Noi</span>
              </div>
            </div>

            <nav className="rail-nav" aria-label="Navigazione Admin">
              <button
                type="button"
                className={`nav-item ${tab === 'cabina' ? 'active' : ''}`}
                onClick={() => selectTab('cabina')}
              >
                <span className="nav-item-left">
                  <LayoutDashboard size={17} />
                  Cabina Acquisti
                </span>
                {buyNowCount > 0 && <span className="nav-count tabular">{buyNowCount}</span>}
              </button>

              <button
                type="button"
                className={`nav-item ${tab === 'richieste' ? 'active' : ''}`}
                onClick={() => selectTab('richieste')}
              >
                <span className="nav-item-left">
                  <Gift size={17} />
                  Tutte le Richieste
                </span>
              </button>

              <button
                type="button"
                className={`nav-item ${tab === 'eventi' ? 'active' : ''}`}
                onClick={() => selectTab('eventi')}
              >
                <span className="nav-item-left">
                  <Calendar size={17} />
                  Date &amp; Ricorrenze
                </span>
              </button>

              <button
                type="button"
                className={`nav-item ${tab === 'preview' ? 'active' : ''}`}
                onClick={() => selectTab('preview')}
              >
                <span className="nav-item-left">
                  <Eye size={17} />
                  Vista Lei (No Spoiler)
                </span>
              </button>

              <button
                type="button"
                className={`nav-item ${tab === 'impostazioni' ? 'active' : ''}`}
                onClick={() => selectTab('impostazioni')}
              >
                <span className="nav-item-left">
                  <Settings size={17} />
                  Impostazioni
                </span>
              </button>
            </nav>
          </div>

          <div className="rail-footer">
            <div className="rail-status">
              <strong>Accesso Admin</strong>
              Note segrete e budget protetti.
              {nextEv && (
                <div className="tabular" style={{ marginTop: 4, color: '#e9eff2' }}>
                  Prossima: {nextEv.display_title} ({formatDateIT(nextEv.next_occurrence)})
                </div>
              )}
            </div>

            <button type="button" className="btn btn-logout" onClick={onLogout}>
              <LogOut size={16} />
              Esci da Admin
            </button>
          </div>
        </aside>

        <main className="main-area">
          <header className="topbar">
            <div>
              <h1>
                {tab === 'cabina' && 'Quando prendere cosa'}
                {tab === 'richieste' && 'Tutte le richieste'}
                {tab === 'eventi' && 'Calendario ricorrenze'}
                {tab === 'preview' && 'Anteprima vista Partner'}
                {tab === 'impostazioni' && 'Impostazioni portale'}
              </h1>
              {overview && tab === 'cabina' && (
                <p className="topbar-sub tabular">
                  {overview.summary.activeCount} desideri attivi · {overview.summary.buyNowCount} in finestra d'acquisto · Budget allocato € {overview.summary.budgetAllocated.toFixed(0)}
                </p>
              )}
            </div>

            <div className="topbar-actions">
              <button type="button" className="btn" onClick={() => selectTab('eventi')}>
                <Plus size={16} />
                Nuova Data Speciale
              </button>

              <div className="report-group">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleDownloadReport}
                  disabled={downloadingReport}
                >
                  <Download size={16} />
                  {downloadingReport ? 'Generazione...' : 'Scarica Report Completo'}
                </button>
                <select
                  aria-label="Formato report"
                  className="report-format"
                  value={reportFormat}
                  onChange={(e) => setReportFormat(e.target.value as 'html' | 'md' | 'csv')}
                >
                  <option value="html">HTML / PDF</option>
                  <option value="md">Markdown</option>
                  <option value="csv">CSV</option>
                </select>
              </div>
            </div>
          </header>

          {error && (
            <div className="alert alert-error" role="alert">
              <span>{error}</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setError('')}>
                <X size={15} />
              </button>
            </div>
          )}

          {notice && (
            <div className="alert alert-success" role="status">
              <span>{notice}</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNotice('')}>
                <X size={15} />
              </button>
            </div>
          )}

          {loading ? (
            <div className="panel" style={{ padding: 24 }}>
              <div className="skeleton-stack">
                <div className="skeleton-bar" style={{ width: '45%' }} />
                <div className="skeleton-bar" style={{ width: '90%' }} />
                <div className="skeleton-bar" style={{ width: '75%' }} />
              </div>
            </div>
          ) : (
            <>
              {(tab === 'cabina' || tab === 'richieste') && overview && (
                <>
                  {tab === 'cabina' && (
                    <section className="routes-strip" aria-label="Prossime finestre d'acquisto">
                      {topThreeEvents.length === 0 ? (
                        <div className="route-card" style={{ gridColumn: '1 / -1' }}>
                          <div className="route-head">
                            <span className="route-title">Nessun anniversario o evento inserito</span>
                            <button type="button" className="btn btn-sm btn-rail" onClick={() => selectTab('eventi')}>
                              Aggiungi prima data
                            </button>
                          </div>
                          <div className="route-meta">
                            Inserisci mesiversari, anniversari o date speciali per vedere qui i conti alla rovescia e le finestre d'acquisto.
                          </div>
                        </div>
                      ) : (
                        topThreeEvents.map((ev) => {
                          const stats = requestCountByEvent.get(ev.id) || { count: 0, budget: 0 };
                          const isUrgent = ev.urgency === 'prendere_ora';
                          return (
                            <article key={ev.id} className={`route-card ${isUrgent ? 'urgent' : ''}`}>
                              <div className="route-head">
                                <span className="route-title">{ev.display_title}</span>
                                <span className="route-eta tabular">{formatCountdown(ev.days_until_buy_by)}</span>
                              </div>
                              <div className="route-meta tabular">
                                {formatDateIT(ev.next_occurrence)} · {ev.lead_days} gg anticipo · {stats.count}{' '}
                                {stats.count === 1 ? 'regalo' : 'regali'}
                                {stats.budget > 0 ? ` · € ${stats.budget.toFixed(0)}` : ''}
                              </div>
                              <div className="route-track" title={`Compra entro ${formatDateIT(ev.buy_by_date)}`}>
                                <span style={{ width: `${ev.window_progress}%` }} />
                              </div>
                            </article>
                          );
                        })
                      )}
                    </section>
                  )}

                  <section className="panel">
                    <div className="panel-header">
                      <h2>Richieste &amp; Finestre d'acquisto</h2>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                        <div className="filter-bar">
                          <button
                            type="button"
                            className={`chip ${scope === 'prendere_ora' ? 'active' : ''}`}
                            onClick={() => setScope('prendere_ora')}
                          >
                            Da prendere ora ({overview.summary.buyNowCount})
                          </button>
                          <button
                            type="button"
                            className={`chip ${scope === 'in_arrivo' ? 'active' : ''}`}
                            onClick={() => setScope('in_arrivo')}
                          >
                            In arrivo
                          </button>
                          <button
                            type="button"
                            className={`chip ${scope === 'tutte' ? 'active' : ''}`}
                            onClick={() => setScope('tutte')}
                          >
                            Tutte ({overview.summary.totalRequests})
                          </button>
                          <button
                            type="button"
                            className={`chip ${scope === 'non_abbinate' ? 'active' : ''}`}
                            onClick={() => setScope('non_abbinate')}
                          >
                            Senza evento
                          </button>
                          <button
                            type="button"
                            className={`chip ${scope === 'completati' ? 'active' : ''}`}
                            onClick={() => setScope('completati')}
                          >
                            Acquistati ({overview.summary.purchasedCount})
                          </button>
                        </div>

                        <button type="button" className="btn btn-sm btn-rail" onClick={openNewRequest}>
                          <Plus size={15} />
                          Aggiungi richiesta
                        </button>
                      </div>
                    </div>

                    <div className="search-toolbar">
                      <div className="search-box">
                        <Search size={16} />
                        <input
                          className="input"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder="Cerca per titolo, evento o note segrete..."
                        />
                      </div>
                      <select
                        className="select"
                        style={{ width: 'auto', minWidth: 160 }}
                        value={catFilter}
                        onChange={(e) => setCatFilter(e.target.value)}
                        aria-label="Filtra per categoria"
                      >
                        <option value="Tutte">Tutte le categorie</option>
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    {filteredRequests.length === 0 ? (
                      <div className="empty-state">
                        <Gift size={28} color="#d95d39" />
                        <h3>
                          {overview.requests.length === 0
                            ? 'Nessuna richiesta ancora inserita'
                            : 'Nessuna richiesta corrisponde ai filtri'}
                        </h3>
                        <p>
                          {overview.requests.length === 0
                            ? 'Appena la tua ragazza aggiungerà desideri dalla sua lista (o ne inserirai uno tu), appariranno qui con scadenze e budget.'
                            : 'Prova a selezionare "Tutte" o a rimuovere il testo di ricerca.'}
                        </p>
                        {overview.requests.length === 0 && (
                          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                            <button type="button" className="btn btn-primary" onClick={openNewRequest}>
                              <Plus size={16} />
                              Inserisci richiesta
                            </button>
                            <button
                              type="button"
                              className="btn"
                              onClick={async () => {
                                await api.seedDemo();
                                await loadOverview();
                              }}
                            >
                              Carica esempi dimostrativi
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="table-wrap">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Desiderio inserito</th>
                              <th>Occasione</th>
                              <th>Compra entro</th>
                              <th>Budget</th>
                              <th>Stato segreto</th>
                              <th style={{ textAlign: 'right' }}>Gestisci</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredRequests.map((r) => {
                              const prio = PRIORITY_MAP[r.priority] || PRIORITY_MAP.media;
                              const st = STATUS_MAP[r.admin_status] || STATUS_MAP.da_valutare;
                              const isUrgent = r.purchase_urgency === 'prendere_ora';
                              return (
                                <tr key={r.id} className={isUrgent ? 'row-urgent' : ''}>
                                  <td>
                                    <span className="item-title">{r.title}</span>
                                    <div className="item-sub">
                                      <span>{r.category}</span>
                                      <span className={`badge badge-${prio.tone}`}>{prio.label}</span>
                                      {r.link && (
                                        <a href={r.link} target="_blank" rel="noreferrer" title="Apri link">
                                          <ExternalLink size={13} />
                                        </a>
                                      )}
                                      {r.admin_notes && (
                                        <span style={{ color: 'var(--accent-coral-text)' }}>· Nota privata</span>
                                      )}
                                    </div>
                                  </td>

                                  <td>
                                    {r.linked_event ? (
                                      <>
                                        <strong>{r.linked_event.display_title}</strong>
                                        <div className="item-sub tabular">
                                          {formatDateIT(r.linked_event.next_occurrence)}
                                        </div>
                                      </>
                                    ) : (
                                      <span style={{ color: 'var(--text-muted)' }}>Non abbinato</span>
                                    )}
                                  </td>

                                  <td className="tabular">
                                    {r.buy_by_date ? (
                                      <div>
                                        <strong>{formatDateIT(r.buy_by_date)}</strong>
                                        <div
                                          className="item-sub"
                                          style={{
                                            color: isUrgent ? 'var(--accent-coral-text)' : 'var(--text-muted)',
                                            fontWeight: isUrgent ? 700 : 400
                                          }}
                                        >
                                          {r.purchase_urgency === 'completato'
                                            ? 'Fatto'
                                            : formatCountdown(r.days_until_buy_by)}
                                        </div>
                                      </div>
                                    ) : (
                                      <span style={{ color: 'var(--text-muted)' }}>—</span>
                                    )}
                                  </td>

                                  <td className="tabular">
                                    {r.budget_actual !== null && r.budget_actual !== undefined ? (
                                      <strong>€ {Number(r.budget_actual).toFixed(0)}</strong>
                                    ) : r.price_hint ? (
                                      <span style={{ color: 'var(--text-secondary)' }}>{r.price_hint}</span>
                                    ) : (
                                      <span style={{ color: 'var(--text-muted)' }}>—</span>
                                    )}
                                  </td>

                                  <td>
                                    <select
                                      aria-label={`Stato per ${r.title}`}
                                      className={`badge badge-${st.tone}`}
                                      style={{ border: '1px solid transparent', cursor: 'pointer' }}
                                      value={r.admin_status}
                                      onChange={(e) => handleQuickStatusChange(r, e.target.value as AdminStatus)}
                                    >
                                      <option value="da_valutare">Da valutare</option>
                                      <option value="pianificato">Pianificato</option>
                                      <option value="acquistato">Acquistato</option>
                                      <option value="consegnato">Consegnato</option>
                                      <option value="archiviato">Archiviato</option>
                                    </select>
                                  </td>

                                  <td style={{ textAlign: 'right' }}>
                                    <button
                                      type="button"
                                      className="btn btn-sm"
                                      onClick={() => openEditRequest(r)}
                                    >
                                      <SlidersHorizontal size={14} />
                                      Dettagli
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </>
              )}

              {tab === 'eventi' && overview && (
                <AdminEventsTab events={overview.events} onRefresh={loadOverview} />
              )}

              {tab === 'preview' && <PartnerView embedded />}

              {tab === 'impostazioni' && overview && (
                <AdminSettingsTab
                  hasAnyData={overview.requests.length > 0 || overview.events.length > 0}
                  onRefresh={loadOverview}
                />
              )}
            </>
          )}
        </main>
      </div>

      {drawerOpen && overview && (
        <AdminRequestDrawer
          request={selectedRequest}
          events={overview.events}
          onClose={() => setDrawerOpen(false)}
          onSaved={loadOverview}
        />
      )}
    </>
  );
}
