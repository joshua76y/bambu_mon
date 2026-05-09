import React, { useState } from 'react';
import {
  Badge,
  Box,
  Card,
  CardContent,
  Chip,
  Collapse,
  Divider,
  IconButton,
  Tooltip,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import SignalWifiStatusbar4BarIcon from '@mui/icons-material/SignalWifiStatusbar4Bar';
import SignalWifiOffIcon from '@mui/icons-material/SignalWifiOff';
import LightModeIcon from '@mui/icons-material/LightMode';
import SpeedIcon from '@mui/icons-material/Speed';
import AcUnitIcon from '@mui/icons-material/AcUnit';

import StatusBadge from './StatusBadge';
import TemperatureGauge from './TemperatureGauge';
import PrintProgress from './PrintProgress';
import ControlPanel from './ControlPanel';

const AMS_COLORS = {
  '#FF0000': '#f44336',
  '#00FF00': '#4caf50',
  '#0000FF': '#2196f3',
  '#FFFF00': '#ffeb3b',
  '#FF00FF': '#e91e63',
  '#00FFFF': '#00bcd4',
  '#FFFFFF': '#ffffff',
  '#000000': '#000000',
};

export default function PrinterCard({ info, onClick }) {
  const [expanded, setExpanded] = useState(false);
  const { name, serial, ip, connected, status } = info;

  const print = status?.print || {};
  const gcodeState = print.gcode_state || 'IDLE';
  const isConnected = connected;

  const amsData = status?.ams;
  const amsList = amsData?.ams || [];
  const amsHumidity = amsList.length > 0 ? amsList[0].humidity : amsData?.humidity;

  const lightsReport = print.lights_report || [];
  const lightMode = lightsReport.length > 0 ? lightsReport[0].mode : null;

  const speedLvl = print.spd_lvl ?? 1;

  const handleClick = (e) => {
    // Don't trigger card click when clicking on buttons/sliders
    if (onClick && !e.target.closest('button') && !e.target.closest('[role="slider"]')) {
      onClick();
    }
  };

  return (
    <Card
      sx={{
        border: isConnected ? '1px solid #333' : '1px solid #622',
        opacity: isConnected ? 1 : 0.7,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        cursor: onClick ? 'pointer' : 'default',
      }}
      onClick={handleClick}
    >
      <CardContent sx={{ flex: 1 }}>
        {/* Header */}
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            mb: 1,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
            {isConnected ? (
              <SignalWifiStatusbar4BarIcon color="success" fontSize="small" />
            ) : (
              <SignalWifiOffIcon color="error" fontSize="small" />
            )}
            <Typography variant="h6" noWrap>
              {name || serial}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <StatusBadge state={gcodeState} />
          </Box>
        </Box>

        {/* IP + Serial */}
        <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
          {ip} · {serial}
        </Typography>

        {/* Status Chips */}
        <Box sx={{ display: 'flex', gap: 0.5, mb: 1, flexWrap: 'wrap' }}>
          {lightMode && (
            <Tooltip title={`灯光: ${lightMode === 'on' ? '开启' : '关闭'}`}>
              <Chip
                icon={<LightModeIcon />}
                label={lightMode === 'on' ? '灯光开' : '灯光关'}
                size="small"
                color={lightMode === 'on' ? 'warning' : 'default'}
                variant="outlined"
              />
            </Tooltip>
          )}
          <Tooltip title="打印速度">
            <Chip
              icon={<SpeedIcon />}
              label={['最慢', '慢速', '快速', '最快'][speedLvl] || '未知'}
              size="small"
              variant="outlined"
            />
          </Tooltip>
          {amsList.length > 0 && (
            <Tooltip title={`AMS: ${amsList.length}个料盘`}>
              <Chip
                icon={<AcUnitIcon />}
                label={`AMS x${amsList.length}`}
                size="small"
                color="primary"
                variant="outlined"
              />
            </Tooltip>
          )}
        </Box>

        {/* Print Progress */}
        {(gcodeState === 'RUNNING' || gcodeState === 'PAUSE') && (
          <PrintProgress
            percent={print.mc_percent}
            remainingTime={print.mc_remaining_time}
            layerNum={print.layer_num}
            totalLayerNum={print.total_layer_num}
          />
        )}

        {/* Filename */}
        {print.gcode_file && (
          <Typography variant="body2" color="text.secondary" noWrap sx={{ mt: 0.5, mb: 1 }}>
             {print.subtask_name || print.gcode_file}
          </Typography>
        )}

        {/* Temperature */}
        <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2, mt: 1 }}>
          <TemperatureGauge
            label="喷嘴"
            current={print.nozzle_temper}
            target={print.nozzle_target}
            color="#f44336"
          />
          <TemperatureGauge
            label="热床"
            current={print.bed_temper}
            target={print.bed_target}
            color="#2196F3"
          />
        </Box>

        {/* AMS Info */}
        {amsList.length > 0 && (
          <Box sx={{ mt: 1 }}>
            <Typography variant="caption" color="text.secondary">
              AMS 料盘状态
            </Typography>
            <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5, flexWrap: 'wrap' }}>
              {amsList.map((ams, amsIdx) => (
                <Box key={amsIdx}>
                  {ams.tray?.map((tray, trayIdx) => (
                    <Tooltip
                      key={trayIdx}
                      title={`料盘${trayIdx}: ${tray.tray_info || '空'}`}
                    >
                      <Chip
                        label={tray.tray_info ? tray.tray_info.substring(0, 10) : '空'}
                        size="small"
                        sx={{
                          bgcolor: tray.tray_color?.substring(0, 7) || '#333',
                          color: '#fff',
                          fontSize: '0.7rem',
                        }}
                      />
                    </Tooltip>
                  ))}
                </Box>
              ))}
            </Box>
            {amsHumidity && (
              <Typography variant="caption" color="text.secondary">
                湿度: {amsHumidity}
              </Typography>
            )}
          </Box>
        )}

        {/* Expand/Collapse Button */}
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 1 }}>
          <IconButton onClick={(e) => { e.stopPropagation(); setExpanded(!expanded); }} size="small">
            {expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
          </IconButton>
        </Box>

        {/* Control Panel (in-place expand) */}
        <Collapse in={expanded} onExited={() => {}}>
          <Divider sx={{ my: 1 }} />
          <ControlPanel serial={serial} gcodeState={gcodeState} />
        </Collapse>
      </CardContent>
    </Card>
  );
}
