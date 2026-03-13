import * as React from 'react';
import api from '../services/api';
import { getRealtimeStreamUrl } from '../services/realtime';
import { useAuthStore } from '../store/authStore';

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  category: string;
  route: string | null;
  metadata: Record<string, unknown>;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

type NotificationPermissionState = NotificationPermission | 'unsupported';

interface NotificationContextValue {
  notifications: AppNotification[];
  unreadCount: number;
  isLoading: boolean;
  permission: NotificationPermissionState;
  pushSupported: boolean;
  pushEnabled: boolean;
  refresh: () => Promise<void>;
  enablePush: () => Promise<{ ok: boolean; reason?: string }>;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

const NotificationContext = React.createContext<NotificationContextValue | undefined>(undefined);

const getNotificationPermission = (): NotificationPermissionState => {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }

  return Notification.permission;
};

const canUsePush = () =>
  typeof window !== 'undefined' &&
  'Notification' in window &&
  'serviceWorker' in navigator &&
  'PushManager' in window;

const urlBase64ToUint8Array = (base64String: string) => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let index = 0; index < rawData.length; index += 1) {
    outputArray[index] = rawData.charCodeAt(index);
  }

  return outputArray;
};

const mapNotification = (record: any): AppNotification => ({
  id: record.id,
  title: record.title,
  message: record.message,
  category: record.category,
  route: record.route || null,
  metadata: record.metadata || {},
  isRead: Boolean(record.is_read),
  readAt: record.read_at || null,
  createdAt: record.created_at,
});

const upsertNotification = (notifications: AppNotification[], nextNotification: AppNotification) => {
  const deduped = notifications.filter((notification) => notification.id !== nextNotification.id);
  return [nextNotification, ...deduped].slice(0, 50);
};

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const accessToken = useAuthStore((state) => state.accessToken);
  const [notifications, setNotifications] = React.useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [isLoading, setIsLoading] = React.useState(false);
  const [permission, setPermission] = React.useState<NotificationPermissionState>(getNotificationPermission());
  const [pushSupported, setPushSupported] = React.useState(canUsePush());
  const [pushEnabled, setPushEnabled] = React.useState(false);
  const notificationsRef = React.useRef<AppNotification[]>([]);

  notificationsRef.current = notifications;

  const resetState = React.useCallback(() => {
    setNotifications((current) => (current.length === 0 ? current : []));
    setUnreadCount((current) => (current === 0 ? current : 0));
    setIsLoading((current) => (current ? false : current));
    setPermission((current) => {
      const next = getNotificationPermission();
      return current === next ? current : next;
    });
    setPushSupported((current) => {
      const next = canUsePush();
      return current === next ? current : next;
    });
    setPushEnabled((current) => (current ? false : current));
  }, []);

  const refresh = React.useCallback(async () => {
    if (!isAuthenticated) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const response = await api.get('/notifications', {
        params: {
          limit: 50,
        },
      });

      setNotifications((response.data.notifications || []).map(mapNotification));
      setUnreadCount(Number(response.data.unreadCount || 0));
    } catch (error) {
      console.error('Failed to load notifications', error);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  React.useEffect(() => {
    let cancelled = false;

    if (!hasHydrated) {
      return () => {
        cancelled = true;
      };
    }

    if (!isAuthenticated) {
      resetState();
      return () => {
        cancelled = true;
      };
    }

    const syncPushStatus = async () => {
      const supported = canUsePush();
      if (cancelled) {
        return;
      }

      setPushSupported((current) => (current === supported ? current : supported));
      setPermission((current) => {
        const next = getNotificationPermission();
        return current === next ? current : next;
      });

      if (!supported) {
        setPushEnabled((current) => (current ? false : current));
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      if (cancelled) {
        return;
      }
      const subscription = await registration.pushManager.getSubscription();
      if (cancelled) {
        return;
      }
      setPushEnabled((current) => {
        const next = Boolean(subscription);
        return current === next ? current : next;
      });
    };

    void refresh();
    void syncPushStatus();

    const intervalId = window.setInterval(() => {
      void refresh();
    }, 30000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [hasHydrated, isAuthenticated, refresh, resetState]);

  React.useEffect(() => {
    if (
      !hasHydrated ||
      !isAuthenticated ||
      !accessToken ||
      typeof window === 'undefined' ||
      typeof EventSource === 'undefined'
    ) {
      return;
    }

    const stream = new EventSource(getRealtimeStreamUrl(accessToken));

    const handleNotificationCreated = (event: MessageEvent<string>) => {
      try {
        const incoming = mapNotification(JSON.parse(event.data || '{}'));
        const alreadyExists = notificationsRef.current.some((notification) => notification.id === incoming.id);

        setNotifications((current) => upsertNotification(current, incoming));

        if (!incoming.isRead && !alreadyExists) {
          setUnreadCount((current) => current + 1);
        }
      } catch (error) {
        console.error('Failed to process realtime notification event', error);
      }
    };

    stream.addEventListener('notification.created', handleNotificationCreated as EventListener);

    return () => {
      stream.removeEventListener('notification.created', handleNotificationCreated as EventListener);
      stream.close();
    };
  }, [accessToken, hasHydrated, isAuthenticated]);

  const enablePush = async () => {
    const supported = canUsePush();
    setPushSupported(supported);

    if (!supported) {
      return { ok: false, reason: 'unsupported' };
    }

    const permissionResult = await Notification.requestPermission();
    setPermission(permissionResult);

    if (permissionResult !== 'granted') {
      return { ok: false, reason: 'permission_denied' };
    }

    const pushConfigResponse = await api.get('/notifications/push-config');
    const publicKey = pushConfigResponse.data?.publicKey;

    if (!publicKey) {
      setPushEnabled(false);
      return { ok: false, reason: 'push_not_configured' };
    }

    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    await api.post('/notifications/subscriptions', {
      subscription: subscription.toJSON(),
    });

    setPushEnabled(true);
    return { ok: true };
  };

  const markAsRead = async (notificationId: string) => {
    const target = notifications.find((notification) => notification.id === notificationId);
    if (target?.isRead) {
      return;
    }

    try {
      const response = await api.patch(`/notifications/${notificationId}/read`);
      const updated = mapNotification(response.data);
      setNotifications((current) =>
        current.map((notification) => (notification.id === notificationId ? updated : notification))
      );
      setUnreadCount((current) => Math.max(0, current - 1));
    } catch (error) {
      console.error('Failed to mark notification as read', error);
    }
  };

  const markAllAsRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((current) =>
        current.map((notification) => ({
          ...notification,
          isRead: true,
          readAt: notification.readAt || new Date().toISOString(),
        }))
      );
      setUnreadCount(0);
    } catch (error) {
      console.error('Failed to mark all notifications as read', error);
    }
  };

  const value = React.useMemo(
    () => ({
      notifications,
      unreadCount,
      isLoading,
      permission,
      pushSupported,
      pushEnabled,
      refresh,
      enablePush,
      markAsRead,
      markAllAsRead,
    }),
    [notifications, unreadCount, isLoading, permission, pushSupported, pushEnabled, refresh]
  );

  return (
    <NotificationContext.Provider
      value={value}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const context = React.useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within NotificationProvider');
  }
  return context;
};
