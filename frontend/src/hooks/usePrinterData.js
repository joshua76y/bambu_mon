import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * WebSocket hook for real-time printer data.
 * Returns { printers, connected, error }
 */
export default function usePrinterData() {
  const [printers, setPrinters] = useState({});
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState(null);
  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const mountedRef = useRef(true);

  const getWsUrl = useCallback(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    return `${protocol}//${host}/ws`;
  }, []);

  const connect = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;

    try {
      const ws = new WebSocket(getWsUrl());

      ws.onopen = () => {
        if (!mountedRef.current) return;
        setConnected(true);
        setError(null);
      };

      ws.onclose = () => {
        if (!mountedRef.current) return;
        setConnected(false);
        // Attempt reconnect after delay
        reconnectTimerRef.current = setTimeout(() => {
          if (mountedRef.current) connect();
        }, 3000);
      };

      ws.onerror = () => {
        if (!mountedRef.current) return;
        setError('WebSocket connection error');
      };

      ws.onmessage = (event) => {
        if (!mountedRef.current) return;
        try {
          const data = JSON.parse(event.data);

          if (data.type === 'initial_status') {
            const printersData = {};
            if (data.printers) {
              Object.entries(data.printers).forEach(([serial, info]) => {
                printersData[serial] = {
                  status: info.status || {},
                  connected: info.connected || false,
                  name: info.name || serial,
                  ip: info.ip || '',
                };
              });
            }
            setPrinters(printersData);
          } else if (data.type === 'printer_status') {
            setPrinters((prev) => {
              const existing = prev[data.serial] || {};
              return {
                ...prev,
                [data.serial]: {
                  status: data.data || {},
                  connected: data.connected !== false,
                  name: data.name || existing.name || data.serial,
                  ip: data.ip || existing.ip || '',
                },
              };
            });
          }
        } catch (e) {
          // Ignore parse errors for non-JSON messages
        }
      };

      wsRef.current = ws;
    } catch (e) {
      setError('Failed to create WebSocket connection');
    }
  }, [getWsUrl]);

  useEffect(() => {
    mountedRef.current = true;
    connect();

    return () => {
      mountedRef.current = false;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect]);

  return { printers, connected, error };
}
