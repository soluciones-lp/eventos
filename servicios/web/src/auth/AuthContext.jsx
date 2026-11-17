import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/index.js';
import { getToken, setToken } from '../api/client.js';
import { userFromToken } from '../utils/jwt.js';

const AuthContext = createContext(null);

/** Pantalla de inicio según el rol después de iniciar sesión. */
export const homeFor = (role) => ({ organizador: '/organizador', portero: '/porteria' })[role] || '/';

export function AuthProvider({ children }) {
  const [token, setTokenState] = useState(() => {
    const t = getToken();
    return userFromToken(t) ? t : null; // descarta un token vencido guardado
  });

  const user = useMemo(() => userFromToken(token), [token]);

  const saveToken = useCallback((t) => {
    setToken(t);
    setTokenState(t);
  }, []);

  // client.js avisa con este evento cuando un servicio responde 401.
  useEffect(() => {
    const onExpired = () => setTokenState(null);
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, []);

  const login = useCallback(async (email, password) => {
    const { token: t } = await authApi.login(email, password);
    saveToken(t);
    return userFromToken(t);
  }, [saveToken]);

  const register = useCallback(async (data) => {
    const { token: t } = await authApi.register(data);
    saveToken(t);
    return userFromToken(t);
  }, [saveToken]);

  const logout = useCallback(() => saveToken(null), [saveToken]);

  const value = useMemo(() => ({ user, login, register, logout }), [user, login, register, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** user = { sub, name, email, role } | null */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return ctx;
}
