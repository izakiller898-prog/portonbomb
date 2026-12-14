import { supabase, isSupabaseFrontendConfigured } from './supabase';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';

function buildQueryString(params?: Record<string, any>): string {
  if (!params) return '';
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '' && value !== 'undefined' && value !== 'null') {
      clean[key] = String(value);
    }
  }
  const q = new URLSearchParams(clean).toString();
  return q ? `?${q}` : '';
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  let token: string | null = null;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    token = session?.access_token || null;
  } catch {
    // ignore
  }

  if (!token) {
    token = localStorage.getItem('demo_token') || 'demo-admin-token';
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const url = `${API_BASE_URL}/api/v1${endpoint}`;
  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let errorJson: any;
    try {
      errorJson = await response.json();
    } catch {
      throw new Error(`Error de red HTTP ${response.status}: ${response.statusText}`);
    }
    throw new Error(errorJson.message || `Error del servidor (${response.status})`);
  }

  return response.json();
}

export const api = {
  health: () => request<any>('/health'),

  dashboard: {
    getSummary: () => request<any>('/dashboard/summary'),
  },

  sites: {
    list: () => request<any[]>('/sites'),
    create: (data: any) => request<any>('/sites', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: any) => request<any>(`/sites/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  },

  gates: {
    list: (params?: { site_id?: string; status?: string; search?: string }) => {
      return request<any[]>(`/gates${buildQueryString(params)}`);
    },
    getById: (id: string) => request<any>(`/gates/${id}`),
    create: (data: any) => request<any>('/gates', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: any) => request<any>(`/gates/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => request<any>(`/gates/${id}`, { method: 'DELETE' }),
    updateThresholds: (id: string, data: any) => request<any>(`/gates/${id}/thresholds`, { method: 'PUT', body: JSON.stringify(data) }),
    assignTechnician: (id: string, data: any) => request<any>(`/gates/${id}/assignments`, { method: 'POST', body: JSON.stringify(data) }),
    unassignTechnician: (gateId: string, profileId: string) => request<any>(`/gates/${gateId}/assignments/${profileId}`, { method: 'DELETE' }),
  },

  devices: {
    list: () => request<any[]>('/devices'),
    create: (data: any) => request<any>('/devices', { method: 'POST', body: JSON.stringify(data) }),
    provision: (id: string) => request<any>(`/devices/${id}/provision`, { method: 'POST' }),
    install: (id: string, data: any) => request<any>(`/devices/${id}/install`, { method: 'POST', body: JSON.stringify(data) }),
  },

  alerts: {
    list: (params?: any) => {
      return request<{ data: any[]; pagination: any }>(`/alerts${buildQueryString(params)}`);
    },
    getById: (id: string) => request<any>(`/alerts/${id}`),
    acknowledge: (id: string, comment?: string) =>
      request<any>(`/alerts/${id}/acknowledge`, { method: 'POST', body: JSON.stringify({ comment }) }),
    resolve: (id: string, resolution_notes: string) =>
      request<any>(`/alerts/${id}/resolve`, { method: 'POST', body: JSON.stringify({ resolution_notes }) }),
  },

  telemetry: {
    list: (params?: { gate_id?: string; device_id?: string; limit?: number }) => {
      return request<{ data: any[]; total: number }>(`/telemetry${buildQueryString(params)}`);
    },
    getExportUrl: (params?: { gate_id?: string; start_date?: string; end_date?: string }) => {
      return `${API_BASE_URL}/api/v1/telemetry/export${buildQueryString(params)}`;
    },
  },

  workOrders: {
    list: () => request<any[]>('/work-orders'),
    create: (data: any) => request<any>('/work-orders', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: any) => request<any>(`/work-orders/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  },

  users: {
    list: () => request<any[]>('/users'),
    invite: (data: any) => request<any>('/users/invite', { method: 'POST', body: JSON.stringify(data) }),
    updateRole: (id: string, role: string) => request<any>(`/users/${id}/role`, { method: 'PUT', body: JSON.stringify({ role }) }),
    updateStatus: (id: string, is_active: boolean) => request<any>(`/users/${id}/status`, { method: 'PUT', body: JSON.stringify({ is_active }) }),
  },

  auditLogs: {
    list: (params?: any) => {
      return request<{ data: any[]; pagination: any }>(`/audit-logs${buildQueryString(params)}`);
    },
  },

  simulator: {
    send: (device_uid: string, scenario: string) =>
      request<any>('/simulator/send', {
        method: 'POST',
        body: JSON.stringify({ device_uid, scenario }),
      }),
  },
};
