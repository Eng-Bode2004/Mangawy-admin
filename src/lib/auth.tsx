import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ApiError, authApi, ipGate, session, type Me } from './api';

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

/**
 * Asks the backend whether this network may use the admin dashboard, before
 * anything is shown, and keeps listening: any admin call refused for the IP
 * switches to the blocked screen and signs this tab out.
 */
export function useIpGate() {
  const [state, setState] = useState<{ status: 'checking' | 'ok' | 'blocked'; ip: string | null }>({ status: 'checking', ip: null });

  const check = async () => {
    setState({ status: 'checking', ip: null });
    try {
      await authApi.access();
      ipGate.reset();
      setState({ status: 'ok', ip: null });
    } catch (e) {
      // Blocked: ipGate already knows (request() saw ADMIN_IP_NOT_ALLOWED).
      // An older backend without this check (404) or no connection: carry on as before.
      if (!(e instanceof ApiError && e.details?.reason === 'ADMIN_IP_NOT_ALLOWED')) setState({ status: 'ok', ip: null });
    }
  };

  useEffect(() => {
    const off = ipGate.subscribe((ip) => {
      if (ip === undefined) return;
      session.clear();
      setState({ status: 'blocked', ip });
    });
    void check();
    return () => {
      off();
    };
  }, []);

  return { ...state, recheck: check };
}
