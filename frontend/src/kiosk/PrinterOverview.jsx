import React from 'react';
import { Box, Typography, Chip, IconButton } from '@mui/material';
import SignalWifiStatusbar4BarIcon from '@mui/icons-material/SignalWifiStatusbar4Bar';
import SignalWifiOffIcon from '@mui/icons-material/SignalWifiOff';
import CloudIcon from '@mui/icons-material/Cloud';
import CloseFullscreenIcon from '@mui/icons-material/CloseFullscreen';

// Status colors
const STATUS_COLORS = {
  IDLE: '#757575',
  RUNNING: '#4CAF50',
  PAUSE: '#FFC107',
  FINISH: '#2196F3',
  FAILED: '#f44336',
};

const STATUS_LABELS = {
  IDLE: '待机',
  RUNNING: '打印中',
  PAUSE: '已暂停',
  FINISH: '完成',
  FAILED: '出错',
};

function toTimeStr(seconds) {
  if (!seconds || seconds <= 0) return '';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h${m}m` : `${m}m`;
}

export default function PrinterOverview({ printers, connected, onPrinterClick, onExitKiosk }) {
  const entries = Object.entries(printers);
  const serials = Object.keys(printers);

  if (serials.length === 0) {
    return (
      <Box
        sx={{
          width: '100vw',
          height: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: '#121212',
          color: '#666',
          gap: 2,
        }}
      >
        <Typography variant="h5" sx={{ fontSize: '1.8rem' }}>
          Bambu Monitor
        </Typography>
        <Typography sx={{ fontSize: '1rem', opacity: 0.6 }}>
          {connected ? '没有已配置的打印机' : '正在连接服务器...'}
        </Typography>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        width: '100vw',
        height: '100vh',
        bgcolor: '#121212',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          px: 2,
          py: 0.5,
          bgcolor: '#1a1a1a',
          borderBottom: '1px solid #333',
          height: 40,
          flexShrink: 0,
        }}
      >
        <Typography sx={{ fontSize: '1.1rem', fontWeight: 600, flexGrow: 1 }}>
          Bambu Monitor
        </Typography>
        <Typography sx={{ fontSize: '0.8rem', color: connected ? '#4CAF50' : '#f44336', mr: 1 }}>
          {serials.length}台 {connected ? '在线' : '离线'}
        </Typography>
        {onExitKiosk && (
          <IconButton
            onClick={onExitKiosk}
            size="small"
            sx={{ color: '#666', '&:hover': { color: '#fff' } }}
            title="退出Kiosk模式"
          >
            <CloseFullscreenIcon sx={{ fontSize: 18 }} />
          </IconButton>
        )}
      </Box>

      {/* 2-column grid of printer cards */}
      <Box
        sx={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '4px',
          p: '4px',
        }}
      >
        {serials.map((serial) => {
          const p = printers[serial];
          const status = p?.status || {};
          const print = status?.print || {};
          const gcodeState = print.gcode_state || 'IDLE';
          const isRunning = gcodeState === 'RUNNING';
          const isPaused = gcodeState === 'PAUSE';
          const isConnected = p?.connected;
          const percent = print.mc_percent ?? 0;
          const remaining = print.mc_remaining_time ?? 0;
          const nozzleT = print.nozzle_temper;
          const bedT = print.bed_temper;
          const nozzleTarget = print.nozzle_target;
          const bedTarget = print.bed_target;

          return (
            <Box
              key={serial}
              onClick={() => onPrinterClick && onPrinterClick(serial)}
              sx={{
                bgcolor: isConnected ? '#1e1e1e' : '#1a1a1a',
                border: `2px solid ${isConnected ? STATUS_COLORS[gcodeState] || '#333' : '#622'}`,
                borderRadius: 2,
                p: 1.5,
                display: 'flex',
                flexDirection: 'column',
                cursor: 'pointer',
                opacity: isConnected ? 1 : 0.6,
                '&:active': { bgcolor: '#2a2a2a' },
              }}
            >
              {/* Row 1: Name + Status Badge */}
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
                {p?.cloud_mode ? (
                  <CloudIcon sx={{ fontSize: 16, color: '#90CAF9', mr: 0.5 }} />
                ) : isConnected ? (
                  <SignalWifiStatusbar4BarIcon sx={{ fontSize: 16, color: '#4CAF50', mr: 0.5 }} />
                ) : (
                  <SignalWifiOffIcon sx={{ fontSize: 16, color: '#f44336', mr: 0.5 }} />
                )}
                <Typography
                  sx={{ fontSize: '0.95rem', fontWeight: 600, flexGrow: 1, lineHeight: 1.3 }}
                  noWrap
                >
                  {p?.name || serial}
                </Typography>
                <Chip
                  label={STATUS_LABELS[gcodeState] || gcodeState}
                  size="small"
                  sx={{
                    height: 22,
                    fontSize: '0.65rem',
                    bgcolor: STATUS_COLORS[gcodeState] || '#555',
                    color: '#fff',
                    fontWeight: 600,
                  }}
                />
              </Box>

              {/* Row 2: Progress Bar */}
              <Box sx={{ mb: 0.5 }}>
                <Box
                  sx={{
                    height: 10,
                    bgcolor: '#333',
                    borderRadius: 5,
                    overflow: 'hidden',
                  }}
                >
                  <Box
                    sx={{
                      width: `${percent}%`,
                      height: '100%',
                      bgcolor: STATUS_COLORS[gcodeState] || '#555',
                      borderRadius: 5,
                      transition: 'width 1s ease',
                    }}
                  />
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 0.3 }}>
                  <Typography sx={{ fontSize: '0.75rem', color: '#aaa' }}>
                    {isRunning || isPaused ? print.subtask_name || print.gcode_file || '' : ''}
                  </Typography>
                  <Typography sx={{ fontSize: '0.75rem', color: '#aaa' }}>
                    {isRunning ? `${percent}%` : ''}
                    {isRunning && remaining > 0 ? ` · ${toTimeStr(remaining)}` : ''}
                  </Typography>
                </Box>
              </Box>

              {/* Row 3: Temperatures */}
              <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center' }}>
                <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 0.5 }}>
                  <Typography sx={{ fontSize: '0.7rem', color: '#888' }}>喷嘴</Typography>
                  <Typography
                    sx={{
                      fontSize: '1.2rem',
                      fontWeight: 700,
                      color: nozzleT ? '#f44336' : '#555',
                    }}
                  >
                    {nozzleT != null ? `${Math.round(nozzleT)}°` : '--'}
                  </Typography>
                  {nozzleTarget > 0 && (
                    <Typography sx={{ fontSize: '0.75rem', color: '#888' }}>
                      /{Math.round(nozzleTarget)}°
                    </Typography>
                  )}
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 0.5 }}>
                  <Typography sx={{ fontSize: '0.7rem', color: '#888' }}>热床</Typography>
                  <Typography
                    sx={{
                      fontSize: '1.2rem',
                      fontWeight: 700,
                      color: bedT ? '#2196F3' : '#555',
                    }}
                  >
                    {bedT != null ? `${Math.round(bedT)}°` : '--'}
                  </Typography>
                  {bedTarget > 0 && (
                    <Typography sx={{ fontSize: '0.75rem', color: '#888' }}>
                      /{Math.round(bedTarget)}°
                    </Typography>
                  )}
                </Box>
              </Box>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
