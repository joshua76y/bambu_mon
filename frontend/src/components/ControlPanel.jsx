import React, { useState } from 'react';
import {
  Box,
  Button,
  CircularProgress,
  Divider,
  Slider,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import StopIcon from '@mui/icons-material/Stop';
import LightModeIcon from '@mui/icons-material/LightMode';
import LightModeOffIcon from '@mui/icons-material/LightModeOff';
import SpeedIcon from '@mui/icons-material/Speed';
import ThermostatIcon from '@mui/icons-material/Thermostat';
import AirIcon from '@mui/icons-material/Air';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import BuildIcon from '@mui/icons-material/Build';

const API = '/api';

// Print speed labels
const SPEED_LABELS = ['最慢', '慢速', '快速', '最快'];

export default function ControlPanel({ serial, gcodeState }) {
  const [loading, setLoading] = useState(false);
  const [lightOn, setLightOn] = useState(null); // null=unknown, true=on, false=off
  const [speedLvl, setSpeedLvl] = useState(1);
  const [nozzleTemp, setNozzleTemp] = useState('');
  const [bedTemp, setBedTemp] = useState('');
  const [partFan, setPartFan] = useState(255);
  const [auxFan, setAuxFan] = useState(255);

  const isRunning = gcodeState === 'RUNNING';
  const isPaused = gcodeState === 'PAUSE';

  // ── Print Control ─────────────────────────────────────────

  const sendPrintCommand = async (cmd) => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/printers/${serial}/${cmd}`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!data.success) {
        console.error(`Failed to ${cmd}:`, data.error);
      }
    } catch (e) {
      console.error(`Error ${cmd}:`, e);
    } finally {
      setLoading(false);
    }
  };

  // ── Light Control ─────────────────────────────────────────

  const toggleLight = async () => {
    const newState = lightOn ? 'off' : 'on';
    setLoading(true);
    try {
      const res = await fetch(`${API}/printers/${serial}/light`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: newState }),
      });
      const data = await res.json();
      if (data.success) {
        setLightOn(newState === 'on');
      }
    } catch (e) {
      console.error('Light control error:', e);
    } finally {
      setLoading(false);
    }
  };

  const fetchLightState = async () => {
    try {
      const res = await fetch(`${API}/printers/${serial}/light`);
      const data = await res.json();
      setLightOn(data.state === 'on');
    } catch (e) {
      console.error('Failed to get light state:', e);
    }
  };

  // ── Speed Control ─────────────────────────────────────────

  const setSpeed = async (lvl) => {
    setSpeedLvl(lvl);
    setLoading(true);
    try {
      const res = await fetch(`${API}/printers/${serial}/speed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ speed_lvl: lvl }),
      });
      const data = await res.json();
      if (!data.success) {
        console.error('Failed to set speed:', data.error);
      }
    } catch (e) {
      console.error('Speed control error:', e);
    } finally {
      setLoading(false);
    }
  };

  // ── Temperature Control ────────────────────────────────────

  const setTemperature = async () => {
    const body = {};
    if (nozzleTemp) body.nozzle_temp = parseFloat(nozzleTemp);
    if (bedTemp) body.bed_temp = parseFloat(bedTemp);

    if (Object.keys(body).length === 0) return;

    setLoading(true);
    try {
      const res = await fetch(`${API}/printers/${serial}/temperature`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.success) {
        setNozzleTemp('');
        setBedTemp('');
      }
    } catch (e) {
      console.error('Temperature control error:', e);
    } finally {
      setLoading(false);
    }
  };

  // ── Fan Control ───────────────────────────────────────────

  const setFanSpeed = async (fanType, speed) => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/printers/${serial}/fan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fan_type: fanType, speed: Math.round(speed) }),
      });
      const data = await res.json();
      if (!data.success) {
        console.error('Failed to set fan:', data.error);
      }
    } catch (e) {
      console.error('Fan control error:', e);
    } finally {
      setLoading(false);
    }
  };

  // ── System Commands ──────────────────────────────────────

  const rebootPrinter = async () => {
    if (!window.confirm('确定要重启打印机吗？')) return;
    setLoading(true);
    try {
      const res = await fetch(`${API}/printers/${serial}/reboot`, {
        method: 'POST',
      });
      const data = await res.json();
      if (data.success) {
        alert('打印机正在重启...');
      }
    } catch (e) {
      console.error('Reboot error:', e);
    } finally {
      setLoading(false);
    }
  };

  const calibratePrinter = async () => {
    if (!window.confirm('确定要运行打印机校准吗？')) return;
    setLoading(true);
    try {
      const res = await fetch(`${API}/printers/${serial}/calibrate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bed_level: true, vibration: true, motor_noise: true }),
      });
      const data = await res.json();
      if (data.success) {
        alert('校准已启动...');
      }
    } catch (e) {
      console.error('Calibration error:', e);
    } finally {
      setLoading(false);
    }
  };

  // Fetch light state on mount
  React.useEffect(() => {
    fetchLightState();
  }, [serial]);

  return (
    <Box sx={{ mt: 1 }}>
      {loading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mb: 1 }}>
          <CircularProgress size={24} />
        </Box>
      )}

      {/* ── Print Controls ─────────────────────── */}
      <Typography variant="subtitle2" gutterBottom>
        打印控制
      </Typography>
      <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
        {isRunning && (
          <Button
            variant="contained"
            color="warning"
            startIcon={<PauseIcon />}
            onClick={() => sendPrintCommand('pause')}
            disabled={loading}
            size="large"
            fullWidth
          >
            暂停
          </Button>
        )}
        {isPaused && (
          <Button
            variant="contained"
            color="success"
            startIcon={<PlayArrowIcon />}
            onClick={() => sendPrintCommand('resume')}
            disabled={loading}
            size="large"
            fullWidth
          >
            恢复
          </Button>
        )}
        {(isRunning || isPaused) && (
          <Button
            variant="contained"
            color="error"
            startIcon={<StopIcon />}
            onClick={() => sendPrintCommand('stop')}
            disabled={loading}
            size="large"
            fullWidth
          >
            停止
          </Button>
        )}
      </Stack>

      <Divider sx={{ my: 1 }} />

      {/* ── Light Control ──────────────────────── */}
      <Typography variant="subtitle2" gutterBottom>
        灯光控制
      </Typography>
      <Button
        variant={lightOn ? 'contained' : 'outlined'}
        color={lightOn ? 'warning' : 'inherit'}
        startIcon={lightOn ? <LightModeIcon /> : <LightModeOffIcon />}
        onClick={toggleLight}
        disabled={loading || lightOn === null}
        size="large"
        fullWidth
        sx={{ mb: 2 }}
      >
        {lightOn === null ? '获取灯光状态...' : lightOn ? '关闭灯光' : '打开灯光'}
      </Button>

      <Divider sx={{ my: 1 }} />

      {/* ── Print Speed ────────────────────────── */}
      <Typography variant="subtitle2" gutterBottom>
        打印速度
      </Typography>
      <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
        {[0, 1, 2, 3].map((lvl) => (
          <Button
            key={lvl}
            variant={speedLvl === lvl ? 'contained' : 'outlined'}
            color={speedLvl === lvl ? 'primary' : 'inherit'}
            onClick={() => setSpeed(lvl)}
            disabled={loading}
            size="small"
            fullWidth
          >
            {SPEED_LABELS[lvl]}
          </Button>
        ))}
      </Stack>

      <Divider sx={{ my: 1 }} />

      {/* ── Temperature Control ────────────────── */}
      <Typography variant="subtitle2" gutterBottom>
        温度设置
      </Typography>
      <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
        <TextField
          label="喷嘴温度"
          type="number"
          value={nozzleTemp}
          onChange={(e) => setNozzleTemp(e.target.value)}
          size="small"
          fullWidth
          InputProps={{ endAdornment: '°C' }}
        />
        <TextField
          label="热床温度"
          type="number"
          value={bedTemp}
          onChange={(e) => setBedTemp(e.target.value)}
          size="small"
          fullWidth
          InputProps={{ endAdornment: '°C' }}
        />
      </Stack>
      <Button
        variant="contained"
        color="secondary"
        startIcon={<ThermostatIcon />}
        onClick={setTemperature}
        disabled={loading || (!nozzleTemp && !bedTemp)}
        size="large"
        fullWidth
        sx={{ mb: 2 }}
      >
        设置温度
      </Button>

      <Divider sx={{ my: 1 }} />

      {/* ── Fan Speed Control ─────────────────── */}
      <Typography variant="subtitle2" gutterBottom>
        风扇速度
      </Typography>
      <Box sx={{ mb: 1 }}>
        <Typography variant="caption">部分冷却风扇</Typography>
        <Slider
          value={partFan}
          onChange={(e, v) => setPartFan(v)}
          onChangeCommitted={(e, v) => {
            setPartFan(v);
            setFanSpeed('part', v);
          }}
          min={0}
          max={255}
          step={1}
          valueLabelDisplay="auto"
          size="small"
        />
      </Box>
      <Box sx={{ mb: 2 }}>
        <Typography variant="caption">辅助风扇</Typography>
        <Slider
          value={auxFan}
          onChange={(e, v) => setAuxFan(v)}
          onChangeCommitted={(e, v) => {
            setAuxFan(v);
            setFanSpeed('aux', v);
          }}
          min={0}
          max={255}
          step={1}
          valueLabelDisplay="auto"
          size="small"
        />
      </Box>

      <Divider sx={{ my: 1 }} />

      {/* ── System Commands (Danger Zone) ─────── */}
      <Typography variant="subtitle2" color="error" gutterBottom>
        系统命令
      </Typography>
      <Stack direction="row" spacing={1}>
        <Button
          variant="outlined"
          color="warning"
          startIcon={<BuildIcon />}
          onClick={calibratePrinter}
          disabled={loading}
          size="small"
          fullWidth
        >
          校准
        </Button>
        <Button
          variant="outlined"
          color="error"
          startIcon={<RestartAltIcon />}
          onClick={rebootPrinter}
          disabled={loading}
          size="small"
          fullWidth
        >
          重启
        </Button>
      </Stack>
    </Box>
  );
}
