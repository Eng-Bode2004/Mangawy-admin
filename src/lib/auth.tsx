import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { session, type Me } from './api';

interface AuthState {
  me: Me | null;
  ready: boolean;
  can: (permission: string) => boolean;
  signOut: () => Promise<void>;
  refreshMe: (me: Me) => void;
}

const Ctx = createContext<AuthState>({ me: null, ready: false, can: () => false, signOut: async () => {}, refreshMe: () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(session.me);
  const [ready, setReady] = useState(!session.hasStoredSession());

  useEffect(() => {
    const off = session.subscribe(setMe);
    if (session.hasStoredSession() && !session.me) session.restore().finally(() => setReady(true));
    return () => {
      off();
    };
  }, []);

  const value: AuthState = {
    me,
    ready,
    can: (p) => !!me?.permissions.includes(p),
    signOut: () => session.signOut(),
    refreshMe: (m) => {
      session.me = m;
      setMe(m);
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
