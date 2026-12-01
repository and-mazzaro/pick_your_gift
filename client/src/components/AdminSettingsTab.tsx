import { useState, type FormEvent } from 'react';
import { KeyRound, Sparkles } from 'lucide-react';
import { api } from '../api';
import type { UserRole } from '../types';

interface AdminSettingsTabProps {
  hasAnyData: boolean;
  onRefresh: () => Promise<void>;
}

export function AdminSettingsTab({ hasAnyData, onRefresh }: AdminSettingsTabProps) {
  const [currentAdminPassword, setCurrentAdminPassword] = useState('');
  const [targetRole, setTargetRole] = useState<UserRole>('partner');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function handlePasswordSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      await api.updatePassword(currentAdminPassword, targetRole, newPassword);
      setMessage(
        `Password ${targetRole === 'admin' ? 'Admin' : 'Lista di Lei'} aggiornata con successo.`
      );
      setNewPassword('');
      setCurrentAdminPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Aggiornamento non riuscito.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSeedDemo() {
    setError('');
    setMessage('');
    try {
      await api.seedDemo();
      await onRefresh();
      setMessage('Dati dimostrativi caricati.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossibile caricare gli esempi.');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 680 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 19 }}>Sicurezza &amp; Impostazioni</h2>
        <p className="topbar-sub">
          Gestisci le password separate per l'accesso Partner (lei) e la Dashboard Admin.
        </p>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
        </div>
      )}
      {message && (
        <div className="alert alert-success" role="status">
          <span>{message}</span>
        </div>
      )}

      <form className="wish-form-card" onSubmit={handlePasswordSave}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <KeyRound size={18} color="#142d38" />
          <h3 style={{ margin: 0, fontSize: 16 }}>Cambia password di accesso</h3>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="field">
            <label htmlFor="set-role">Profilo da aggiornare</label>
            <select
              id="set-role"
              className="select"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value as UserRole)}
            >
              <option value="partner">Password Lista di Lei (Partner)</option>
              <option value="admin">Password Cabina Admin</option>
            </select>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="set-cur">Password Admin attuale</label>
              <input
                id="set-cur"
                type="password"
                className="input"
                value={currentAdminPassword}
                onChange={(e) => setCurrentAdminPassword(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="set-new">Nuova password (min. 4 caratteri)</label>
              <input
                id="set-new"
                type="password"
                className="input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={4}
                required
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-rail" disabled={saving}>
              {saving ? 'Salvataggio...' : 'Aggiorna password'}
            </button>
          </div>
        </div>
      </form>

      {!hasAnyData && (
        <div className="wish-form-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <Sparkles size={18} color="#d95d39" />
            <h3 style={{ margin: 0, fontSize: 16 }}>Vuoi provare subito con dati realistici?</h3>
          </div>
          <p className="topbar-sub" style={{ marginBottom: 14 }}>
            Il database è vuoto. Puoi inserire un set di desideri ed eventi di esempio (Mesiversario, Natale, Anniversario) per vedere in azione le finestre d'acquisto e il report.
          </p>
          <button type="button" className="btn" onClick={handleSeedDemo}>
            Carica esempi dimostrativi
          </button>
        </div>
      )}
    </div>
  );
}
