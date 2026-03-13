import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, MenuItem, TextField, CircularProgress } from '@mui/material';
import api from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import AuthShell from '../../components/shared/AuthShell';
import { useI18n } from '../../i18n/I18nProvider';
import { usePwa } from '../../contexts/PwaContext';

type RoleOption = 'customer' | 'manager' | 'worker' | 'driver';

const roleOptions: RoleOption[] = ['customer', 'manager', 'worker', 'driver'];

const emailRegex = /\S+@\S+\.\S+/;

const Register: React.FC = () => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<RoleOption>('customer');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const setTokens = useAuthStore((state) => state.setTokens);
  const setUser = useAuthStore((state) => state.setUser);
  const navigate = useNavigate();
  const { t } = useI18n();
  const { canInstall, installApp, isInstalled } = usePwa();

  const validate = () => {
    const nextErrors: Record<string, string> = {};

    if (!firstName.trim()) {
      nextErrors.firstName = 'First name is required';
    }
    if (!lastName.trim()) {
      nextErrors.lastName = 'Last name is required';
    }
    if (!email.trim()) {
      nextErrors.email = 'Email is required';
    } else if (!emailRegex.test(email)) {
      nextErrors.email = 'Enter a valid email';
    }
    if (!password) {
      nextErrors.password = 'Password is required';
    } else if (password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters';
    }
    if (confirmPassword !== password) {
      nextErrors.confirmPassword = 'Passwords do not match';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const extractErrorText = (err: any) => {
    const data = err?.response?.data;
    const retryAfterSeconds = Number(data?.retryAfterSeconds || 0);

    if (err?.response?.status === 429) {
      return retryAfterSeconds > 0
        ? `Too many authentication attempts. Try again in about ${Math.ceil(retryAfterSeconds / 60)} minute(s).`
        : 'Too many authentication attempts. Please wait a few minutes before trying again.';
    }

    if (typeof data === 'string' && data.trim()) {
      return data;
    }
    if (typeof data?.message === 'string') {
      return data.message;
    }
    if (typeof data?.error === 'string') {
      return data.error;
    }
    if (Array.isArray(data?.message)) {
      return data.message.join(', ');
    }
    if (data?.errors) {
      if (Array.isArray(data.errors)) {
        return data.errors.join(', ');
      }
      if (typeof data.errors === 'object') {
        return Object.values(data.errors)
          .flat()
          .filter(Boolean)
          .join(', ');
      }
    }
    return err?.message || 'Registration failed';
  };

  const isRequiredError = (err: any) => {
    const message = extractErrorText(err);
    return /required/i.test(message);
  };

  const redirectByRole = (userRole: string) => {
    switch (userRole) {
      case 'admin':
        navigate('/admin');
        break;
      case 'customer':
        navigate('/customer');
        break;
      case 'manager':
        navigate('/manager');
        break;
      case 'worker':
        navigate('/worker');
        break;
      case 'driver':
        navigate('/driver');
        break;
      default:
        navigate('/');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!validate()) {
      return;
    }

    setLoading(true);

    const basePayload = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
      password,
      role,
      ...(phone.trim() ? { phone: phone.trim() } : {}),
    };

    try {
      let response;
      try {
        response = await api.post('/auth/register', basePayload);
      } catch (err: any) {
        if (isRequiredError(err)) {
          const snakePayload = {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            email: email.trim(),
            password,
            role,
            ...(phone.trim() ? { phone: phone.trim() } : {}),
          };
          response = await api.post('/auth/register', snakePayload);
        } else {
          throw err;
        }
      }

      const data = response?.data;
      const accessToken = data?.tokens?.accessToken;
      const refreshToken = data?.tokens?.refreshToken;
      const user = data?.user;

      if (accessToken && refreshToken && user) {
        setTokens(accessToken, refreshToken);
        setUser(user);
        redirectByRole(user.role);
        return;
      }

      navigate('/login', {
        state: { successMessage: 'Account created. Please log in.' },
      });
    } catch (err: any) {
      setErrorMessage(extractErrorText(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title={t('auth.registerTitle')}
      subtitle={t('auth.registerSubtitle')}
    >
      {errorMessage && (
        <Alert severity="error" sx={{ marginBottom: 2 }}>
          {errorMessage}
        </Alert>
      )}

      <form onSubmit={handleSubmit}>
        <TextField
          margin="normal"
          required
          fullWidth
          label={t('auth.firstName')}
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          error={Boolean(errors.firstName)}
          helperText={errors.firstName}
          autoComplete="given-name"
          autoFocus
        />
        <TextField
          margin="normal"
          required
          fullWidth
          label={t('auth.lastName')}
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          error={Boolean(errors.lastName)}
          helperText={errors.lastName}
          autoComplete="family-name"
        />
        <TextField
          margin="normal"
          required
          fullWidth
          label={t('auth.email')}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={Boolean(errors.email)}
          helperText={errors.email}
          autoComplete="email"
        />
        <TextField
          margin="normal"
          fullWidth
          label={t('auth.phoneOptional')}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          autoComplete="tel"
        />
        <TextField
          margin="normal"
          required
          fullWidth
          label={t('auth.password')}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={Boolean(errors.password)}
          helperText={errors.password}
          autoComplete="new-password"
        />
        <TextField
          margin="normal"
          required
          fullWidth
          label={t('auth.confirmPassword')}
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={Boolean(errors.confirmPassword)}
          helperText={errors.confirmPassword}
          autoComplete="new-password"
        />
        <TextField
          margin="normal"
          required
          fullWidth
          select
          label={t('auth.role')}
          value={role}
          onChange={(e) => setRole(e.target.value as RoleOption)}
        >
          {roleOptions.map((option) => (
            <MenuItem key={option} value={option}>
              {t(`auth.role.${option}`)}
            </MenuItem>
          ))}
        </TextField>

        <Button
          type="submit"
          fullWidth
          variant="contained"
          sx={{ mt: 3, mb: 2 }}
          disabled={loading}
          startIcon={loading ? <CircularProgress size={18} color="inherit" /> : undefined}
        >
          {loading ? t('actions.createAccountLoading') : t('actions.register')}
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
      </form>
    </AuthShell>
  );
};

export default Register;
