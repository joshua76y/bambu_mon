import React from 'react';
import { Box, LinearProgress, Typography } from '@mui/material';
import { formatTime } from '../utils/constants';

export default function PrintProgress({ percent, remainingTime, layerNum, totalLayerNum }) {
  const progress = percent !== undefined && percent !== null ? Math.min(percent, 100) : 0;
  const timeStr = formatTime(remainingTime);

  return (
    <Box sx={{ width: '100%', mt: 1, mb: 1 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
        <Typography variant="body2" color="text.secondary">
          {progress.toFixed(1)}%
        </Typography>
        {remainingTime > 0 && (
          <Typography variant="body2" color="text.secondary">
            剩余 {timeStr}
          </Typography>
        )}
      </Box>
      <LinearProgress
        variant="determinate"
        value={progress}
        sx={{
          height: 12,
          borderRadius: 6,
          backgroundColor: '#333',
          '& .MuiLinearProgress-bar': {
            borderRadius: 6,
            background: 'linear-gradient(90deg, #4CAF50, #81C784)',
          },
        }}
      />
      {layerNum !== undefined && layerNum !== null && totalLayerNum > 0 && (
        <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
          层数: {layerNum} / {totalLayerNum}
        </Typography>
      )}
    </Box>
  );
}
