import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:3000/api/v1';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

const OFFLINE_QUEUE_KEY = 'offlineSyncQueue';

type OfflineEvent = {
  eventType: string;
  payload: Record<string, any>;
  occurredAt: string;
};

const getQueue = async (): Promise<OfflineEvent[]> => {
  const raw = await AsyncStorage.getItem(OFFLINE_QUEUE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const setQueue = async (items: OfflineEvent[]) => {
  await AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
};

const shouldQueueRequest = (config: any) => {
  const method = String(config?.method || '').toLowerCase();
  const queueableMethods = ['post', 'put', 'patch', 'delete'];
  const url = String(config?.url || '');
  return queueableMethods.includes(method) && !url.includes('/sync/offline/actions');
};

const toEventType = (config: any) => {
  const method = String(config?.method || 'post').toUpperCase();
  const path = String(config?.url || '/unknown');
  return `${method} ${path}`;
};

const queueOfflineEvent = async (config: any) => {
  let payload: Record<string, any> = {};
  if (config?.data) {
    if (typeof config.data === 'string') {
      try {
        payload = JSON.parse(config.data);
      } catch {
        payload = { raw: config.data };
      }
    } else {
      payload = config.data;
    }
  }

  const queue = await getQueue();
  queue.push({
    eventType: toEventType(config),
    payload,
    occurredAt: new Date().toISOString(),
  });
  await setQueue(queue);
};

export const flushOfflineQueue = async () => {
  const queue = await getQueue();
  if (queue.length === 0) return { syncedCount: 0 };
  const response = await api.post('/sync/offline/actions', { events: queue });
  await setQueue([]);
  return response.data;
};

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('accessToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  async (response) => {
    try {
      if (!String(response?.config?.url || '').includes('/sync/offline/actions')) {
        await flushOfflineQueue();
      }
    } catch {
      // Keep regular flow if sync flush fails.
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config as (typeof error.config & { _retry?: boolean });
    if (error.response?.status === 401 && !originalRequest?._retry) {
      originalRequest._retry = true;
      const refreshToken = await AsyncStorage.getItem('refreshToken');
      if (refreshToken) {
        try {
          const response = await axios.post(`${API_URL}/auth/refresh`, {
            refreshToken,
          });
          await AsyncStorage.setItem('accessToken', response.data.accessToken);
          await AsyncStorage.setItem('refreshToken', response.data.refreshToken);
          originalRequest.headers.Authorization = `Bearer ${response.data.accessToken}`;
          return api.request(originalRequest);
        } catch {
          await AsyncStorage.multiRemove(['accessToken', 'refreshToken', 'user']);
        }
      }
    }

    if (!error.response && shouldQueueRequest(originalRequest)) {
      await queueOfflineEvent(originalRequest);
      return Promise.resolve({
        data: { queuedOffline: true, message: 'Action saved offline and will sync automatically.' },
        status: 202,
        statusText: 'Accepted',
        headers: {},
        config: originalRequest,
      } as any);
    }

    return Promise.reject(error);
  }
);

export default api;
