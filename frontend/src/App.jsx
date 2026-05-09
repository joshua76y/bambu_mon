import React, { useEffect, useState } from 'react';
import {
  AppBar,
  Badge,
  Box,
  BottomNavigation,
  BottomNavigationAction,
  IconButton,
  Toolbar,
  Typography,
} from '@mui/material';
import DashboardIcon from '@mui/icons-material/Dashboard';
import SettingsIcon from '@mui/icons-material/Settings';
import HistoryIcon from '@mui/icons-material/History';
import NotificationsIcon from '@mui/icons-material/Notifications';
import LanguageIcon from '@mui/icons-material/Language';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';

import i18n from './i18n';
import Dashboard from './components/Dashboard';
import PrinterDetail from './components/PrinterDetail';
import PrinterSetup from './components/PrinterSetup';
import PrintHistory from './components/PrintHistory';
import NotificationSettings from './components/NotificationSettings';
import usePrinterData from './hooks/usePrinterData';

export default function App() {
  const [view, setView] = useState('overall');
  const [selectedSerial, setSelectedSerial] = useState(null);
  const [langAnchor, setLangAnchor] = useState(null);
  const { printers, connected, error } = usePrinterData();

  const t = (key) => i18n.t(key);

  // Change language
  const changeLanguage = (lng) => {
    i18n.changeLanguage(lng);
    localStorage.setItem('bambu-lang', lng);
    setLangAnchor(null);
  };

  // View switching
  const handleViewChange = (event, newView) => {
    // Support numeric (BottomNav) and string values
    const viewMap = { 0: 'overall', 1: 'settings', 2: 'history', 3: 'notifications' };
    const nextView = viewMap[newView] || newView;
    setView(nextView);
    if (nextView !== 'printer-detail') {
      setSelectedSerial(null);
    }
  };

  // Open printer detail
  const openPrinterDetail = (serial) => {
    setSelectedSerial(serial);
    setView('printer-detail');
  };

  // Render current view
  const renderView = () => {
    if (view === 'printer-detail' && selectedSerial) {
      return (
        <PrinterDetail
          serial={selectedSerial}
          onBack={() => setView('overall')}
        />
      );
    }

    switch (view) {
      case 'overall':
        return (
          <Dashboard
            printers={printers}
            connected={connected}
            error={error}
            onPrinterClick={openPrinterDetail}
          />
        );
      case 'settings':
        return <PrinterSetup />;
      case 'history':
        return <PrintHistory printers={printers} />;
      case 'notifications':
        return <NotificationSettings printers={printers} />;
      default:
        return null;
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      {/* AppBar */}
      <AppBar position="static" elevation={1}>
        <Toolbar>
          <Typography variant="h6" sx={{ flexGrow: 1, fontWeight: 600 }}>
            Bambu Monitor
          </Typography>
          <IconButton
            color="inherit"
            onClick={(e) => setLangAnchor(e.currentTarget)}
            size="large"
          >
            <LanguageIcon />
          </IconButton>
          <Menu
            anchorEl={langAnchor}
            open={Boolean(langAnchor)}
            onClose={() => setLangAnchor(null)}
          >
            <MenuItem onClick={() => changeLanguage('zh')}>中文</MenuItem>
            <MenuItem onClick={() => changeLanguage('en')}>English</MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>

      {/* Main content */}
      <Box sx={{ flex: 1, overflow: 'auto', pb: 7 }}>
        {renderView()}
      </Box>

      {/* Bottom navigation */}
      <BottomNavigation
        value={
          view === 'overall' ? 0 :
          view === 'settings' ? 1 :
          view === 'history' ? 2 :
          view === 'notifications' ? 3 : 0
        }
        onChange={handleViewChange}
        showLabels
        sx={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          height: 64,
          borderTop: '1px solid #333',
        }}
      >
        <BottomNavigationAction label={t('app.monitor')} icon={<DashboardIcon />} />
        <BottomNavigationAction label={t('app.settings')} icon={<SettingsIcon />} />
        <BottomNavigationAction label={t('app.history')} icon={<HistoryIcon />} />
        <BottomNavigationAction label={t('app.notifications')} icon={<NotificationsIcon />} />
      </BottomNavigation>
    </Box>
  );
}
