const API_URL = import.meta.env.VITE_API_URL || '/api/v1';

const getApiBaseUrl = () => {
  if (typeof window === 'undefined') {
    return API_URL;
  }

  return API_URL.startsWith('http') ? API_URL : new URL(API_URL, window.location.origin).toString();
};

export const getRealtimeStreamUrl = (accessToken: string) => {
  const url = new URL('events/stream', `${getApiBaseUrl().replace(/\/+$/, '')}/`);
  url.searchParams.set('accessToken', accessToken);
  return url.toString();
};
