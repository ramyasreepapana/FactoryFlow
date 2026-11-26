import React, { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';
import { getOfflineOrders, deleteOfflineOrder } from '../services/offlineDb';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('ff_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('ff_token'));
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);

  // Monitor network connectivity & auto-sync offline orders
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncOfflineQueue();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    updatePendingCount();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [token]);

  async function updatePendingCount() {
    try {
      const orders = await getOfflineOrders();
      setPendingSyncCount(orders.length);
    } catch {
      // IndexedDB fallback
    }
  }

  async function syncOfflineQueue() {
    if (!token) return;
    try {
      const orders = await getOfflineOrders();
      if (orders.length === 0) return;

      const payload = orders.map((o) => ({
        customerId: o.customerId,
        orderDate: o.orderDate,
        clientSubmissionId: o.clientSubmissionId,
        items: o.items,
        notes: o.notes,
        isOfflineSync: true,
      }));

      const res = await api.post('/orders/sync', { orders: payload });
      if (res.success) {
        for (const synced of [...res.data.synced, ...res.data.duplicates]) {
          if (synced.clientSubmissionId) {
            await deleteOfflineOrder(synced.clientSubmissionId);
          }
        }
        await updatePendingCount();
      }
    } catch (err) {
      console.warn('Auto-sync failed, will retry when network stabilizes:', err);
    }
  }

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    if (res.success && res.data.token) {
      localStorage.setItem('ff_token', res.data.token);
      localStorage.setItem('ff_user', JSON.stringify(res.data.user));
      setToken(res.data.token);
      setUser(res.data.user);
      syncOfflineQueue();
      return res.data.user;
    }
  };

  const logout = () => {
    localStorage.removeItem('ff_token');
    localStorage.removeItem('ff_user');
    setToken(null);
    setUser(null);
    window.location.href = '/login';
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        login,
        logout,
        isAuthenticated: Boolean(token && user),
        isOnline,
        pendingSyncCount,
        updatePendingCount,
        syncOfflineQueue,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
