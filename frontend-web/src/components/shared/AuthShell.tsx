import * as React from 'react';
import { Box, Paper, Typography, Stack, Chip } from '@mui/material';
import AuthTopBarActions from './AuthTopBarActions';
import { useI18n } from '../../i18n/I18nProvider';

type AuthShellProps = {
  title: string;
  subtitle: string;
  children: React.ReactNode;
};

const AuthShell: React.FC<AuthShellProps> = ({ title, subtitle, children }) => {
  const { t } = useI18n();

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: '1.1fr 0.9fr' },
        gap: { xs: 2, md: 0 },
        alignItems: 'stretch',
        px: { xs: 2, md: 6 },
        py: { xs: 3, md: 6 },
      }}
    >
      <Box
        sx={{
          position: 'relative',
          borderRadius: 4,
          p: { xs: 3, md: 6 },
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          overflow: 'hidden',
          background:
            'radial-gradient(circle at top, rgba(15,107,111,0.35), transparent 55%), linear-gradient(135deg, rgba(15,107,111,0.1), rgba(217,119,43,0.18))',
        }}
      >
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6">{t('app.name')}</Typography>
          <AuthTopBarActions />
        </Box>
        <Stack spacing={2} sx={{ mt: 6 }}>
          <Typography variant="h2" sx={{ maxWidth: 420 }}>
            {title}
          </Typography>
          <Typography variant="body1" sx={{ maxWidth: 460 }}>
            {subtitle}
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Chip label="Traceability" />
            <Chip label="Quality Control" />
            <Chip label="Smart Inventory" />
            <Chip label="Realtime Analytics" />
          </Stack>
        </Stack>
        <Typography variant="caption" sx={{ opacity: 0.7, mt: 4 }}>
          Built for operations teams who live on the factory floor.
        </Typography>
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Paper
          elevation={0}
          sx={{
            width: '100%',
            maxWidth: 460,
            p: { xs: 3, md: 4 },
            borderRadius: 4,
          }}
        >
          <Typography variant="h4" sx={{ mb: 1 }}>
            {title}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            {subtitle}
          </Typography>
          {children}
        </Paper>
      </Box>
    </Box>
  );
};

export default AuthShell;
