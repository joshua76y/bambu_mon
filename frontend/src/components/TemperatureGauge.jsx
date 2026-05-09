import React from 'react';
import { Box, Typography } from '@mui/material';
import { formatTemperature } from '../utils/constants';

/**
 * Display nozzle or bed temperature with target.
 * Props: label, current, target, color
 */
export default function TemperatureGauge({ label, current, target, color }) {
  const currentTemp = formatTemperature(current);
  const targetTemp = formatTemperature(target);

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        p: 1,
        minWidth: 100,
      }}
    >
      <Typography variant="body2" color="text.secondary" gutterBottom>
        {label}
      </Typography>
      <Box sx={{ position: 'relative', display: 'inline-flex' }}>
        <svg width={80} height={80} viewBox="0 0 80 80">
          {/* Background arc */}
          <circle
            cx={40}
            cy={40}
            r={32}
            fill="none"
            stroke="#333"
            strokeWidth={6}
          />
          {/* Temperature arc - simplified as a semi-circle */}
          {current !== null && current !== undefined && (
            <circle
              cx={40}
              cy={40}
              r={32}
              fill="none"
              stroke={color || '#4CAF50'}
              strokeWidth={6}
              strokeDasharray={`${((current / 300) * 201).toFixed(0)} 201`}
              strokeLinecap="round"
              transform="rotate(-90 40 40)"
              opacity={0.8}
            />
          )}
          {/* Temperature text */}
          <text
            x={40}
            y={36}
            textAnchor="middle"
            fill="#fff"
            fontSize={22}
            fontWeight="bold"
          >
            {currentTemp}
          </text>
          <text x={40} y={54} textAnchor="middle" fill="#888" fontSize={12}>
            °C
          </text>
        </svg>
      </Box>
      <Typography variant="caption" color="text.secondary">
        目标: {targetTemp}°C
      </Typography>
    </Box>
  );
}
