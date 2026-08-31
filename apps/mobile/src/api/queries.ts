import type { components } from './generated/schema';
import { apiClient } from './client';

export type Atendimento = Omit<components['schemas']['Atendimento'], 'allowedActions'> & {
  technician?: components['schemas']['Lookup'] | null;
  category?: components['schemas']['Lookup'] | null;
  subcategory?: components['schemas']['Lookup'] | null;
  item?: components['schemas']['Lookup'] | null;
  recurrent?: boolean;
  allowedActions?: string[];
  feedbackUrl?: string | null;
};
export type Lookup = components['schemas']['Lookup'];
export type LookupPage = {
  data: Lookup[];
  pagination: { page: number; limit: number; hasMore: boolean };
};
export type AttendanceMetadata = {
  types: { code: number; key: string; label: string }[];
  levels: { code: number; label: string }[];
  priorities: { code: number; label: string }[];
  serviceModes: { code: number; label: string }[];
  recurrenceIntervals: { code: number; label: string }[];
};
export type RankingItem = components['schemas']['RankingItem'];
export type DashboardData = {
  period: { start: string; end: string; label: string };
  monthly: Record<'ti' | 'devops' | 'marketing' | 'qa', RankingItem[]>;
  quarterly: {
    period: { label: string };
    ti: RankingItem[];
    devops: RankingItem[];
    marketing: RankingItem[];
    qa: RankingItem[];
  };
};
export type AttendancePage = {
  data: Atendimento[];
  pagination: {
    page: number;
    limit: number;
    hasMore: boolean;
  };
};
export type HistoryPage = {
  data: {
    id: number;
    type: { code: number; key: string; label: string };
    author?: { name: string } | null;
    description: string;
    occurredAt: string;
  }[];
  nextCursor?: number | null;
};
export type Attachment = {
  id: string;
  source: 'document' | 'image';
  originalName: string;
  mimeType?: string | null;
  size?: number | null;
  createdAt?: string | null;
};

export type AccessPermission = {
  id: number;
  slug: string;
  name: string;
  module: string;
  permissionGroup: string;
  description?: string | null;
};
export type AccessRole = {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  isSystem: boolean;
  active: boolean;
  userCount: number;
  permissions: string[];
};
export type AccessUser = {
  id: number;
  legacyUserId: number;
  name: string;
  login: string;
  email?: string | null;
  active: boolean;
  roles: string[];
};
export type AccessUserDetail = Omit<AccessUser, 'roles'> & {
  roles: { id: number; name: string; slug: string }[];
  overrides: { permission: string; effect: 'ALLOW' | 'DENY' }[];
  effectivePermissions: string[];
  origins: {
    permission: string;
    allowed: boolean;
    source: 'ALLOW' | 'DENY' | 'ROLE' | 'NONE';
    roles: string[];
  }[];
};
export type AccessAudit = {
  id: number;
  action: string;
  targetType: string;
  targetId: string;
  oldValue?: unknown;
  newValue?: unknown;
  createdAt: string;
  actorId?: number | null;
  actorName?: string | null;
};

export type RdExpense = {
  id: number;
  remarks: string;
  amount: number;
  client: Lookup | null;
  category: Lookup;
  pix: string | null;
  pixType: Lookup | null;
  status: { code: number; label: string };
  createdAt: string;
  updatedAt?: string | null;
  attachments: { id: number; name: string; downloadPath: string }[];
  allowedActions: ('edit' | 'delete' | 'attach' | 'duplicate')[];
};

export type RdPage = {
  data: RdExpense[];
  period: { start: string; end: string };
  pagination: { page: number; limit: number; hasMore: boolean };
};

export type RdSummary = {
  period: { start: string; end: string };
  awaiting: number;
  approved: number;
  rejected: number;
  received: number;
};

export type RdMetadata = {
  categories: Lookup[];
  pixTypes: Lookup[];
  defaults: { pix: string | null; pixTypeId: number | null };
};

export const endpoints = {
  dashboard: (params = '') => apiClient.request<DashboardData>(`/api/v1/dashboard${params}`),
  attendances: (params: URLSearchParams) =>
    apiClient.request<AttendancePage>(`/api/v1/atendimentos?${params.toString()}`),
  attendance: (id: number) => apiClient.request<Atendimento>(`/api/v1/atendimentos/${id}`),
  history: (id: number, cursor?: number) =>
    apiClient.request<HistoryPage>(
      `/api/v1/atendimentos/${id}/historico?limit=20${cursor ? `&cursor=${cursor}` : ''}`
    ),
  attachments: (id: number) =>
    apiClient.request<{ data: Attachment[] }>(`/api/v1/atendimentos/${id}/anexos`),
  metadata: () => apiClient.request<AttendanceMetadata>('/api/v1/atendimentos/metadados'),
  rd: (params: URLSearchParams) => apiClient.request<RdPage>(`/api/v1/rd?${params.toString()}`),
  rdExpense: (id: number) => apiClient.request<RdExpense>(`/api/v1/rd/${id}`),
  rdSummary: (start: string, end: string) =>
    apiClient.request<RdSummary>(`/api/v1/rd/resumo?start=${start}&end=${end}`),
  rdMetadata: () => apiClient.request<RdMetadata>('/api/v1/rd/metadata'),
  lookups: (path: string, q = '', page = 1) => {
    const separator = path.includes('?') ? '&' : '?';
    const params = new URLSearchParams({ q, page: String(page), limit: '50' });
    return apiClient.request<LookupPage>(`${path}${separator}${params.toString()}`);
  },
  accessPermissions: () =>
    apiClient.request<{ data: AccessPermission[] }>('/api/v1/access/permissions'),
  accessRoles: () => apiClient.request<{ data: AccessRole[] }>('/api/v1/access/roles'),
  accessUsers: (q = '') =>
    apiClient.request<{ data: AccessUser[] }>(`/api/v1/access/users?q=${encodeURIComponent(q)}`),
  accessUser: (id: number) => apiClient.request<AccessUserDetail>(`/api/v1/access/users/${id}`),
  accessAudit: () =>
    apiClient.request<{ data: AccessAudit[]; nextCursor?: number | null }>('/api/v1/access/audit')
};
