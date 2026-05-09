import React from 'react';
import { Badge } from '@mui/material';
import CircleIcon from '@mui/icons-material/Circle';

// Status color mapping
const STATUS_CONFIG = {
  IDLE:    { color: '#757575', label: '空闲' },
  RUNNING: { color: '#4caf50', label: '打印中' },
  PAUSE:   { color: '#ff9800', label: '已暂停' },
  FINISH:   { color: '#2196f3', label: '已完成' },
  FAILED:   { color: '#f44336', label: '失败' },
  PREPARE:  { color: '#ff9800', label: '准备中' },
  // Partial/filament change states
  PAUSE_PAUSE:  { color: '#ff9800', label: '暂停中' },
  // Slicing or transferring
  SLICING: { color: '#ff9800', label: '切片中' },
  TRANSFERING: { color: '#2196f3', label: '传输中' },
};

export default function StatusBadge({ state }) {
  const config = STATUS_CONFIG[state] || { color: '#757575', label: state || '未知' };

  return (
    <Badge
      badgeContent={config.label}
      sx={{
        '& .MuiBadge-badge': {
          bgcolor: config.color,
          color: '#fff',
          fontSize: '0.75rem',
          px: 1,
          minWidth: 'auto',
          height: 24,
        },
      }}
    >
      <CircleIcon sx={{ fontSize: 12, color: config.color, opacity: 0 }} />
    </Badge>
  );
}
