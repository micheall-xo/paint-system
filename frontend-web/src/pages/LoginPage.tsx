import React, { useState } from 'react';
import { useLocation, useNavigate, Link as RouterLink } from 'react-router-dom';
import { TextField, Button, Typography, Box, Alert, Link, CircularProgress } from '@mui/material';
import { useAuthStore } from '../store/authStore';
import AuthShell from '../components/shared/AuthShell';
import { useI18n } from '../i18n/I18nProvider';
import { usePwa } from '../contexts/PwaContext';

const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const location = useLocation();
  const { t } = useI18n();
  const [successMessage, setSuccessMessage] = useState(() => {
    const state = (location.state as { successMessage?: string }) || {};
    return state.successMessage || '';
  });
  const login = useAuthStore((state) => state.login);
  const navigate = useNavigate();
  const { canInstall, installApp, isInstalled } = usePwa();

  const extractErrorText = (err: any) => {
    const data = err?.response?.data;
    const retryAfterSeconds = Number(data?.retryAfterSeconds || 0);

    if (err?.response?.status === 429) {
      return retryAfterSeconds > 0
        ? `Too many sign-in attempts. Try again in about ${Math.ceil(retryAfterSeconds / 60)} minute(s).`
        : 'Too many sign-in attempts. Please wait a few minutes before trying again.';
    }

    if (typeof data === 'string' && data.trim()) {
      return data;
    }
    if (typeof data?.error === 'string') {
      return data.error;
    }
    if (typeof data?.message === 'string') {
      return data.message;
    }

    return 'Invalid Email or password';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    setIsSubmitting(true);

    try {
      await login(email, password);
      const user = useAuthStore.getState().user;
      
      // Redirect based on role
      if (user) {
        switch (user.role) {
          case 'admin':
            navigate('/admin');
            break;
          case 'manager':
            navigate('/manager');
            break;
          case 'qc_technician':
            navigate('/manager/quality');
            break;
          case 'worker':
            navigate('/worker');
            break;
          case 'driver':
            navigate('/driver');
            break;
          case 'customer':
            navigate('/customer');
            break;
          default:
            navigate('/');
        }
      }
    } catch (err: any) {
      setError(extractErrorText(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell
      title={t('auth.loginTitle')}
      subtitle={t('auth.loginSubtitle')}
    >
      {error && (
        <Alert severity="error" sx={{ marginBottom: 2 }}>
          {error}
        </Alert>
      )}
      {!error && successMessage && (
        <Alert severity="success" sx={{ marginBottom: 2 }}>
          {successMessage}
        </Alert>
      )}

      <form onSubmit={handleSubmit}>
        <TextField
          margin="normal"
          required
          fullWidth
          label={t('auth.email')}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          autoFocus
        />
        <TextField
          margin="normal"
          required
          fullWidth
          label={t('auth.password')}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
        />
        <Button
          type="submit"
          fullWidth
          variant="contained"
          sx={{ mt: 3, mb: 2 }}
          disabled={isSubmitting}
          startIcon={isSubmitting ? <CircularProgress size={18} color="inherit" /> : undefined}
        >
          {isSubmitting ? `${t('actions.signIn')}...` : t('actions.signIn')}
        </Button>
        {(canInstall || isInstalled) && (
          <Button
            fullWidth
            variant="outlined"
            sx={{ mb: 2 }}
            onClick={() => installApp()}
            disabled={isInstalled}
          >
            {isInstalled ? 'App installed on this device' : 'Install app to this device'}
          </Button>
        )}
        <Box sx={{ textAlign: 'center' }}>
          <Typography variant="body2">
            {t('auth.noAccount')}{' '}
            <Link component={RouterLink} to="/register">
              {t('actions.register')}
            </Link>
          </Typography>
        </Box>
      </form>
    </AuthShell>
  );
};

export default LoginPage;
