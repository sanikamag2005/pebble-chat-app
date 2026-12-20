import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { io } from 'socket.io-client';
import { API_URL } from '../config';
import { api, setToken, setUnauthorizedHandler } from '../api';
import { registerPush } from '../push';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

// true if the saved JWT is already expired (tokens last 7 days)
function isExpired(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return !payload.exp || payload.exp * 1000 < Date.now();
  } catch { return true; }
}

export function AuthProvider({ children }) {
  const [token, setTok] = useState(null);
  const [user, setUser] = useState(null);
  const [socket, setSocket] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(async () => {
    setToken(null); setTok(null); setUser(null);
    await SecureStore.deleteItemAsync('token').catch(() => {});
    await SecureStore.deleteItemAsync('user').catch(() => {});
  }, []);

  // if the server rejects our saved login, go back to the login screen
  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  // restore saved session
  useEffect(() => {
    (async () => {
      try {
        const t = await SecureStore.getItemAsync('token');
        const u = await SecureStore.getItemAsync('user');
        if (t && u && !isExpired(t)) { setToken(t); setTok(t); setUser(JSON.parse(u)); }
        else if (t || u) await clearSession(); // expired or broken saved login
      } catch { /* start logged out */ }
      setLoading(false);
    })();
  }, [clearSession]);

  // connect the socket with the JWT whenever we are logged in
  useEffect(() => {
    if (!token) return;
    registerPush();
    const s = io(API_URL, { auth: { token }, transports: ['websocket'] });
    s.on('connect_error', (e) => { if (e.message === 'unauthorized') clearSession(); });
    setSocket(s);
    return () => { s.disconnect(); setSocket(null); };
  }, [token, clearSession]);

  const save = async (data) => {
    await SecureStore.setItemAsync('token', data.token);
    await SecureStore.setItemAsync('user', JSON.stringify(data.user));
    setToken(data.token); setTok(data.token); setUser(data.user);
  };

  const login = async (email, password) =>
    save(await api('/auth/login', { method: 'POST', body: { email, password } }));
  const register = async (name, email, password) =>
    save(await api('/auth/register', { method: 'POST', body: { name, email, password } }));
  const logout = async () => {
    await api('/users/push-token', { method: 'PUT', body: { token: null } }).catch(() => {});
    await clearSession();
  };

  return <Ctx.Provider value={{ token, user, socket, loading, login, register, logout }}>{children}</Ctx.Provider>;
}
