import React, { useEffect, useState } from 'react';
import {
  Badge,
  BarChartIcon,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  Grid,
  IconButton,
  Tooltip,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import VideocamIcon from '@mui/icons-material/Videocam';
import VideocamOffIcon from '@mui/icons-material/VideocamOff';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import StopIcon from '@mui/icons-material/Stop';
import { useTranslation } from 'react-i18next';
import i18n from '../i18n';

const API = '/api';

export default function PrinterDetail({ serial, onBack }) {
  const { t } = useTranslation();
  const [printer, setPrinter] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cameraRunning, setCameraRunning] = useState(false);
  const [cameraFrame, setCameraFrame] = useState(null);
  const [cameraInterval, setCameraInterval] = useState(null);

  // Fetch printer details
  const fetchPrinter = async () => {
    try {
      const res = await fetch(`${API}/printers`);
      const data = await res.json();
      const found = (data.printers || []).find(p => p.serial === serial);
      setPrinter(found || null);
    } catch (e) {
      console.error('Failed to fetch printer:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPrinter();
    const interval = setInterval(fetchPrinter, 5000);
    return () => clearInterval(interval);
  }, [serial]);

  // Camera frame fetching
  const fetchCameraFrame = async () => {
    try {
      const res = await fetch(`${API}/printers/${serial}/camera`);
      const data = await res.json();
      if (data.frame) {
        setCameraFrame(`data:image/jpeg;base64,${data.frame}`);
      } else {
        setCameraFrame(null);
      }
    } catch (e) {
      console.error('Camera frame error:', e);
    }
  };

  // Start/stop camera
  const toggleCamera = async () => {
    if (cameraRunning) {
      // Stop camera
      await fetch(`${API}/printers/${serial}/camera/stop`, { method: 'POST' });
      setCameraRunning(false);
      if (cameraInterval) {
        clearInterval(cameraInterval);
        setCameraInterval(null);
      }
      setCameraFrame(null);
    } else {
      // Start camera
      const res = await fetch(`${API}/printers/${serial}/camera/start`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setCameraRunning(true);
        // Fetch frame every 2 seconds
        const intervalId = setInterval(fetchCameraFrame, 2000);
        setCameraInterval(intervalId);
      }
    }
  };

  useEffect(() => {
    return () => {
      if (cameraInterval) clearInterval(cameraInterval);
    };
  }, [cameraInterval]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!printer) {
    return (
      <Box sx={{ p: 2 }}>
        <Button startIcon={<ArrowBackIcon />} onClick={onBack}>
          {t('app.monitor')}
        </Button>
        <Typography variant="h6" color="error" sx={{ mt: 2 }}>
          Printer not found
        </Typography>
      </Box>
    );
  }

  const print = printer.status?.print || {};
  const gcodeState = print.gcode_state || 'IDLE';
  const isRunning = gcodeState === 'RUNNING';
  const isPaused = gcodeState === 'PAUSE';

  const sendCommand = async (cmd) => {
    setLoading(true);
    try {
      await fetch(`${API}/printers/${serial}/${cmd}`, { method: 'POST' });
    } catch (e) {
      console.error(`Failed to ${cmd}:`, e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{ p: { xs: 1, md: 2 } }}>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 2, gap: 1 }}>
        <IconButton onClick={onBack}>
          <ArrowBackIcon />
        </IconButton>
        <Typography variant="h5" sx={{ flexGrow: 1 }}>
          {printer.name || serial}
        </Typography>
        <Chip
          label={t(`status.${gcodeState}`) || gcodeState}
          color={isRunning ? 'success' : isPaused ? 'warning' : 'default'}
        />
      </Box>

      <Grid container spacing={2}>
        {/* Left: Camera */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                <VideocamIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
                {t('camera.title')}
              </Typography>
              <Box
                sx={{
                  bgcolor: '#000',
                  borderRadius: 1,
                  minHeight: 300,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {cameraFrame ? (
                  <img
                    src={cameraFrame}
                    alt="Camera"
                    style={{ maxWidth: '100%', maxHeight: 400 }}
                  />
                ) : (
                  <Typography color="text.secondary">
                    {cameraRunning ? t('camera.noSignal') : t('camera.start')}
                  </Typography>
                )}
              </Box>
              <Button
                fullWidth
                variant={cameraRunning ? 'outlined' : 'contained'}
                color={cameraRunning ? 'error' : 'primary'}
                startIcon={cameraRunning ? <VideocamOffIcon /> : <VideocamIcon />}
                onClick={toggleCamera}
                sx={{ mt: 1 }}
              >
                {cameraRunning ? t('camera.stop') : t('camera.start')}
              </Button>
            </CardContent>
          </Card>
        </Grid>

        {/* Right: Controls & Status */}
        <Grid item xs={12} md={6}>
          {/* Print Controls */}
          <Card sx={{ mb: 2 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                {t('control.printControl')}
              </Typography>
              <Box sx={{ display: 'flex', gap: 1 }}>
                {isRunning && (
                  <Button
                    fullWidth
                    variant="contained"
                    color="warning"
                    startIcon={<PauseIcon />}
                    onClick={() => sendCommand('pause')}
                  >
                    {t('control.pause')}
                  </Button>
                )}
                {isPaused && (
                  <Button
                    fullWidth
                    variant="contained"
                    color="success"
                    startIcon={<PlayArrowIcon />}
                    onClick={() => sendCommand('resume')}
                  >
                    {t('control.resume')}
                  </Button>
                )}
                {(isRunning || isPaused) && (
                  <Button
                    fullWidth
                    variant="contained"
                    color="error"
                    startIcon={<StopIcon />}
                    onClick={() => {
                      if (window.confirm(t('control.confirmStop'))) {
                        sendCommand('stop');
                      }
                    }}
                  >
                    {t('control.stop')}
                  </Button>
                )}
              </Box>
            </CardContent>
          </Card>

          {/* Print Info */}
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                {t('app.history')}
              </Typography>
              {print.gcode_file && (
                <Typography variant="body2" color="text.secondary">
                  📄 {print.subtask_name || print.gcode_file}
                </Typography>
              )}
              {print.mc_percent !== undefined && (
                <Box sx={{ mt: 1 }}>
                  <Typography variant="body2">
                    {t('app.monitor')}: {print.mc_percent}%
                  </Typography>
                </Box>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
