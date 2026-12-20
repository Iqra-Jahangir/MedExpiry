import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api';
import { setUnauthorizedHandler, tokenStore } from '../api/client';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  const logout = useCallback(() => { tokenStore.clear(); setUser(null); }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!tokenStore.get()) { setReady(true); return; }
    authApi.me().then(setUser).catch(() => tokenStore.clear()).finally(() => setReady(true));
  }, [logout]);

  const value = useMemo(() => ({
    user, ready, isAdmin: user?.role === 'ADMIN', logout, setUser,
    async login(body) { const r = await authApi.login(body); tokenStore.set(r.accessToken); setUser(r.user); },
    async register(body) { const r = await authApi.register(body); tokenStore.set(r.accessToken); setUser(r.user); },
  }), [user, ready, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
