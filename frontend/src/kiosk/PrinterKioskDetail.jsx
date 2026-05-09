import React, { useEffect, useState } from 'react';
import { Box, Typography, Chip, IconButton } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import VideocamIcon from '@mui/icons-material/Videocam';
import VideocamOffIcon from '@mui/icons-material/VideocamOff';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import StopIcon from '@mui/icons-material/Stop';
import LightModeIcon from '@mui/icons-material/LightMode';

const API = '/api';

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
  const s = seconds % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function PrinterKioskDetail({ serial, printer, onBack }) {
  const [cameraRunning, setCameraRunning] = useState(false);
  const [cameraFrame, setCameraFrame] = useState(null);
  const [cameraInterval, setCameraInterval] = useState(null);
  const [isRunningAction, setIsRunningAction] = useState(false);

  const status = printer?.status || {};
  const print = status?.print || {};
  const gcodeState = print.gcode_state || 'IDLE';
  const isRunning = gcodeState === 'RUNNING';
  const isPaused = gcodeState === 'PAUSE';
  const isConnected = printer?.connected;
  const percent = print.mc_percent ?? 0;
  const remaining = print.mc_remaining_time ?? 0;
  const isCloud = printer?.cloud_mode;

  // ── Camera ──
  const fetchCameraFrame = async () => {
    try {
      const res = await fetch(`${API}/printers/${serial}/camera`);
      const data = await res.json();
      if (data.frame) {
        setCameraFrame(`data:image/jpeg;base64,${data.frame}`);
      }
    } catch (e) {
      /* ignore */
    }
  };

  const toggleCamera = async () => {
    if (cameraRunning) {
      await fetch(`${API}/printers/${serial}/camera/stop`, { method: 'POST' });
      setCameraRunning(false);
      if (cameraInterval) {
        clearInterval(cameraInterval);
        setCameraInterval(null);
      }
      setCameraFrame(null);
    } else {
      const res = await fetch(`${API}/printers/${serial}/camera/start`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setCameraRunning(true);
        const id = setInterval(fetchCameraFrame, 2000);
        setCameraInterval(id);
      }
    }
  };

  useEffect(() => {
    return () => {
      if (cameraInterval) clearInterval(cameraInterval);
    };
  }, [cameraInterval]);

  // ── Commands ──
  const sendCommand = async (cmd) => {
    if (isRunningAction) return;
    setIsRunningAction(true);
    try {
      await fetch(`${API}/printers/${serial}/${cmd}`, { method: 'POST' });
    } catch (e) {
      console.error('Command failed:', e);
    } finally {
      setTimeout(() => setIsRunningAction(false), 500);
    }
  };

  const confirmStop = () => sendCommand('stop');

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
      {/* ── Top Bar ── */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          px: 1.5,
          py: 0.5,
          bgcolor: '#1a1a1a',
          borderBottom: '1px solid #333',
          height: 44,
          flexShrink: 0,
        }}
      >
        <IconButton onClick={onBack} sx={{ color: '#fff', p: 0.5, mr: 0.5 }}>
          <ArrowBackIcon sx={{ fontSize: 28 }} />
        </IconButton>
        <Typography sx={{ fontSize: '1.1rem', fontWeight: 600, flexGrow: 1 }}>
          {printer?.name || serial}
        </Typography>
        <Chip
          label={STATUS_LABELS[gcodeState] || gcodeState}
          sx={{
            height: 26,
            fontSize: '0.75rem',
            bgcolor: STATUS_COLORS[gcodeState] || '#555',
            color: '#fff',
            fontWeight: 600,
          }}
        />
        {isCloud && (
          <Chip
            label="云"
            size="small"
            sx={{ ml: 0.5, height: 22, fontSize: '0.65rem', bgcolor: '#1565C0', color: '#fff' }}
          />
        )}
      </Box>

      {/* ── Main Content ── */}
      <Box sx={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        {/* Left: Camera */}
        <Box
          sx={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            p: 1,
            borderRight: '1px solid #222',
          }}
        >
          <Box
            sx={{
              flex: 1,
              bgcolor: '#000',
              borderRadius: 2,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            {cameraFrame ? (
              <img
                src={cameraFrame}
                alt="Camera"
                style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
              />
            ) : (
              <Typography sx={{ color: '#555', fontSize: '0.9rem' }}>
                {cameraRunning
                  ? '信号中...'
                  : isCloud
                    ? '云模式不支持摄像头'
                    : '点击启动摄像头'}
              </Typography>
            )}
          </Box>
          {!isCloud && (
            <Box
              onClick={toggleCamera}
              sx={{
                mt: 0.5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 0.5,
                py: 0.8,
                bgcolor: cameraRunning ? '#B71C1C' : '#2E7D32',
                borderRadius: 2,
                cursor: 'pointer',
                userSelect: 'none',
                '&:active': { opacity: 0.7 },
              }}
            >
              {cameraRunning ? (
                <VideocamOffIcon sx={{ fontSize: 20 }} />
              ) : (
                <VideocamIcon sx={{ fontSize: 20 }} />
              )}
              <Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>
                {cameraRunning ? '关闭摄像头' : '启动摄像头'}
              </Typography>
            </Box>
          )}
        </Box>

        {/* Right: Status */}
        <Box
          sx={{
            width: 240,
            display: 'flex',
            flexDirection: 'column',
            p: 1,
            gap: 0.5,
          }}
        >
          {/* File info */}
          {print.gcode_file && (
            <Box
              sx={{
                bgcolor: '#1e1e1e',
                borderRadius: 2,
                p: 1,
                mb: 0.5,
              }}
            >
              <Typography sx={{ fontSize: '0.7rem', color: '#888' }}>文件</Typography>
              <Typography
                sx={{ fontSize: '0.85rem', fontWeight: 600, wordBreak: 'break-all' }}
                noWrap
              >
                {print.subtask_name || print.gcode_file}
              </Typography>
            </Box>
          )}

          {/* Progress */}
          {isRunning && (
            <Box sx={{ mb: 0.5 }}>
              <Box
                sx={{
                  height: 12,
                  bgcolor: '#333',
                  borderRadius: 6,
                  overflow: 'hidden',
                  mb: 0.3,
                }}
              >
                <Box
                  sx={{
                    width: `${percent}%`,
                    height: '100%',
                    bgcolor: '#4CAF50',
                    borderRadius: 6,
                    transition: 'width 1s ease',
                  }}
                />
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Typography sx={{ fontSize: '0.9rem', fontWeight: 700 }}>
                  {percent}%
                </Typography>
                {remaining > 0 && (
                  <Typography sx={{ fontSize: '0.75rem', color: '#aaa' }}>
                    剩余 {toTimeStr(remaining)}
                  </Typography>
                )}
              </Box>
            </Box>
          )}

          {/* Temperatures */}
          <Box sx={{ bgcolor: '#1e1e1e', borderRadius: 2, p: 1 }}>
            <Typography sx={{ fontSize: '0.7rem', color: '#888', mb: 0.5 }}>温度</Typography>
            <Box sx={{ display: 'flex', justifyContent: 'space-around' }}>
              <Box sx={{ textAlign: 'center' }}>
                <Typography sx={{ fontSize: '0.65rem', color: '#888' }}>喷嘴</Typography>
                <Typography sx={{ fontSize: '1.3rem', fontWeight: 700, color: '#f44336' }}>
                  {print.nozzle_temper != null ? Math.round(print.nozzle_temper) : '--'}
                </Typography>
                {print.nozzle_target > 0 && (
                  <Typography sx={{ fontSize: '0.7rem', color: '#888' }}>
                    →{Math.round(print.nozzle_target)}°
                  </Typography>
                )}
              </Box>
              <Box sx={{ textAlign: 'center' }}>
                <Typography sx={{ fontSize: '0.65rem', color: '#888' }}>热床</Typography>
                <Typography sx={{ fontSize: '1.3rem', fontWeight: 700, color: '#2196F3' }}>
                  {print.bed_temper != null ? Math.round(print.bed_temper) : '--'}
                </Typography>
                {print.bed_target > 0 && (
                  <Typography sx={{ fontSize: '0.7rem', color: '#888' }}>
                    →{Math.round(print.bed_target)}°
                  </Typography>
                )}
              </Box>
              {print.chamber_temper != null && (
                <Box sx={{ textAlign: 'center' }}>
                  <Typography sx={{ fontSize: '0.65rem', color: '#888' }}>腔温</Typography>
                  <Typography sx={{ fontSize: '1.3rem', fontWeight: 700, color: '#FFC107' }}>
                    {Math.round(print.chamber_temper)}
                  </Typography>
                </Box>
              )}
            </Box>
          </Box>

          {/* AMS info */}
          {printer?.status?.ams?.ams && (
            <Box sx={{ bgcolor: '#1e1e1e', borderRadius: 2, p: 1 }}>
              <Typography sx={{ fontSize: '0.7rem', color: '#888', mb: 0.3 }}>AMS</Typography>
              <Box sx={{ display: 'flex', gap: 0.3, flexWrap: 'wrap' }}>
                {printer.status.ams.ams.map((ams, i) =>
                  (ams.tray || []).map((t, j) => (
                    <Box
                      key={`${i}-${j}`}
                      sx={{
                        width: 20,
                        height: 20,
                        borderRadius: '50%',
                        bgcolor: (t.tray_color || '#333').substring(0, 7),
                        border: '1px solid #555',
                      }}
                    />
                  ))
                )}
              </Box>
            </Box>
          )}
        </Box>
      </Box>

      {/* ── Control Buttons ── */}
      <Box
        sx={{
          display: 'flex',
          gap: 1,
          px: 1,
          py: 0.8,
          bgcolor: '#1a1a1a',
          borderTop: '1px solid #333',
          flexShrink: 0,
        }}
      >
        {/* Pause/Resume */}
        {isRunning && (
          <TouchButton
            icon={<PauseIcon sx={{ fontSize: 28 }} />}
            label="暂停"
            color="#FFC107"
            onClick={() => sendCommand('pause')}
          />
        )}
        {isPaused && (
          <TouchButton
            icon={<PlayArrowIcon sx={{ fontSize: 28 }} />}
            label="继续"
            color="#4CAF50"
            onClick={() => sendCommand('resume')}
          />
        )}

        {/* Stop */}
        {(isRunning || isPaused) && (
          <TouchButton
            icon={<StopIcon sx={{ fontSize: 28 }} />}
            label="停止"
            color="#f44336"
            onClick={confirmStop}
          />
        )}

        {/* Light Toggle */}
        <TouchButton
          icon={<LightModeIcon sx={{ fontSize: 28 }} />}
          label="灯光"
          color="#9C27B0"
          onClick={async () => {
            const currentLight = print.lights_report?.[0]?.mode;
            const newState = currentLight === 'on' ? 'off' : 'on';
            await fetch(`${API}/printers/${serial}/light`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ state: newState }),
            });
          }}
        />
      </Box>
    </Box>
  );
}

// Large touch-friendly button component
function TouchButton({ icon, label, color, onClick, disabled }) {
  return (
    <Box
      onClick={disabled ? null : onClick}
      sx={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        py: 0.8,
        bgcolor: `${color}22`,
        border: `2px solid ${color}44`,
        borderRadius: 2,
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.4 : 1,
        userSelect: 'none',
        '&:active': { bgcolor: `${color}44`, transform: 'scale(0.97)' },
        transition: 'all 0.1s',
      }}
    >
      {icon}
      <Typography sx={{ fontSize: '0.6rem', mt: 0.3, color }}>{label}</Typography>
    </Box>
  );
}
