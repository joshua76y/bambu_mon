import React from 'react';
import { Grid } from '@mui/material';
import PrinterCard from './PrinterCard';

export default function PrinterGrid({ printers, onPrinterClick }) {
  if (!printers || Object.keys(printers).length === 0) {
    return null;
  }

  return (
    <Grid container spacing={2}>
      {Object.entries(printers).map(([serial, info]) => (
        <Grid item xs={12} sm={6} md={4} lg={3} key={serial}>
          <PrinterCard
            info={{ ...info, serial }}
            onClick={() => onPrinterClick && onPrinterClick(serial)}
          />
        </Grid>
      ))}
    </Grid>
  );
}
