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
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import SearchIcon from '@mui/icons-material/Search';

const API_BASE = '/api';

export default function PrinterSetup() {
  const [printers, setPrinters] = useState([]);
  const [discovered, setDiscovered] = useState([]);
  const [discovering, setDiscovering] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [ip, setIp] = useState('');
  const [serial, setSerial] = useState('');
  const [accessCode, setAccessCode] = useState('');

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
        setName('');
        setIp('');
        setSerial('');
        setAccessCode('');
        loadPrinters();
      }
    } catch (e) {
      console.error('Failed to add printer:', e);
    }
  };

  const handleDelete = async (serial) => {
    try {
      const res = await fetch(`${API_BASE}/printers/${serial}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        loadPrinters();
      }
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

  return (
    <Box sx={{ p: 2 }}>
      <Typography variant="h5" gutterBottom>
        打印机设置
      </Typography>

      {/* Discover printers */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            发现打印机
          </Typography>
          <Button
            variant="contained"
            startIcon={<SearchIcon />}
            onClick={handleDiscover}
            disabled={discovering}
            size="large"
            sx={{ mb: 2 }}
          >
            {discovering ? '扫描中...' : '扫描局域网'}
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

      {/* Add printer form */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            手动添加打印机
          </Typography>
          <Box component="form" onSubmit={handleAdd} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <TextField
              label="名称"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="如: X1 Carbon"
              fullWidth
              required
            />
            <TextField
              label="IP地址"
              value={ip}
              onChange={(e) => setIp(e.target.value)}
              placeholder="192.168.1.100"
              fullWidth
              required
            />
            <TextField
              label="序列号"
              value={serial}
              onChange={(e) => setSerial(e.target.value)}
              placeholder="SERIAL001"
              fullWidth
              required
            />
            <TextField
              label="Access Code"
              value={accessCode}
              onChange={(e) => setAccessCode(e.target.value)}
              placeholder="12345678"
              fullWidth
              required
              type="password"
            />
            <Button
              type="submit"
              variant="contained"
              startIcon={<AddIcon />}
              size="large"
            >
              添加打印机
            </Button>
          </Box>
        </CardContent>
      </Card>

      {/* Printer list */}
      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            已配置的打印机
          </Typography>
          {printers.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              尚未添加打印机
            </Typography>
          ) : (
            <List>
              {printers.map((p) => (
                <ListItem key={p.serial}>
                  <ListItemText
                    primary={`${p.name} (${p.serial})`}
                    secondary={`${p.ip} · ${p.connected ? '已连接' : '未连接'}`}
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
