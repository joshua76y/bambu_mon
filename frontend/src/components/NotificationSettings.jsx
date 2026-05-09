import React, { useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  FormControl,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material';
import { useTranslation } from 'react-i18next';

const API = '/api';

export default function NotificationSettings({ printers }) {
  const { t } = useTranslation();
  const [serial, setSerial] = useState('');
  const [type, setType] = useState('webhook');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [chatId, setChatId] = useState('');
  const [botToken, setBotToken] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!serial) return;
    setSaving(true);
    try {
      const payload = {
        type,
        webhook_url: webhookUrl || undefined,
        chat_id: chatId || undefined,
        bot_token: botToken || undefined,
      };
      const res = await fetch(`${API}/printers/${serial}/notify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        alert(t('notify.title') + ': 保存成功');
      }
    } catch (e) {
      console.error('Failed to save notification settings:', e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box sx={{ p: { xs: 1, md: 2 } }}>
      <Typography variant="h5" gutterBottom>
        {t('notify.title')}
      </Typography>

      {/* Select Printer */}
      <FormControl fullWidth sx={{ mb: 2 }}>
        <Typography variant="subtitle2" gutterBottom>
          {t('app.monitor')} (Printer)
        </Typography>
        <Select
          value={serial}
          onChange={(e) => setSerial(e.target.value)}
          displayEmpty
          fullWidth
        >
          <MenuItem value="">-- 选择打印机 --</MenuItem>
          {printers.map(p => (
            <MenuItem key={p.serial} value={p.serial}>
              {p.name || p.serial}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      {/* Notification Type */}
      <FormControl fullWidth sx={{ mb: 2 }}>
        <Typography variant="subtitle2" gutterBottom>
          {t('notify.type')}
        </Typography>
        <Select
          value={type}
          onChange={(e) => setType(e.target.value)}
          fullWidth
        >
          <MenuItem value="webhook">Webhook</MenuItem>
          <MenuItem value="wechat">{t('notify.wechat')}</MenuItem>
          <MenuItem value="telegram">{t('notify.telegram')}</MenuItem>
        </Select>
      </FormControl>

      {/* Webhook URL */}
      <TextField
        label={t('notify.webhookUrl')}
        value={webhookUrl}
        onChange={(e) => setWebhookUrl(e.target.value)}
        fullWidth
        sx={{ mb: 2 }}
      />

      {/* Telegram Fields */}
      {type === 'telegram' && (
        <>
          <TextField
            label={t('notify.botToken')}
            value={botToken}
            onChange={(e) => setBotToken(e.target.value)}
            fullWidth
            sx={{ mb: 2 }}
          />
          <TextField
            label={t('notify.chatId')}
            value={chatId}
            onChange={(e) => setChatId(e.target.value)}
            fullWidth
            sx={{ mb: 2 }}
          />
        </>
      )}

      {/* Save Button */}
      <Button
        variant="contained"
        onClick={handleSave}
        disabled={saving || !serial}
        size="large"
        fullWidth
      >
        {t('notify.save')}
      </Button>
    </Box>
  );
}
