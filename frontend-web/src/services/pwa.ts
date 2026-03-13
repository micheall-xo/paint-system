const isLocalDevelopment = () => {
  if (typeof window === 'undefined') {
    return false;
  }

  const hostname = window.location.hostname;
  return import.meta.env.DEV || hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
};

const clearServiceWorkerCaches = async () => {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return;
  }

  const cacheKeys = await window.caches.keys();
  await Promise.all(cacheKeys.map((cacheKey) => window.caches.delete(cacheKey)));
};

export const registerAppServiceWorker = async () => {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    if (isLocalDevelopment()) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
      await clearServiceWorkerCaches();
      return null;
    }

    const registration = await navigator.serviceWorker.register('/service-worker.js', {
      updateViaCache: 'none',
    });
    void registration.update();
    return registration;
  } catch (error) {
    console.error('Failed to register service worker', error);
    return null;
  }
};
