import * as React from 'react';
import {
  Box,
  IconButton,
  Menu,
  MenuItem,
  Tooltip,
  ListItemText,
  ListItemIcon,
  Divider,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
} from '@mui/material';
import {
  Translate as TranslateIcon,
  DarkMode as DarkModeIcon,
  LightMode as LightModeIcon,
  Add as AddIcon,
  Notifications as NotificationsIcon,
} from '@mui/icons-material';
import { useColorMode } from '../../theme/ColorModeContext';
import { useI18n } from '../../i18n/I18nProvider';
import {
  getNotificationPermission,
  requestNotificationPermission,
  showBrowserNotification,
} from '../../services/notifications';

const languageLabels: Record<string, string> = {
  en: 'English',
  es: 'Espanol',
  fr: 'Francais',
  de: 'Deutsch',
  pt: 'Portugues',
  it: 'Italiano',
};

const emptyCustom = { code: '', label: '', translations: '' };

const TopBarActions: React.FC = () => {
  const { mode, toggleMode } = useColorMode();
  const { language, languages, setLanguage, addCustomLanguage, t } = useI18n();
  const [anchorEl, setAnchorEl] = React.useState<null | HTMLElement>(null);
  const [customOpen, setCustomOpen] = React.useState(false);
  const [customForm, setCustomForm] = React.useState(emptyCustom);
  const [customError, setCustomError] = React.useState('');
  const [notificationState, setNotificationState] = React.useState(getNotificationPermission());

  const handleOpen = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const handleSaveCustom = () => {
    setCustomError('');
    try {
      const translations = JSON.parse(customForm.translations) as Record<string, string>;
      if (!customForm.code.trim()) {
        setCustomError('Language code is required.');
        return;
      }
      if (!translations || typeof translations !== 'object') {
        setCustomError('Translations JSON must be an object.');
        return;
      }
      addCustomLanguage({
        code: customForm.code.trim(),
        label: customForm.label.trim() || customForm.code.trim().toUpperCase(),
        translations,
      });
      setCustomForm(emptyCustom);
      setCustomOpen(false);
    } catch {
      setCustomError('Invalid JSON. Please check the format.');
    }
  };

  const activeLanguageLabel =
    languageLabels[language] || languages.find((lang) => lang.code === language)?.label || language.toUpperCase();

  const handleNotificationClick = async () => {
    if (notificationState === 'granted') {
      showBrowserNotification('Paint System', {
        body: 'Notifications are enabled.',
      });
      return;
    }
    if (notificationState === 'denied') {
      showBrowserNotification('Paint System', {
        body: 'Notifications are blocked in your browser settings.',
      });
      return;
    }
    const permission = await requestNotificationPermission();
    setNotificationState(permission);
    if (permission === 'granted') {
      showBrowserNotification('Paint System', {
        body: 'Notifications are now enabled.',
      });
    }
  };

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <Tooltip title="Notifications">
        <IconButton color="inherit" onClick={handleNotificationClick} aria-label="notifications">
          <NotificationsIcon />
        </IconButton>
      </Tooltip>
      <Tooltip title={mode === 'light' ? t('theme.switchDark') : t('theme.switchLight')}>
        <IconButton color="inherit" onClick={toggleMode} aria-label="toggle theme">
          {mode === 'light' ? <DarkModeIcon /> : <LightModeIcon />}
        </IconButton>
      </Tooltip>
      <Tooltip title={activeLanguageLabel}>
        <IconButton color="inherit" onClick={handleOpen} aria-label="change language">
          <TranslateIcon />
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={handleClose}>
        {languages.map((lang) => (
          <MenuItem
            key={lang.code}
            selected={lang.code === language}
            onClick={() => {
              setLanguage(lang.code);
              handleClose();
            }}
          >
            <ListItemText
              primary={languageLabels[lang.code] || lang.label || lang.code.toUpperCase()}
              secondary={lang.custom ? 'Custom' : undefined}
            />
          </MenuItem>
        ))}
        <Divider />
        <MenuItem
          onClick={() => {
            setCustomOpen(true);
            handleClose();
          }}
        >
          <ListItemIcon>
            <AddIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary={t('language.addPack')} />
        </MenuItem>
      </Menu>
      <Dialog open={customOpen} onClose={() => setCustomOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>{t('language.customTitle')}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, mt: 1 }}>
          <TextField
            label={t('language.code')}
            value={customForm.code}
            onChange={(event) => setCustomForm((prev) => ({ ...prev, code: event.target.value }))}
          />
          <TextField
            label={t('language.label')}
            value={customForm.label}
            onChange={(event) => setCustomForm((prev) => ({ ...prev, label: event.target.value }))}
          />
          <TextField
            label={t('language.translations')}
            value={customForm.translations}
            onChange={(event) => setCustomForm((prev) => ({ ...prev, translations: event.target.value }))}
            multiline
            minRows={6}
            placeholder='{"auth.loginTitle":"Sign In","actions.signIn":"Sign In"}'
            error={Boolean(customError)}
            helperText={customError || 'Paste a JSON object with key/value pairs.'}
          />
        </DialogContent>
        <DialogActions sx={{ pr: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setCustomOpen(false)}>
            {t('language.cancel')}
          </Button>
          <Button variant="contained" onClick={handleSaveCustom}>
            {t('language.save')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default TopBarActions;
