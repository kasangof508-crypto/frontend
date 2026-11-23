import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, getSession, saveSession, setLogoutHandler } from './api.js';

const LAST_ACTIVITY_KEY = 'safm_last_activity';
const SESSION_IDLE_LIMIT = 20 * 60 * 1000;

export const ROLES = {
  ADMIN: 'Farm Administrator', WORKER: 'Field Worker', VET: 'Veterinarian',
  OPERATOR: 'Machinery Operator', SYSADMIN: 'System Administrator',
};

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getSession()?.user ?? null);

  const logout = useCallback(async () => {
    const s = getSession();
    saveSession(null);
    localStorage.removeItem(LAST_ACTIVITY_KEY);
    setUser(null);
    if (s?.refreshToken) await api('/auth/logout', { method: 'POST', body: { refreshToken: s.refreshToken } }).catch(() => {});
  }, []);
  useEffect(() => { setLogoutHandler(() => setUser(null)); }, []);

  const login = async (email, password, selectedRole) => {
    const s = await api('/auth/login', { method: 'POST', body: { email, password, selectedRole } });
    if (!s || typeof s !== 'object' || !s.user || typeof s.user !== 'object' || !s.accessToken || !s.refreshToken) {
      throw new Error('The login API returned an invalid session. Check that VITE_API_URL points to the deployed backend API, then rebuild the frontend.');
    }
    saveSession(s);
    localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
    setUser(s.user);
    return s.user;
  };
  useEffect(() => {
    if (!user) return undefined;
    let lastWrite = 0;
    const lastActivity = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
    if (!lastActivity) localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));

    const checkExpired = () => {
      const last = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
      if (!last || Date.now() - last >= SESSION_IDLE_LIMIT) logout();
    };
    const recordActivity = () => {
      checkExpired();
      if (!getSession()) return;
      const now = Date.now();
      if (now - lastWrite >= 5000) {
        localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
        lastWrite = now;
      }
    };
    const onStorage = (event) => {
      if (event.key === 'safm_session' && !event.newValue) {
        saveSession(null);
        localStorage.removeItem(LAST_ACTIVITY_KEY);
        setUser(null);
      }
    };

    checkExpired();
    const timer = setInterval(checkExpired, 15000);
    window.addEventListener('pointerdown', recordActivity);
    window.addEventListener('pointermove', recordActivity);
    window.addEventListener('keydown', recordActivity);
    window.addEventListener('touchstart', recordActivity);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', checkExpired);
    return () => {
      clearInterval(timer);
      window.removeEventListener('pointerdown', recordActivity);
      window.removeEventListener('pointermove', recordActivity);
      window.removeEventListener('keydown', recordActivity);
      window.removeEventListener('touchstart', recordActivity);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', checkExpired);
    };
  }, [user, logout]);
  const is = (...roles) => !!user && roles.includes(user.role);
  return <Ctx.Provider value={{ user, login, logout, is }}>{children}</Ctx.Provider>;
}
