// GoArts AI - Auth Provider Component
import { useState, useEffect, useCallback } from 'react';
import { AuthContext } from './authContextCore';
import { authAPI } from '../lib/api';

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Load user strictly from tab-isolated sessionStorage (never leak Admin/User sessions across tabs or links)
  useEffect(() => {
    // Purge any legacy shared localStorage auth keys so opening a link never auto-logs into another account
    try {
      localStorage.removeItem('goarts_token');
      localStorage.removeItem('goarts_user');
      localStorage.removeItem('goarts_workspace_id');
    } catch {}

    const token = sessionStorage.getItem('goarts_token');
    const savedUser = sessionStorage.getItem('goarts_user');

    if (token && savedUser) {
      try {
        const parsed = JSON.parse(savedUser);
        setUser(parsed);

        // Verify token is still valid with backend
        authAPI.me()
          .then(({ data }) => {
            setUser(data.user);
            sessionStorage.setItem('goarts_user', JSON.stringify(data.user));
          })
          .catch(() => {
            sessionStorage.removeItem('goarts_token');
            sessionStorage.removeItem('goarts_user');
            sessionStorage.removeItem('goarts_workspace_id');
            setUser(null);
          })
          .finally(() => setLoading(false));
      } catch {
        sessionStorage.removeItem('goarts_token');
        sessionStorage.removeItem('goarts_user');
        sessionStorage.removeItem('goarts_workspace_id');
        setUser(null);
        setLoading(false);
      }
    } else {
      setLoading(false);
    }
  }, []);

  const login = useCallback(async (email, password) => {
    const { data } = await authAPI.login({ email, password });
    // Strict tab-isolated storage: opening the app link in another tab always requires explicit Sign In
    sessionStorage.removeItem('goarts_workspace_id');
    sessionStorage.setItem('goarts_token', data.token);
    sessionStorage.setItem('goarts_user', JSON.stringify(data.user));
    if (data.user?.defaultOrgId) {
      sessionStorage.setItem('goarts_workspace_id', data.user.defaultOrgId);
    }
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (formData) => {
    const { data } = await authAPI.register(formData);
    sessionStorage.removeItem('goarts_workspace_id');
    sessionStorage.setItem('goarts_token', data.token);
    sessionStorage.setItem('goarts_user', JSON.stringify(data.user));
    if (data.user?.defaultOrgId) {
      sessionStorage.setItem('goarts_workspace_id', data.user.defaultOrgId);
    }
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    sessionStorage.removeItem('goarts_token');
    sessionStorage.removeItem('goarts_user');
    sessionStorage.removeItem('goarts_workspace_id');
    try {
      localStorage.removeItem('goarts_token');
      localStorage.removeItem('goarts_user');
      localStorage.removeItem('goarts_workspace_id');
    } catch {}
    setUser(null);
  }, []);

  const updateUser = useCallback((updatedUser) => {
    setUser(updatedUser);
    sessionStorage.setItem('goarts_user', JSON.stringify(updatedUser));
  }, []);

  // An admin can approve an ID at any moment, so pick up the change without a new sign-in
  const refreshUser = useCallback(async () => {
    const token = sessionStorage.getItem('goarts_token');
    if (!token) return;
    try {
      const { data } = await authAPI.me();
      if (sessionStorage.getItem('goarts_token') !== token) return;
      const next = JSON.stringify(data.user);
      if (next === sessionStorage.getItem('goarts_user')) return;
      sessionStorage.setItem('goarts_user', next);
      setUser(data.user);
    } catch { /* a 401 signs the person out in the API client, and anything else can wait */ }
  }, []);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return undefined;
    const refreshIfVisible = () => { if (!document.hidden) refreshUser(); };
    const timer = setInterval(refreshIfVisible, 10000);
    document.addEventListener('visibilitychange', refreshIfVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refreshIfVisible); };
  }, [userId, refreshUser]);

  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  const isManager = user?.role === 'manager';
  const isArtist = user?.role === 'artist';
  const isCustomer = user?.role === 'customer';

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateUser, refreshUser, isAdmin, isManager, isArtist, isCustomer }}>
      {children}
    </AuthContext.Provider>
  );
};
