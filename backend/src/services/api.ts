import axios from 'axios';

// Use correct path to API_URL and auth store for your project structure
import { API_URL } from './config'; // Update as needed
import { useAuthStore } from './store/authStore';
 // Update as needed

// Create an Axios instance
const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
});

// Attach access token to every request if available
api.interceptors.request.use((config) => {
  const accessToken = useAuthStore.getState().accessToken;
  if (accessToken && config.headers) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

// Refresh token logic on 401 errors
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Only try refresh if not already retried and it's a 401 from a secured endpoint
    if (
      error.response &&
      error.response.status === 401 &&
      !originalRequest._retry &&
      useAuthStore.getState().refreshToken
    ) {
      originalRequest._retry = true;
      try {
        const refreshToken = useAuthStore.getState().refreshToken;
        const res = await axios.post(
          `${API_URL}/auth/refresh`,
          { refreshToken },
          { withCredentials: true }
        );

        const nextAccess =
          res.data?.accessToken ?? res.data?.tokens?.accessToken;
        const nextRefresh =
          res.data?.refreshToken ?? res.data?.tokens?.refreshToken;

        if (!nextAccess || !nextRefresh) {
          throw new Error('Refresh did not return tokens');
        }

        useAuthStore.getState().setTokens(nextAccess, nextRefresh);

        // Retry the original request with new access token
        originalRequest.headers.Authorization = `Bearer ${nextAccess}`;
        return api(originalRequest);
      } catch (refreshErr) {
        // Optionally, handle logout or token clear here
        useAuthStore.getState().logout?.();
        return Promise.reject(refreshErr);
      }
    }
    return Promise.reject(error);
  }
);

export default api;
