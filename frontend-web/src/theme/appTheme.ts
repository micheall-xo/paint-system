import { createTheme, darken, lighten } from '@mui/material/styles';

export type AppColorMode = 'light' | 'dark';

const brand = {
  mint: '#0f6b6f',
  ember: '#d9772b',
  ink: '#1e2a32',
  haze: '#f5f1ea',
};

export const createAppTheme = (mode: AppColorMode) => {
  const isLight = mode === 'light';
  const backgroundDefault = isLight ? brand.haze : '#0e1418';
  const backgroundPaper = isLight ? '#ffffff' : '#141c21';
  const primaryMain = isLight ? brand.mint : '#5dd5d0';
  const secondaryMain = isLight ? brand.ember : '#f5b063';

  return createTheme({
    palette: {
      mode,
      primary: { main: primaryMain },
      secondary: { main: secondaryMain },
      info: { main: isLight ? '#2767c7' : '#6aa7ff' },
      success: { main: isLight ? '#2f8f63' : '#7bd99a' },
      warning: { main: isLight ? '#d9772b' : '#f0b35e' },
      background: {
        default: backgroundDefault,
        paper: backgroundPaper,
      },
      text: {
        primary: isLight ? brand.ink : '#e6eef4',
        secondary: isLight ? '#3e4a55' : '#a9b7c2',
      },
    },
    shape: {
      borderRadius: 16,
    },
    typography: {
      fontFamily: '"IBM Plex Sans", "Segoe UI", sans-serif',
      h1: {
        fontFamily: '"Space Grotesk", "IBM Plex Sans", sans-serif',
        fontWeight: 700,
      },
      h2: {
        fontFamily: '"Space Grotesk", "IBM Plex Sans", sans-serif',
        fontWeight: 700,
      },
      h3: {
        fontFamily: '"Space Grotesk", "IBM Plex Sans", sans-serif',
        fontWeight: 700,
      },
      h4: {
        fontFamily: '"Space Grotesk", "IBM Plex Sans", sans-serif',
        fontWeight: 700,
      },
      button: {
        textTransform: 'none',
        fontWeight: 600,
      },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundImage: isLight
              ? 'radial-gradient(circle at 15% 20%, rgba(15,107,111,0.18), transparent 55%), radial-gradient(circle at 80% 0%, rgba(217,119,43,0.18), transparent 45%), linear-gradient(120deg, #f8f1e8, #f1f6f6)'
              : 'radial-gradient(circle at 10% 10%, rgba(93,213,208,0.18), transparent 45%), radial-gradient(circle at 80% 0%, rgba(245,176,99,0.16), transparent 45%), linear-gradient(120deg, #0b1014, #121a20)',
            backgroundAttachment: 'fixed',
          },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            background: isLight
              ? 'linear-gradient(90deg, rgba(15,107,111,0.92), rgba(20,122,128,0.92))'
              : 'linear-gradient(90deg, rgba(20,39,45,0.9), rgba(23,54,59,0.9))',
            boxShadow: '0 12px 30px rgba(0,0,0,0.18)',
            backdropFilter: 'blur(12px)',
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            background: isLight
              ? 'linear-gradient(180deg, rgba(255,255,255,0.95), rgba(242,246,246,0.9))'
              : 'linear-gradient(180deg, rgba(20,28,33,0.98), rgba(15,22,26,0.98))',
            borderRight: `1px solid ${isLight ? 'rgba(15,107,111,0.12)' : 'rgba(93,213,208,0.08)'}`,
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: isLight
              ? 'linear-gradient(135deg, rgba(255,255,255,0.94), rgba(245,248,248,0.96))'
              : 'linear-gradient(140deg, rgba(20,28,33,0.96), rgba(17,24,28,0.95))',
            border: `1px solid ${isLight ? 'rgba(15,107,111,0.08)' : 'rgba(93,213,208,0.12)'}`,
            boxShadow: isLight
              ? '0 18px 60px rgba(30,42,50,0.12)'
              : '0 18px 60px rgba(0,0,0,0.35)',
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 999,
            paddingInline: 20,
            paddingBlock: 10,
          },
          contained: {
            boxShadow: '0 10px 24px rgba(0,0,0,0.18)',
            background: isLight
              ? 'linear-gradient(135deg, #0f6b6f, #1a8585)'
              : 'linear-gradient(135deg, #4bc3c1, #6bded7)',
            '&:hover': {
              background: isLight
                ? 'linear-gradient(135deg, #0c5a5e, #146e73)'
                : 'linear-gradient(135deg, #41b1af, #58cfc8)',
            },
          },
          outlined: {
            borderColor: isLight ? 'rgba(15,107,111,0.4)' : 'rgba(93,213,208,0.4)',
          },
        },
      },
      MuiTextField: {
        defaultProps: {
          variant: 'outlined',
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 14,
            backgroundColor: isLight ? 'rgba(255,255,255,0.85)' : 'rgba(15,22,26,0.8)',
            '& .MuiOutlinedInput-notchedOutline': {
              borderColor: isLight ? 'rgba(30,42,50,0.15)' : 'rgba(230,238,244,0.12)',
            },
            '&:hover .MuiOutlinedInput-notchedOutline': {
              borderColor: isLight ? 'rgba(15,107,111,0.4)' : 'rgba(93,213,208,0.4)',
            },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
              borderColor: isLight ? primaryMain : '#5dd5d0',
            },
          },
        },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            marginInline: 8,
            marginBlock: 4,
            '&.Mui-selected': {
              backgroundColor: isLight
                ? 'rgba(15,107,111,0.12)'
                : 'rgba(93,213,208,0.18)',
              '&:hover': {
                backgroundColor: isLight
                  ? 'rgba(15,107,111,0.18)'
                  : 'rgba(93,213,208,0.24)',
              },
            },
          },
        },
      },
      MuiDivider: {
        styleOverrides: {
          root: {
            borderColor: isLight ? 'rgba(30,42,50,0.1)' : 'rgba(230,238,244,0.08)',
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: 999,
            fontWeight: 600,
            backgroundColor: isLight
              ? lighten(primaryMain, 0.86)
              : darken(primaryMain, 0.5),
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            borderRadius: 20,
          },
        },
      },
    },
  });
};
