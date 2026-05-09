import { STATUS_COLORS } from '../theme';

// Printer gcode state mapping
export const PRINTER_STATES = {
  IDLE: 'IDLE',
  RUNNING: 'RUNNING',
  PAUSE: 'PAUSE',
  FINISH: 'FINISH',
  FAILED: 'FAILED',
};

// Human-readable labels for printer states
export const STATE_LABELS = {
  IDLE: '空闲',
  RUNNING: '打印中',
  PAUSE: '已暂停',
  FINISH: '已完成',
  FAILED: '失败',
};

// Speed levels
export const SPD_LABELS = {
  0: '静音',
  1: '标准',
  2: '竞技',
  3: '狂暴',
};

export function getStateColor(state) {
  return STATUS_COLORS[state] || '#757575';
}

export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) {
    return `${h}h ${m}m`;
  }
  return `${m}m`;
}

export function formatTemperature(temp) {
  if (temp === undefined || temp === null) return '--';
  return temp.toFixed(1);
}
