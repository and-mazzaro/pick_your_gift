import { useState, type FormEvent } from 'react';
import { Compass, Eye, EyeOff, Heart, Lock, ShieldCheck } from 'lucide-react';
import { api } from '../api';
import type { UserRole } from '../types';

interface LoginViewProps {
  initialError?: string;
  onSuccess: (role: UserRole) => void;
}

export function LoginView({ initialError = '', onSuccess }: LoginViewProps) {
  const [role, setRole] = useState<UserRole>('partner');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login(role, password);
      onSuccess(res.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Accesso non riuscito.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-shell">
        <aside className="login-rail">
          <div>
            <div className="brand-mark">
              <Compass size={24} color="#e87a58" />
              <div>
                Rotta<span>Noi</span>
              </div>
            </div>
            <p style={{ marginTop: 14 }}>
              Uno spazio privato per raccogliere desideri, idee regalo ed esperienze senza mai rovinare le sorprese.
            </p>
          </div>
          <div className="login-note">
            <strong style={{ color: '#fff', display: 'block', marginBottom: 4 }}>Accessi separati</strong>
            La vista Partner mostra solo la lista dei desideri. Stato d'acquisto, budget e calendario restano riservati all'Admin.
          </div>
        </aside>

        <form className="login-form-pane" onSubmit={handleSubmit}>
          <div>
            <h1>Accedi al portale</h1>
            <p className="topbar-sub">Seleziona il profilo e inserisci la password dedicata.</p>
          </div>

          <div className="role-switch" role="radiogroup" aria-label="Tipo di accesso">
            <button
              type="button"
              className={`role-option ${role === 'partner' ? 'active' : ''}`}
              onClick={() => {
                setRole('partner');
                setError('');
              }}
            >
              <strong>
                <Heart size={16} color="#d95d39" />
                Lista di Lei
              </strong>
              <span>Aggiungi e gestisci i tuoi desideri</span>
            </button>

            <button
              type="button"
              className={`role-option ${role === 'admin' ? 'active' : ''}`}
              onClick={() => {
                setRole('admin');
                setError('');
              }}
            >
              <strong>
                <ShieldCheck size={16} color="#2a7b6f" />
                Cabina Admin
              </strong>
              <span>Dashboard, date e report completo</span>
            </button>
          </div>

          <div className="field">
            <label htmlFor="login-password">
              Password {role === 'admin' ? 'Admin' : 'Lista Desideri'}
            </label>
            <div className="pwd-wrap">
              <input
                id="login-password"
                type={showPwd ? 'text' : 'password'}
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={role === 'admin' ? 'Inserisci password Admin' : 'Inserisci la tua password'}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="pwd-toggle"
                onClick={() => setShowPwd((v) => !v)}
                aria-label={showPwd ? 'Nascondi password' : 'Mostra password'}
              >
                {showPwd ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          {error && (
            <div className="alert alert-error" role="alert">
              <span>{error}</span>
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={loading || !password.trim()}>
            <Lock size={16} />
            {loading ? 'Verifica in corso...' : role === 'admin' ? 'Entra in Dashboard Admin' : 'Apri la mia lista'}
          </button>
        </form>
      </div>
    </div>
  );
}
