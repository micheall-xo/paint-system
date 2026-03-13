export const canUseNotifications = () => {
  return typeof window !== 'undefined' && 'Notification' in window;
};

export const getNotificationPermission = () => {
  if (!canUseNotifications()) {
    return 'unsupported';
  }
  return Notification.permission;
};

export const requestNotificationPermission = async () => {
  if (!canUseNotifications()) {
    return 'unsupported';
  }
  return Notification.requestPermission();
};

export const showBrowserNotification = (title: string, options?: NotificationOptions) => {
  if (!canUseNotifications()) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }
  new Notification(title, options);
  return true;
};
