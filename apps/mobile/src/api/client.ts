import { sessionStorage } from '@/storage/session-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

export type ApiErrorShape = {
  code: string;
  message: string;
  details: unknown[];
  requestId?: string | undefined;
  httpStatus: number;
};

export class ApiError extends Error implements ApiErrorShape {
  code: string;
  details: unknown[];
  requestId: string | undefined;
  httpStatus: number;
  constructor(value: ApiErrorShape) {
    super(value.message);
    this.name = 'ApiError';
    this.code = value.code;
    this.details = value.details;
    this.requestId = value.requestId;
    this.httpStatus = value.httpStatus;
  }
}

type Tokens = { accessToken: string; refreshToken: string; tokenType: 'Bearer' };
const baseUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');
const timeout = Number(process.env.EXPO_PUBLIC_REQUEST_TIMEOUT_MS ?? 15000);
const clientHeaders = {
  'X-App-Platform': Platform.OS,
  'X-App-Version': Constants.expoConfig?.version ?? '0.0.0'
};
let accessToken: string | null = null;
let refreshPromise: Promise<boolean> | null = null;
let sessionExpired: (() => void) | null = null;

function requireBaseUrl() {
  if (!baseUrl)
    throw new ApiError({
      code: 'CONFIGURATION_ERROR',
      message: 'Configure EXPO_PUBLIC_API_URL.',
      details: [],
      httpStatus: 0
    });
  return baseUrl;
}

async function parseError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as {
    error?: { code?: string; message?: string; details?: unknown[]; requestId?: string };
  } | null;
  return new ApiError({
    code: body?.error?.code ?? (response.status === 0 ? 'NETWORK_ERROR' : 'INTERNAL_ERROR'),
    message: body?.error?.message ?? 'Não foi possível concluir a solicitação.',
    details: body?.error?.details ?? [],
    requestId: body?.error?.requestId,
    httpStatus: response.status
  });
}

async function refresh(): Promise<boolean> {
  const token = await sessionStorage.getRefreshToken();
  if (!token) return false;
  const response = await fetch(`${requireBaseUrl()}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...clientHeaders },
    body: JSON.stringify({ refreshToken: token })
  });
  if (!response.ok) {
    await sessionStorage.clear();
    accessToken = null;
    sessionExpired?.();
    return false;
  }
  const tokens = (await response.json()) as Tokens;
  accessToken = tokens.accessToken;
  await sessionStorage.setRefreshToken(tokens.refreshToken);
  return true;
}

async function ensureRefresh() {
  refreshPromise ??= refresh().finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

export const apiClient = {
  authenticatedDownload(path: string) {
    return {
      url: `${requireBaseUrl()}${path}`,
      headers: accessToken
        ? { ...clientHeaders, Authorization: `Bearer ${accessToken}` }
        : clientHeaders
    };
  },
  setSessionExpiredHandler(handler: (() => void) | null) {
    sessionExpired = handler;
  },
  setAccessToken(token: string | null) {
    accessToken = token;
  },
  async login(identifier: string, password: string): Promise<Tokens> {
    return this.request<Tokens>('/api/v1/auth/login', {
      method: 'POST',
      body: { identifier, password, deviceName: 'Helpdesk Mobile' },
      auth: false
    });
  },
  async request<T>(
    path: string,
    options: {
      method?: string;
      body?: unknown;
      headers?: Record<string, string>;
      auth?: boolean;
      signal?: AbortSignal;
      raw?: boolean;
      retryAuth?: boolean;
    } = {}
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...clientHeaders,
      ...options.headers
    };
    if (options.body !== undefined && !(options.body instanceof FormData))
      headers['Content-Type'] = 'application/json';
    if (accessToken && options.auth !== false) headers.Authorization = `Bearer ${accessToken}`;
    try {
      const requestBody =
        options.body === undefined
          ? undefined
          : options.body instanceof FormData
            ? options.body
            : JSON.stringify(options.body);
      const init: RequestInit = {
        method: options.method ?? 'GET',
        headers,
        signal: options.signal ?? controller.signal
      };
      if (requestBody !== undefined) init.body = requestBody;
      const response = await fetch(`${requireBaseUrl()}${path}`, init);
      if (response.status === 401 && options.auth !== false && options.retryAuth !== false) {
        if (await ensureRefresh())
          return this.request<T>(path, { ...options, retryAuth: false });
      }
      if (!response.ok) throw await parseError(response);
      if (options.raw) return response as T;
      if (response.status === 204) return undefined as T;
      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError({
        code:
          error instanceof Error && error.name === 'AbortError'
            ? 'REQUEST_TIMEOUT'
            : 'NETWORK_ERROR',
        message:
          error instanceof Error && error.name === 'AbortError'
            ? 'A solicitação demorou demais.'
            : 'Sem conexão com a API.',
        details: [],
        httpStatus: 0
      });
    } finally {
      clearTimeout(timer);
    }
  }
};
