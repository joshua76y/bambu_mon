import React from 'react';
import {
  Box,
  CircularProgress,
  Typography,
} from '@mui/material';
import PrinterGrid from './PrinterGrid';

export default function Dashboard({ printers, connected, error, onPrinterClick }) {
  const printerCount = Object.keys(printers).length;
  const onlineCount = Object.values(printers).filter((p) => p.connected).length;

  if (printerCount === 0) {
    return (
      <Box sx={{ p: 2 }}>
        <Typography variant="h5" gutterBottom>
          打印机监控
        </Typography>
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            mt: 8,
          }}
        >
          <Typography variant="h6" color="text.secondary" gutterBottom>
            没有已配置的打印机
          </Typography>
          <Typography variant="body2" color="text.secondary">
            前往设置页面添加打印机
          </Typography>
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 1, md: 2 } }}>
      {/* Header */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          mb: 2,
        }}
      >
        <Typography variant="h5">
          打印机总览
        </Typography>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
          <Typography
            variant="body2"
            color={connected ? 'success.main' : 'error.main'}
          >
            {connected ? '已连接' : '连接中...'}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {onlineCount}/{printerCount} 在线
          </Typography>
        </Box>
      </Box>

      {/* Error */}
      {error && (
        <Typography variant="body2" color="error" sx={{ mb: 2 }}>
          {error}
        </Typography>
      )}

      {/* Printer Grid */}
      <PrinterGrid printers={printers} onPrinterClick={onPrinterClick} />
    </Box>
  );
}
