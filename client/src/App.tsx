import { useEffect, useState } from 'react';
import { api } from './api';
import type { UserRole } from './types';
import { LoginView } from './components/LoginView';
import { PartnerView } from './components/PartnerView';
import { AdminView } from './components/AdminView';

export function App() {
  const [checking, setChecking] = useState(true);
  const [role, setRole] = useState<UserRole | null>(null);

  useEffect(() => {
    api
      .getMe()
      .then((res) => {
        setRole(res.authenticated ? res.role : null);
      })
      .catch(() => setRole(null))
      .finally(() => setChecking(false));
  }, []);

  async function handleLogout() {
    await api.logout().catch(() => undefined);
    setRole(null);
  }

  if (checking) {
    return (
      <div className="loading-screen">
        <div className="skeleton-stack">
          <div className="skeleton-bar" style={{ width: '40%' }} />
          <div className="skeleton-bar" style={{ width: '100%' }} />
          <div className="skeleton-bar" style={{ width: '75%' }} />
        </div>
      </div>
    );
  }

  if (!role) {
    return <LoginView onSuccess={(nextRole) => setRole(nextRole)} />;
  }

  if (role === 'partner') {
    return <PartnerView onLogout={handleLogout} />;
  }

  return <AdminView onLogout={handleLogout} />;
}

export default App;
