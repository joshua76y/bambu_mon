import { createTheme } from '@mui/material/styles';

// Status colors
export const STATUS_COLORS = {
  IDLE: '#757575',
  RUNNING: '#4CAF50',
  PAUSE: '#FFC107',
  FINISH: '#2196F3',
  FAILED: '#f44336',
};

const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: {
      main: '#4CAF50',
    },
    secondary: {
      main: '#2196F3',
    },
    error: {
      main: '#f44336',
    },
    warning: {
      main: '#FFC107',
    },
    background: {
      default: '#121212',
      paper: '#1e1e1e',
    },
  },
  typography: {
    fontSize: 16,
    fontFamily: '"Roboto", "Noto Sans SC", sans-serif',
    h4: {
      fontSize: '1.8rem',
      fontWeight: 600,
    },
    h5: {
      fontSize: '1.4rem',
      fontWeight: 600,
    },
    h6: {
      fontSize: '1.2rem',
      fontWeight: 600,
    },
    body1: {
      fontSize: '1rem',
    },
    body2: {
      fontSize: '0.9rem',
    },
  },
  components: {
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          background: '#1e1e1e',
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          fontSize: '1rem',
          padding: '10px 24px',
          minHeight: 48,
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          fontSize: '0.9rem',
          height: 32,
        },
      },
    },
    MuiSlider: {
      styleOverrides: {
        root: {
          height: 8,
        },
        thumb: {
          width: 24,
          height: 24,
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          background: '#1e1e1e',
        },
      },
    },
  },
});

export default theme;
