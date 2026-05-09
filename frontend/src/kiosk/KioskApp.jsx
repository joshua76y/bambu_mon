import React, { useEffect, useRef, useState } from 'react';
import { Box, CircularProgress, Typography } from '@mui/material';
import PrinterOverview from './PrinterOverview';
import PrinterKioskDetail from './PrinterKioskDetail';

const WS_URL = `ws://${window.location.host}/ws`;

export default function KioskApp({ onExitKiosk }) {
  const [printers, setPrinters] = useState({});
  const [connected, setConnected] = useState(false);
  const [activeSerial, setActiveSerial] = useState(null);
  const wsRef = useRef(null);

  // WebSocket connection
  useEffect(() => {
    let reconnectTimer;

    const connect = () => {
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'initial_status') {
            setPrinters(data.printers || {});
          } else if (data.type === 'printer_status') {
            setPrinters((prev) => ({
              ...prev,
              [data.serial]: {
                status: data.data,
                connected: data.connected,
                name: data.name,
                ip: data.ip,
                cloud_mode: data.cloud_mode || false,
              },
            }));
          }
        } catch (e) {
          console.error('WS parse error:', e);
        }
      };

      ws.onclose = () => {
        setConnected(false);
        reconnectTimer = setTimeout(connect, 3000);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();
    return () => {
      clearTimeout(reconnectTimer);
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  const handleBack = () => setActiveSerial(null);

  if (activeSerial && printers[activeSerial]) {
    return (
      <PrinterKioskDetail
        serial={activeSerial}
        printer={printers[activeSerial]}
        onBack={handleBack}
      />
    );
  }

  return (
    <PrinterOverview
      printers={printers}
      connected={connected}
      onPrinterClick={(serial) => setActiveSerial(serial)}
      onExitKiosk={onExitKiosk}
    />
  );
}
