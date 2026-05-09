import React, { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  IconButton,
  List,
  ListItem,
  ListItemSecondaryAction,
  ListItemText,
  TextField,
  Typography,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Alert,
  CircularProgress,
  Radio,
  ToggleButtonGroup,
  ToggleButton,
  Step,
  StepLabel,
  Stepper,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import SearchIcon from '@mui/icons-material/Search';
import CloudIcon from '@mui/icons-material/Cloud';
import PhoneIphoneIcon from '@mui/icons-material/PhoneIphone';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useTranslation } from 'react-i18next';

const API_BASE = '/api';

export default function PrinterSetup({ onKioskToggle }) {
  const { t } = useTranslation();
  const [printers, setPrinters] = useState([]);
  const [discovered, setDiscovered] = useState([]);
  const [discovering, setDiscovering] = useState(false);

  // ── Local Add Form ──
  const [name, setName] = useState('');
  const [ip, setIp] = useState('');
  const [serial, setSerial] = useState('');
  const [accessCode, setAccessCode] = useState('');

  // ── Cloud State ──
  const [cloudEmail, setCloudEmail] = useState('');
  const [cloudPassword, setCloudPassword] = useState('');
  const [cloudRegion, setCloudRegion] = useState('Global');
  const [cloudStep, setCloudStep] = useState(0); // 0=form, 1=code/2fa, 2=devices
  const [cloudVerifyType, setCloudVerifyType] = useState('code');
  const [cloudCode, setCloudCode] = useState('');
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState('');
  const [cloudDevices, setCloudDevices] = useState([]);
  const [cloudSelected, setCloudSelected] = useState(null);

  const loadPrinters = async () => {
    try {
      const res = await fetch(`${API_BASE}/printers`);
      const data = await res.json();
      setPrinters(data.printers || []);
    } catch (e) {
      console.error('Failed to load printers:', e);
    }
  };

  useEffect(() => {
    loadPrinters();
  }, []);

  // ── Local Discovery ──
  const handleDiscover = async () => {
    setDiscovering(true);
    try {
      const res = await fetch(`${API_BASE}/printers/discover`);
      const data = await res.json();
      setDiscovered(data.printers || []);
    } catch (e) {
      console.error('Discovery failed:', e);
    } finally {
      setDiscovering(false);
    }
  };

  // ── Local Add ──
  const handleAdd = async (e) => {
    e.preventDefault();
    if (!name || !ip || !serial || !accessCode) return;
    try {
      const res = await fetch(`${API_BASE}/printers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, serial, ip, access_code: accessCode }),
      });
      const data = await res.json();
      if (data.success) {
        setName(''); setIp(''); setSerial(''); setAccessCode('');
        loadPrinters();
      }
    } catch (e) {
      console.error('Failed to add printer:', e);
    }
  };

  const handleDelete = async (serial) => {
    try {
      const res = await fetch(`${API_BASE}/printers/${serial}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) loadPrinters();
    } catch (e) {
      console.error('Failed to delete printer:', e);
    }
  };

  const handleAddDiscovered = (p) => {
    setName(p.name || `Printer ${p.serial}`);
    setIp(p.ip);
    setSerial(p.serial);
    setAccessCode('');
  };

  // ── Cloud Login ──
  const handleCloudLogin = async () => {
    if (!cloudEmail || !cloudPassword) return;
    setCloudLoading(true);
    setCloudError('');
    try {
      const res = await fetch(`${API_BASE}/cloud/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cloudEmail, password: cloudPassword, region: cloudRegion }),
      });
      const data = await res.json();

      if (data.result === 'success') {
        setCloudDevices(data.devices || []);
        setCloudStep(2);
      } else if (data.result === 'verify_code_required') {
        setCloudVerifyType('code');
        setCloudStep(1);
      } else if (data.result === 'tfa_required') {
        setCloudVerifyType('tfa');
        setCloudStep(1);
      } else {
        setCloudError(data.message || t('cloud.loginFailed'));
      }
    } catch (e) {
      setCloudError('Network error');
    } finally {
      setCloudLoading(false);
    }
  };

  // ── Cloud Verify ──
  const handleCloudVerify = async () => {
    if (!cloudCode) return;
    setCloudLoading(true);
    setCloudError('');
    try {
      const res = await fetch(`${API_BASE}/cloud/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cloudCode, verify_type: cloudVerifyType }),
      });
      const data = await res.json();

      if (data.result === 'success') {
        setCloudDevices(data.devices || []);
        setCloudStep(2);
      } else if (data.result === 'code_expired') {
        setCloudError(t('cloud.codeExpired'));
        // Auto-request new code
        await fetch(`${API_BASE}/cloud/request-code`, { method: 'POST' });
      } else if (data.result === 'code_incorrect') {
        setCloudError(t('cloud.codeIncorrect'));
      } else {
        setCloudError(data.message || 'Verification failed');
      }
    } catch (e) {
      setCloudError('Network error');
    } finally {
      setCloudLoading(false);
    }
  };

  // ── Cloud Add Printer ──
  const handleCloudAdd = async () => {
    if (!cloudSelected) return;
    setCloudLoading(true);
    try {
      const res = await fetch(`${API_BASE}/cloud/add`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cloudSelected.name,
          serial: cloudSelected.dev_id,
          ip: cloudSelected.dev_id,
          access_code: cloudSelected.dev_access_code,
          cloud_mode: true,
          cloud_host: '',
        }),
      });
      const data = await res.json();
      if (data.success) {
        loadPrinters();
        setCloudStep(0);
        setCloudSelected(null);
        setCloudEmail('');
        setCloudPassword('');
        setCloudCode('');
      }
    } catch (e) {
      setCloudError('Add failed');
    } finally {
      setCloudLoading(false);
    }
  };

  return (
    <Box sx={{ p: 2 }}>
      <Typography variant="h5" gutterBottom>
        设置
      </Typography>

      {/* ═══════════════════════════════════════════════════
         Kiosk Mode Toggle
         ═══════════════════════════════════════════════════ */}
      <Card sx={{ mb: 3 }}>
        <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <PhoneIphoneIcon sx={{ fontSize: 40, color: '#90CAF9' }} />
          <Box sx={{ flexGrow: 1 }}>
            <Typography variant="h6" gutterBottom>
              {t('kiosk.title')}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t('kiosk.description')}
            </Typography>
          </Box>
          <Button
            variant="contained"
            color="primary"
            onClick={onKioskToggle}
            startIcon={<PhoneIphoneIcon />}
            size="large"
          >
            {t('kiosk.enable')}
          </Button>
        </CardContent>
      </Card>

      {/* ═══════════════════════════════════════════════════
         Cloud Add Printer
         ═══════════════════════════════════════════════════ */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
            <CloudIcon color="primary" />
            <Typography variant="h6">{t('cloud.loginTitle')}</Typography>
          </Box>

          {/* Step indicator */}
          <Stepper activeStep={cloudStep} sx={{ mb: 2, '& .MuiStepLabel-label': { fontSize: '0.8rem' } }}>
            <Step><StepLabel>{t('cloud.login')}</StepLabel></Step>
            <Step><StepLabel>{cloudVerifyType === 'tfa' ? t('cloud.tfaTitle') : t('cloud.codeTitle')}</StepLabel></Step>
            <Step><StepLabel>{t('cloud.selectPrinter')}</StepLabel></Step>
          </Stepper>

          {cloudError && (
            <Alert severity="error" sx={{ mb: 2, fontSize: '0.85rem' }} onClose={() => setCloudError('')}>
              {cloudError}
            </Alert>
          )}

          {/* Step 0: Login Form */}
          {cloudStep === 0 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <TextField
                label={t('cloud.email')}
                value={cloudEmail}
                onChange={(e) => setCloudEmail(e.target.value)}
                placeholder="user@example.com"
                fullWidth
                type="email"
              />
              <TextField
                label={t('cloud.password')}
                value={cloudPassword}
                onChange={(e) => setCloudPassword(e.target.value)}
                placeholder="******"
                fullWidth
                type="password"
              />
              <FormControl fullWidth>
                <InputLabel>{t('cloud.region')}</InputLabel>
                <Select
                  value={cloudRegion}
                  label={t('cloud.region')}
                  onChange={(e) => setCloudRegion(e.target.value)}
                >
                  <MenuItem value="Global">{t('cloud.regionGlobal')}</MenuItem>
                  <MenuItem value="China">{t('cloud.regionChina')}</MenuItem>
                </Select>
              </FormControl>
              <Button
                variant="contained"
                color="primary"
                onClick={handleCloudLogin}
                disabled={cloudLoading || !cloudEmail || !cloudPassword}
                startIcon={cloudLoading ? <CircularProgress size={20} /> : <CloudIcon />}
                size="large"
              >
                {cloudLoading ? t('cloud.loggingIn') : t('cloud.login')}
              </Button>
            </Box>
          )}

          {/* Step 1: Verify Code / 2FA */}
          {cloudStep === 1 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Typography variant="subtitle1">
                {cloudVerifyType === 'tfa' ? t('cloud.tfaTitle') : t('cloud.codeTitle')}
              </Typography>
              <TextField
                label={cloudVerifyType === 'tfa' ? t('cloud.tfaPlaceholder') : t('cloud.codePlaceholder')}
                value={cloudCode}
                onChange={(e) => setCloudCode(e.target.value)}
                fullWidth
                placeholder="123456"
              />
              <Button
                variant="contained"
                color="primary"
                onClick={handleCloudVerify}
                disabled={cloudLoading || !cloudCode}
                startIcon={cloudLoading ? <CircularProgress size={20} /> : <CheckCircleIcon />}
                size="large"
              >
                {cloudVerifyType === 'tfa' ? t('cloud.verifyTfa') : t('cloud.verifyCode')}
              </Button>
              <Button
                variant="text"
                size="small"
                onClick={() => { setCloudStep(0); setCloudError(''); }}
              >
                返回登录
              </Button>
            </Box>
          )}

          {/* Step 2: Select Device */}
          {cloudStep === 2 && (
            <Box>
              {cloudDevices.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  {t('cloud.noDevices')}
                </Typography>
              ) : (
                <List dense>
                  {cloudDevices.map((d) => (
                    <ListItem
                      key={d.dev_id}
                      button
                      selected={cloudSelected?.dev_id === d.dev_id}
                      onClick={() => setCloudSelected(d)}
                      sx={{
                        border: cloudSelected?.dev_id === d.dev_id ? '1px solid #4CAF50' : '1px solid transparent',
                        borderRadius: 1,
                        mb: 0.5,
                      }}
                    >
                      <Radio
                        checked={cloudSelected?.dev_id === d.dev_id}
                        sx={{ mr: 1 }}
                      />
                      <ListItemText
                        primary={`${d.name} (${d.dev_product_name || '未知型号'})`}
                        secondary={`${d.dev_id} · ${d.online ? '在线' : '离线'}`}
                      />
                    </ListItem>
                  ))}
                </List>
              )}
              {cloudSelected && (
                <Button
                  variant="contained"
                  color="success"
                  fullWidth
                  onClick={handleCloudAdd}
                  disabled={cloudLoading}
                  startIcon={cloudLoading ? <CircularProgress size={20} /> : <AddIcon />}
                  size="large"
                  sx={{ mt: 1 }}
                >
                  {t('cloud.addToLocal')}: {cloudSelected.name}
                </Button>
              )}
              <Button
                variant="text"
                size="small"
                onClick={() => { setCloudStep(0); setCloudError(''); setCloudSelected(null); }}
                sx={{ mt: 1 }}
              >
                更换账号
              </Button>
            </Box>
          )}
        </CardContent>
      </Card>

      {/* ═══════════════════════════════════════════════════
         Discover (LAN)
         ═══════════════════════════════════════════════════ */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            {t('printer.discover')}
          </Typography>
          <Button
            variant="contained"
            startIcon={<SearchIcon />}
            onClick={handleDiscover}
            disabled={discovering}
            size="large"
            sx={{ mb: 2 }}
          >
            {discovering ? '扫描中...' : t('printer.discover')}
          </Button>
          {discovered.length > 0 && (
            <List dense>
              {discovered.map((p) => (
                <ListItem key={p.serial} button onClick={() => handleAddDiscovered(p)}>
                  <ListItemText
                    primary={`${p.name || 'Unknown'} (${p.serial})`}
                    secondary={`${p.ip}:${p.port}`}
                  />
                </ListItem>
              ))}
            </List>
          )}
          {discovered.length === 0 && !discovering && (
            <Typography variant="body2" color="text.secondary">
              点击扫描按钮发现局域网中的拓竹打印机
            </Typography>
          )}
        </CardContent>
      </Card>

      {/* ═══════════════════════════════════════════════════
         Manual Add
         ═══════════════════════════════════════════════════ */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            {t('printer.add')}
          </Typography>
          <Box component="form" onSubmit={handleAdd} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <TextField label={t('printer.name')} value={name} onChange={(e) => setName(e.target.value)} placeholder="如: X1 Carbon" fullWidth required />
            <TextField label="IP地址" value={ip} onChange={(e) => setIp(e.target.value)} placeholder="192.168.1.100" fullWidth required />
            <TextField label={t('printer.serial')} value={serial} onChange={(e) => setSerial(e.target.value)} placeholder="SERIAL001" fullWidth required />
            <TextField label="Access Code" value={accessCode} onChange={(e) => setAccessCode(e.target.value)} placeholder="12345678" fullWidth required type="password" />
            <Button type="submit" variant="contained" startIcon={<AddIcon />} size="large">{t('printer.add')}</Button>
          </Box>
        </CardContent>
      </Card>

      {/* ═══════════════════════════════════════════════════
         Printer List
         ═══════════════════════════════════════════════════ */}
      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            已配置的打印机
          </Typography>
          {printers.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              {t('printer.noPrinters')}
            </Typography>
          ) : (
            <List>
              {printers.map((p) => (
                <ListItem key={p.serial}>
                  <ListItemText
                    primary={`${p.name} (${p.serial})${p.cloud_mode ? ' ☁️' : ''}`}
                    secondary={`${p.ip} · ${p.connected ? '已连接' : '未连接'}${p.cloud_mode ? ' · 云模式' : ''}`}
                  />
                  <IconButton edge="end" onClick={() => handleDelete(p.serial)}>
                    <DeleteIcon />
                  </IconButton>
                </ListItem>
              ))}
            </List>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
