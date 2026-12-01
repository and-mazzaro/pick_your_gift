import type {
  AdminOverview,
  AdminRequest,
  ComputedEvent,
  PartnerRequest,
  UserRole
} from './types';

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {})
    },
    ...init
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Errore HTTP ${res.status}`);
  }
  return data as T;
}

export const api = {
  getMe() {
    return apiFetch<{ authenticated: boolean; role: UserRole | null }>('/api/auth/me');
  },
  login(role: UserRole, password: string) {
    return apiFetch<{ authenticated: boolean; role: UserRole }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ role, password })
    });
  },
  logout() {
    return apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },

  // Partner (strictly no spoilers)
  getPartnerRequests() {
    return apiFetch<{ requests: PartnerRequest[] }>('/api/partner/requests');
  },
  createPartnerRequest(payload: Partial<PartnerRequest>) {
    return apiFetch<{ request: PartnerRequest }>('/api/partner/requests', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  updatePartnerRequest(id: number, payload: Partial<PartnerRequest>) {
    return apiFetch<{ request: PartnerRequest }>(`/api/partner/requests/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  },
  deletePartnerRequest(id: number) {
    return apiFetch<{ ok: boolean }>(`/api/partner/requests/${id}`, {
      method: 'DELETE'
    });
  },

  // Admin
  getAdminOverview() {
    return apiFetch<AdminOverview>('/api/admin/overview');
  },
  createAdminRequest(payload: Partial<AdminRequest>) {
    return apiFetch<{ request: AdminRequest }>('/api/admin/requests', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  updateAdminRequest(id: number, payload: Partial<AdminRequest>) {
    return apiFetch<{ request: AdminRequest }>(`/api/admin/requests/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  },
  deleteAdminRequest(id: number) {
    return apiFetch<{ ok: boolean }>(`/api/admin/requests/${id}`, {
      method: 'DELETE'
    });
  },
  createEvent(payload: Partial<ComputedEvent>) {
    return apiFetch<{ event: ComputedEvent }>('/api/admin/events', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  updateEvent(id: number, payload: Partial<ComputedEvent>) {
    return apiFetch<{ event: ComputedEvent }>(`/api/admin/events/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    });
  },
  deleteEvent(id: number) {
    return apiFetch<{ ok: boolean }>(`/api/admin/events/${id}`, {
      method: 'DELETE'
    });
  },
  seedDemo() {
    return apiFetch<AdminOverview>('/api/admin/seed-demo', { method: 'POST' });
  },
  updatePassword(currentAdminPassword: string, targetRole: UserRole, newPassword: string) {
    return apiFetch<{ ok: boolean }>('/api/admin/settings/passwords', {
      method: 'POST',
      body: JSON.stringify({ currentAdminPassword, targetRole, newPassword })
    });
  },
  async downloadReport(format: 'html' | 'md' | 'csv') {
    const res = await fetch(`/api/admin/report?format=${format}`, {
      credentials: 'include'
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Impossibile generare il report.');
    }
    const blob = await res.blob();
    const disposition = res.headers.get('content-disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/);
    const filename = match ? match[1] : `report-acquisti.${format}`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return filename;
  }
};
