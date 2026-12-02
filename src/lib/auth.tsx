import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { api, ApiError } from './api';
import { clearSession, getSession, saveSession, type AuthSession } from './storage';

interface AuthCtxValue {
  ready: boolean;
  session: AuthSession | null;
  geminiConfigured: boolean | null;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshAuth: () => Promise<void>;
}

const AuthCtx = createContext<AuthCtxValue>({
  ready: false,
  session: null,
  geminiConfigured: null,
  signIn: async () => {},
  signOut: async () => {},
  refreshAuth: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);

  const verifyWithServer = useCallback(async (s: AuthSession) => {
    try {
      const me = await api.me(s.token);
      setGeminiConfigured(me.gemini_configured);
      if (me.expires_at && me.expires_at !== s.expires_at) {
        const updated = { ...s, expires_at: me.expires_at };
        setSession(updated);
        await saveSession(updated);
      }
    } catch (e) {
      // 仅在服务端明确返回 401（会话失效）时踢回登录页；断网时保留本地 30 天缓存身份
      if (e instanceof ApiError && e.status === 401) {
        await clearSession();
        setSession(null);
        setGeminiConfigured(null);
      }
    }
  }, []);

  useEffect(() => {
    let alive = true;
    getSession().then((saved) => {
      if (!alive) return;
      setSession(saved);
      setReady(true);
      if (saved) verifyWithServer(saved);
    });
    return () => {
      alive = false;
    };
  }, [verifyWithServer]);

  const signIn = useCallback(async (username: string, password: string) => {
    const res = await api.login(username.trim(), password);
    const next: AuthSession = {
      token: res.token,
      username: res.username,
      expires_at: res.expires_at,
    };
    await saveSession(next);
    setSession(next);
    verifyWithServer(next);
  }, [verifyWithServer]);

  const signOut = useCallback(async () => {
    if (session?.token) {
      api.logout(session.token).catch(() => {});
    }
    await clearSession();
    setSession(null);
    setGeminiConfigured(null);
  }, [session]);

  const refreshAuth = useCallback(async () => {
    if (session) await verifyWithServer(session);
  }, [session, verifyWithServer]);

  return (
    <AuthCtx.Provider value={{ ready, session, geminiConfigured, signIn, signOut, refreshAuth }}>
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  return useContext(AuthCtx);
}
