import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, use, useCallback, useEffect, useMemo, type ReactNode } from 'react';
import { api, setUnauthorizedHandler, storedToken, storeToken } from './api';
import type { Organization, Session, User } from './types';

interface AuthState {
  user: User | null;
  organization: Organization | null;
  platform: boolean;
  loading: boolean;
  signIn(session: Session): void;
  signOut(): void;
  can(...roles: User['role'][]): boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => api<Omit<Session, 'token'>>('/v1/auth/me'),
    enabled: Boolean(storedToken()),
    retry: false,
    staleTime: 60_000,
  });

  const signOut = useCallback(() => {
    storeToken(null);
    queryClient.clear();
    queryClient.setQueryData(['me'], null);
  }, [queryClient]);

  useEffect(() => {
    setUnauthorizedHandler(signOut);
    return () => setUnauthorizedHandler(null);
  }, [signOut]);

  const value = useMemo<AuthState>(() => {
    const data = storedToken() ? me.data : null;
    return {
      user: data?.user ?? null,
      organization: data?.organization ?? null,
      platform: data?.platform ?? false,
      loading: Boolean(storedToken()) && me.isPending,
      signIn(session) {
        storeToken(session.token);
        queryClient.setQueryData(['me'], {
          user: session.user,
          organization: session.organization,
          platform: session.platform,
        });
      },
      signOut,
      can: (...roles) => Boolean(data?.user && roles.includes(data.user.role)),
    };
  }, [me.data, me.isPending, queryClient, signOut]);

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthState {
  const context = use(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
