import * as React from 'react';
import { Alert, Button, Slide, Stack } from '@mui/material';
import { Download as DownloadIcon } from '@mui/icons-material';
import { usePwa } from '../../contexts/PwaContext';

const AppInstallPrompt: React.FC = () => {
  const { canInstall, installApp } = usePwa();

  const handleInstall = async () => {
    await installApp();
  };

  return (
    <Slide direction="up" in={canInstall} mountOnEnter unmountOnExit>
      <Stack
        sx={{
          position: 'fixed',
          right: 16,
          bottom: 16,
          zIndex: 1400,
          width: { xs: 'calc(100% - 32px)', sm: 420 },
        }}
      >
        <Alert
          severity="info"
          action={
            <Button color="inherit" size="small" startIcon={<DownloadIcon />} onClick={handleInstall}>
              Install
            </Button>
          }
        >
          Install the app for faster access and desktop-style notifications.
        </Alert>
      </Stack>
    </Slide>
  );
};

export default AppInstallPrompt;
