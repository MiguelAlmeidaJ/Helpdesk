import { apiClient } from '@/api/client';
import { sessionStorage } from '@/storage/session-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren
} from 'react';

export type CurrentUser = {
  id: number;
  name: string;
  login: string;
  email?: string | null;
  type: number;
  function: number;
};
type Me = {
  user: CurrentUser;
  clientIds: number[];
  permissions: string[];
  features: { dashboard: boolean; atendimentos: boolean; rd: boolean; access?: boolean };
  authorizationVersion?: 'legacy' | 'v2';
};
type AuthValue = {
  user: CurrentUser | null;
  me: Me | null;
  ready: boolean;
  error: string | null;
  signIn: (identifier: string, password: string) => Promise<void>;
  restore: () => Promise<void>;
  signOut: (all?: boolean) => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clear = useCallback(() => {
    apiClient.setAccessToken(null);
    setMe(null);
  }, []);

  const loadMe = useCallback(async () => {
    const value = await apiClient.request<Me>('/api/v1/auth/me');
    setMe(value);
    setError(null);
  }, []);

  const restore = useCallback(async () => {
    setReady(false);
    try {
      const refreshToken = await sessionStorage.getRefreshToken();
      if (!refreshToken) return;
      const tokens = await apiClient.request<{
        accessToken: string;
        refreshToken: string;
        tokenType: 'Bearer';
      }>('/api/v1/auth/refresh', {
        method: 'POST',
        auth: false,
        body: { refreshToken }
      });
      apiClient.setAccessToken(tokens.accessToken);
      await sessionStorage.setRefreshToken(tokens.refreshToken);
      await loadMe();
    } catch (caught) {
      await sessionStorage.clear();
      clear();
      setError(
        caught instanceof Error ? caught.message : 'Não foi possível restaurar a sessão.'
      );
    } finally {
      setReady(true);
    }
  }, [clear, loadMe]);

  useEffect(() => {
    apiClient.setSessionExpiredHandler(clear);
    void restore();
    return () => apiClient.setSessionExpiredHandler(null);
  }, [clear, restore]);

  const value = useMemo<AuthValue>(
    () => ({
      user: me?.user ?? null,
      me,
      ready,
      error,
      restore,
      signIn: async (identifier, password) => {
        const tokens = await apiClient.login(identifier, password);
        apiClient.setAccessToken(tokens.accessToken);
        await sessionStorage.setRefreshToken(tokens.refreshToken);
        await loadMe();
      },
      signOut: async (all = false) => {
        try {
          await apiClient.request(all ? '/api/v1/auth/logout-all' : '/api/v1/auth/logout', {
            method: 'POST'
          });
        } finally {
          await sessionStorage.clear();
          clear();
        }
      }
    }),
    [clear, error, loadMe, me, ready, restore]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
