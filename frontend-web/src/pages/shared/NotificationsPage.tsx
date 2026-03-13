import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import {
  CheckCircleOutline as CheckCircleOutlineIcon,
  NotificationsActive as NotificationsActiveIcon,
  NotificationsOff as NotificationsOffIcon,
  Download as DownloadIcon,
} from '@mui/icons-material';
import { useNotifications } from '../../contexts/NotificationContext';
import { usePwa } from '../../contexts/PwaContext';

const categoryLabels: Record<string, string> = {
  general: 'General',
  task: 'Task',
  order: 'Order',
  payment: 'Payment',
  batch: 'Batch',
  quality: 'Quality',
  message: 'Message',
  delivery: 'Delivery',
};

const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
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
  } = useNotifications();
  const { canInstall, installApp } = usePwa();
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  const handleEnablePush = async () => {
    const result = await enablePush();
    if (result.ok) {
      setStatusMessage('Browser notifications are enabled for this account on this device.');
      return;
    }

    if (result.reason === 'push_not_configured') {
      setStatusMessage('Push delivery is not configured on the server yet.');
      return;
    }

    if (result.reason === 'permission_denied') {
      setStatusMessage('Notification permission is blocked in the browser settings.');
      return;
    }

    setStatusMessage('This browser does not support push notifications.');
  };

  const handleInstall = async () => {
    const installed = await installApp();
    if (installed) {
      setStatusMessage('The app was installed on this device.');
    }
  };

  const handleOpenNotification = async (notificationId: string, route: string | null) => {
    await markAsRead(notificationId);
    if (route) {
      navigate(route);
    }
  };

  return (
    <Box>
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', md: 'center' }}
        spacing={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="h4" gutterBottom>
            Notifications
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Account-specific alerts, order updates, task changes, payment events, and direct messages.
          </Typography>
        </Box>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <Button variant="outlined" onClick={refresh}>
            Refresh
          </Button>
          <Button variant="contained" onClick={markAllAsRead} disabled={unreadCount === 0}>
            Mark all read
          </Button>
        </Stack>
      </Stack>

      <Stack spacing={2} sx={{ mb: 3 }}>
        <Paper sx={{ p: 2.5 }}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ xs: 'flex-start', md: 'center' }}>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ flexGrow: 1 }}>
              {pushEnabled ? <NotificationsActiveIcon color="success" /> : <NotificationsOffIcon color="warning" />}
              <Box>
                <Typography variant="h6">Push notifications</Typography>
                <Typography variant="body2" color="text.secondary">
                  Permission: {permission}. {pushEnabled ? 'This device is subscribed.' : 'Enable notifications for lock-screen and desktop alerts.'}
                </Typography>
              </Box>
            </Stack>
            <Button variant="contained" onClick={handleEnablePush} disabled={!pushSupported || pushEnabled}>
              {pushEnabled ? 'Enabled' : 'Enable push'}
            </Button>
          </Stack>
        </Paper>

        {canInstall && (
          <Paper sx={{ p: 2.5 }}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ xs: 'flex-start', md: 'center' }}>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ flexGrow: 1 }}>
                <DownloadIcon color="primary" />
                <Box>
                  <Typography variant="h6">Install this app</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Add it to your phone, tablet, or laptop for faster launch and OS-level notifications.
                  </Typography>
                </Box>
              </Stack>
              <Button variant="outlined" onClick={handleInstall}>
                Install app
              </Button>
            </Stack>
          </Paper>
        )}

        {statusMessage && <Alert severity="info">{statusMessage}</Alert>}
      </Stack>

      <Paper sx={{ overflow: 'hidden' }}>
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          sx={{ px: 2.5, py: 2, bgcolor: 'background.default' }}
        >
          <Typography variant="h6">Inbox</Typography>
          <Chip
            color={unreadCount > 0 ? 'primary' : 'default'}
            label={unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
          />
        </Stack>
        <Divider />

        {isLoading ? (
          <Box sx={{ minHeight: 260, display: 'grid', placeItems: 'center' }}>
            <CircularProgress />
          </Box>
        ) : notifications.length === 0 ? (
          <Box sx={{ p: 4, textAlign: 'center' }}>
            <Typography variant="h6" gutterBottom>
              No notifications yet
            </Typography>
            <Typography variant="body2" color="text.secondary">
              New tasks, orders, payments, quality events, and direct messages will appear here for the signed-in account.
            </Typography>
          </Box>
        ) : (
          <Stack divider={<Divider />}>
            {notifications.map((notification) => (
              <Box
                key={notification.id}
                sx={{
                  p: 2.5,
                  cursor: notification.route ? 'pointer' : 'default',
                  bgcolor: notification.isRead ? 'transparent' : 'action.hover',
                }}
                onClick={() => handleOpenNotification(notification.id, notification.route)}
              >
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} justifyContent="space-between">
                  <Stack spacing={1} sx={{ flexGrow: 1 }}>
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                        {notification.title}
                      </Typography>
                      <Chip size="small" label={categoryLabels[notification.category] || notification.category} />
                      {!notification.isRead && <Chip size="small" color="primary" label="New" />}
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      {notification.message}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
                    </Typography>
                  </Stack>
                  <Stack direction="row" spacing={1} alignItems="center">
                    {!notification.isRead && (
                      <Button
                        variant="text"
                        size="small"
                        startIcon={<CheckCircleOutlineIcon />}
                        onClick={(event) => {
                          event.stopPropagation();
                          markAsRead(notification.id);
                        }}
                      >
                        Mark read
                      </Button>
                    )}
                    {notification.route && (
                      <Button
                        variant="contained"
                        size="small"
                        onClick={(event) => {
                          event.stopPropagation();
                          handleOpenNotification(notification.id, notification.route);
                        }}
                      >
                        Open
                      </Button>
                    )}
                  </Stack>
                </Stack>
              </Box>
            ))}
          </Stack>
        )}
      </Paper>
    </Box>
  );
};

export default NotificationsPage;
