import React, { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  List,
  ListItem,
  ListItemText,
  Typography,
} from '@mui/material';
import { useTranslation } from 'react-i18next';

const API = '/api';

export default function PrintHistory({ printers }) {
  const { t } = useTranslation();
  const [history, setHistory] = useState({});
  const [clearDialog, setClearDialog] = useState(false);
  const [clearSerial, setClearSerial] = useState(null);

  const fetchAllHistory = async () => {
    const result = {};
    for (const p of printers) {
      try {
        const res = await fetch(`${API}/printers/${p.serial}/history`);
        const data = await res.json();
        result[p.serial] = data.history || [];
      } catch (e) {
        console.error('Failed to fetch history:', e);
      }
    }
    setHistory(result);
  };

  useEffect(() => {
    if (printers.length > 0) {
      fetchAllHistory();
    }
  }, [printers]);

  const handleClear = async (serial) => {
    try {
      await fetch(`${API}/printers/${serial}/history`, { method: 'DELETE' });
      setClearDialog(false);
      fetchAllHistory();
    } catch (e) {
      console.error('Failed to clear history:', e);
    }
  };

  const formatTime = (timestamp) => {
    if (!timestamp) return '-';
    return new Date(timestamp * 1000).toLocaleString();
  };

  const getStatusLabel = (status) => {
    if (status === 'FINISH') return t('status.FINISH') || 'Completed';
    if (status === 'FAILED') return t('status.FAILED') || 'Failed';
    return status || 'Running';
  };

  return (
    <Box sx={{ p: { xs: 1, md: 2 } }}>
      <Typography variant="h5" gutterBottom>
        {t('history.title')}
      </Typography>

      {Object.keys(history).length === 0 && (
        <Typography color="text.secondary">
          {t('history.noHistory')}
        </Typography>
      )}

      {Object.entries(history).map(([serial, records]) => (
        <Card key={serial} sx={{ mb: 2 }}>
          <CardContent>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
              <Typography variant="h6">
                {printers.find(p => p.serial === serial)?.name || serial}
              </Typography>
              <Button
                size="small"
                color="error"
                onClick={() => {
                  setClearSerial(serial);
                  setClearDialog(true);
                }}
              >
                {t('history.clear')}
              </Button>
            </Box>

            {records.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                {t('history.noHistory')}
              </Typography>
            ) : (
              <List dense>
                {records.map((rec, idx) => (
                  <ListItem key={idx}>
                    <ListItemText
                      primary={rec.subtask || rec.file || 'Unknown'}
                      secondary={`${t('history.startTime')}: ${formatTime(rec.start_time)} | ${t('history.status')}: ${getStatusLabel(rec.status)}`}
                    />
                  </ListItem>
                ))}
              </List>
            )}
          </CardContent>
        </Card>
      ))}

      {/* Clear Confirmation Dialog */}
      <Dialog open={clearDialog} onClose={() => setClearDialog(false)}>
        <DialogTitle>{t('history.confirmClear')}</DialogTitle>
        <DialogActions>
          <Button onClick={() => setClearDialog(false)}>Cancel</Button>
          <Button
            color="error"
            onClick={() => handleClear(clearSerial)}
          >
            {t('history.clear')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
