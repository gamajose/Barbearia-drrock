import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getStoredToken, setStoredToken } from '../lib/api';

export interface ShopSummary {
  id: string;
  name: string;
  slug: string;
  color: string;
  address: string;
  phone: string;
  active: number;
}

export interface UserSession {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'MANAGER' | 'BARBER';
  shopIds: string[];
}

export interface AppNotification {
  id: string;
  user_id: string | null;
  shop_id: string | null;
  appointment_id: string | null;
  type: string;
  title: string;
  message: string;
  read: number;
  created_at: string;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface AuthContextValue {
  loading: boolean;
  setupCompleted: boolean;
  businessName: string;
  user: UserSession | null;
  shops: ShopSummary[];
  selectedShopId: string; // 'ALL' or shop.id
  setSelectedShopId: (id: string) => void;
  notifications: AppNotification[];
  unreadCount: number;
  realtimeTick: number;
  canInstallPwa: boolean;
  installPwa: () => Promise<void>;
  refreshSession: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  markAllNotificationsRead: () => Promise<void>;
  toast: { title: string; message: string; type?: string } | null;
  showToast: (title: string, message: string, type?: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [setupCompleted, setSetupCompleted] = useState(true);
  const [businessName, setBusinessName] = useState('Barbearia Dr. Rock');
  const [user, setUser] = useState<UserSession | null>(null);
  const [shops, setShops] = useState<ShopSummary[]>([]);
  const [selectedShopId, setSelectedShopId] = useState<string>('ALL');
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [realtimeTick, setRealtimeTick] = useState(0);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [toast, setToast] = useState<{ title: string; message: string; type?: string } | null>(null);

  const showToast = useCallback((title: string, message: string, type = 'info') => {
    setToast({ title, message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Listen for PWA install prompt on Android/Desktop browsers
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const installPwa = useCallback(async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  }, [deferredPrompt]);

  const loadNotifications = useCallback(async () => {
    try {
      const list = await api<AppNotification[]>('/api/notifications');
      setNotifications(list);
    } catch {
      // ignore
    }
  }, []);

  const refreshSession = useCallback(async () => {
    setLoading(true);
    try {
      const status = await api<{ setupCompleted: boolean; businessName: string }>('/api/setup/status', {
        auth: false,
      });
      setSetupCompleted(status.setupCompleted);
      setBusinessName(status.businessName || 'Barbearia Dr. Rock');

      if (!status.setupCompleted) {
        setUser(null);
        setLoading(false);
        return;
      }

      const token = getStoredToken();
      if (!token) {
        setUser(null);
        setLoading(false);
        return;
      }

      const me = await api<{
        user: UserSession;
        shops: ShopSummary[];
        businessName: string;
      }>('/api/auth/me');
      setUser(me.user);
      setShops(me.shops || []);
      setBusinessName(me.businessName || status.businessName);
      if (me.user.role !== 'ADMIN' && me.shops.length === 1) {
        setSelectedShopId(me.shops[0].id);
      }
      await loadNotifications();
    } catch {
      setStoredToken('');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [loadNotifications]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  // Real-time SSE connection for instant cross-device sync (PC + Web + Mobile)
  useEffect(() => {
    if (!user) return;
    const token = getStoredToken();
    if (!token) return;

    const es = new EventSource(`/api/notifications/stream?token=${encodeURIComponent(token)}`);

    es.addEventListener('notification:new', (evt) => {
      try {
        const ntf = JSON.parse((evt as MessageEvent).data) as AppNotification;
        setNotifications((prev) => [ntf, ...prev.slice(0, 59)]);
        showToast(ntf.title, ntf.message, ntf.type);
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification(ntf.title, { body: ntf.message, icon: '/icon.svg' });
        }
      } catch {
        // ignore
      }
    });

    es.addEventListener('appointments:changed', () => {
      setRealtimeTick((n) => n + 1);
    });

    return () => es.close();
  }, [user, showToast]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api<{ token: string; user: UserSession; businessName: string }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
        auth: false,
      });
      setStoredToken(res.token);
      setBusinessName(res.businessName);
      await refreshSession();
    },
    [refreshSession]
  );

  const logout = useCallback(() => {
    setStoredToken('');
    setUser(null);
    setShops([]);
    setNotifications([]);
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    await api('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: 1 })));
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <AuthContext.Provider
      value={{
        loading,
        setupCompleted,
        businessName,
        user,
        shops,
        selectedShopId,
        setSelectedShopId,
        notifications,
        unreadCount,
        realtimeTick,
        canInstallPwa: Boolean(deferredPrompt),
        installPwa,
        refreshSession,
        login,
        logout,
        markAllNotificationsRead,
        toast,
        showToast,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
