"""MQTT client for a single Bambu Lab printer."""

import json
import logging
import ssl
import threading
import time
from typing import Any, Callable, Dict, Optional

import paho.mqtt.client as mqtt

logger = logging.getLogger(__name__)

# MQTT defaults
MQTT_PORT = 8883
MQTT_USER = "bblp"
RECONNECT_BASE_DELAY = 1.0
RECONNECT_MAX_DELAY = 60.0
RECONNECT_BACKOFF = 2.0
KEEPALIVE = 30

# Print speed levels
SPEED_SLOWEST = 0
SPEED_SLOW = 1
SPEED_FAST = 2
SPEED_FASTEST = 3


class PrinterClient:
    """Manages a single MQTT connection to a Bambu Lab printer.

    Supports both local LAN mode (direct connection) and cloud mode
    (via Bambu Lab MQTT broker).
    """

    def __init__(
        self,
        serial: str,
        ip: str,
        access_code: str,
        callback: Optional[Callable[[str, dict], None]] = None,
        cloud_mode: bool = False,
        cloud_host: Optional[str] = None,
        cloud_username: Optional[str] = None,
        cloud_token: Optional[str] = None,
    ):
        self.serial = serial
        self.ip = ip
        self.access_code = access_code
        self.callback = callback
        self.cloud_mode = cloud_mode
        self.cloud_host = cloud_host
        self.cloud_username = cloud_username
        self.cloud_token = cloud_token
        self.status: Dict[str, Any] = {}
        self._connected = False
        self._stop = False
        self._reconnect_delay = RECONNECT_BASE_DELAY
        self._lock = threading.Lock()

        # Setup MQTT client
        self._client = mqtt.Client(
            client_id=f"bambu-monitor-{serial}",
            protocol=mqtt.MQTTv311,
        )

        if cloud_mode:
            # Cloud MQTT: use cloud username + token
            mqtt_user = cloud_username or MQTT_USER
            mqtt_pass = cloud_token or access_code
            self._client.username_pw_set(mqtt_user, mqtt_pass)
        else:
            # Local LAN mode: standard bblp + access_code
            self._client.username_pw_set(MQTT_USER, access_code)

        self._client.tls_set(
            cert_reqs=ssl.CERT_NONE,
        )
        self._client.tls_insecure_set(True)
        self._client.on_connect = self._on_connect
        self._client.on_disconnect = self._on_disconnect
        self._client.on_message = self._on_message

        self._thread = threading.Thread(target=self._run, daemon=True)
        self._thread.start()

    # ── Connection ─────────────────────────────────────────────────

    def _run(self):
        while not self._stop:
            try:
                host = self.cloud_host if self.cloud_mode else self.ip
                mode_label = "cloud" if self.cloud_mode else "local"
                logger.info(
                    "Connecting to printer %s via %s at %s:%d",
                    self.serial, mode_label, host, MQTT_PORT
                )
                self._client.connect(host, MQTT_PORT, keepalive=KEEPALIVE)
                self._client.loop_forever(timeout=1.0)
            except Exception as e:
                logger.warning(
                    "Connection failed for %s: %s. Retrying in %.1fs...",
                    self.serial,
                    e,
                    self._reconnect_delay,
                )
                if not self._stop:
                    time.sleep(self._reconnect_delay)
                    self._reconnect_delay = min(
                        self._reconnect_delay * RECONNECT_BACKOFF, RECONNECT_MAX_DELAY
                    )

    def _on_connect(self, client, userdata, flags, rc):
        if rc == 0:
            logger.info("Connected to printer %s", self.serial)
            with self._lock:
                self._connected = True
                self._reconnect_delay = RECONNECT_BASE_DELAY
            # Subscribe to report topic
            topic = f"device/{self.serial}/report"
            client.subscribe(topic, qos=0)
            logger.info("Subscribed to %s", topic)
            # Request full status push
            self._push_all()
        else:
            logger.error(
                "Failed to connect to printer %s, return code %d", self.serial, rc
            )

    def _on_disconnect(self, client, userdata, rc):
        with self._lock:
            self._connected = False
        if rc != 0 and not self._stop:
            logger.warning(
                "Unexpected disconnect from printer %s (rc=%d)", self.serial, rc
            )

    def _on_message(self, client, userdata, msg):
        try:
            payload = msg.payload.decode("utf-8")
            data = json.loads(payload)
            with self._lock:
                self.status = data
            if self.callback:
                self.callback(self.serial, data)
        except (json.JSONDecodeError, UnicodeDecodeError) as e:
            logger.error("Failed to parse message from %s: %s", self.serial, e)

    def _push_all(self):
        """Request a full status push from the printer."""
        self.send_raw({"pushing": {"command": "pushall"}})

    def send_raw(self, cmd_dict: dict) -> bool:
        """Low-level: publish a raw command dict to the printer."""
        with self._lock:
            if not self._connected:
                logger.warning("Cannot send command, printer %s not connected", self.serial)
                return False
        topic = f"device/{self.serial}/request"
        payload = json.dumps(cmd_dict)
        result = self._client.publish(topic, payload, qos=1)
        if result.rc == mqtt.MQTT_ERR_SUCCESS:
            logger.info("Sent command to %s: %s", self.serial, cmd_dict)
            return True
        else:
            logger.error("Failed to send command to %s: rc=%d", self.serial, result.rc)
            return False

    # ── Print Control ────────────────────────────────────────────────────

    def pause_print(self) -> bool:
        """Pause the current print."""
        return self.send_raw({"print": {"command": "pause"}})

    def resume_print(self) -> bool:
        """Resume the current print."""
        return self.send_raw({"print": {"command": "resume"}})

    def stop_print(self) -> bool:
        """Stop the current print."""
        return self.send_raw({"print": {"command": "stop"}})

    # ── Temperature Control ───────────────────────────────────────────────

    def set_nozzle_temperature(self, temp: float) -> bool:
        """Set nozzle temperature (M104)."""
        gcode = f"M104 S{temp}"
        return self.send_raw({"print": {"command": "gcode_line", "param": gcode}})

    def set_bed_temperature(self, temp: float) -> bool:
        """Set bed temperature (M140)."""
        gcode = f"M140 S{temp}"
        return self.send_raw({"print": {"command": "gcode_line", "param": gcode}})

    def set_chamber_temperature(self, temp: float) -> bool:
        """Set chamber temperature if supported."""
        gcode = f"M141 S{temp}"
        return self.send_raw({"print": {"command": "gcode_line", "param": gcode}})

    # ── Light Control ────────────────────────────────────────────────────

    def turn_light_on(self) -> bool:
        """Turn on the chamber LED light."""
        return self.send_raw({"system": {"led_mode": "on"}})

    def turn_light_off(self) -> bool:
        """Turn off the chamber LED light."""
        return self.send_raw({"system": {"led_mode": "off"}})

    def get_light_state(self) -> str:
        """Get the current light state from cached status."""
        lights = self.status.get("print", {}).get("lights_report", [])
        if lights:
            return lights[0].get("mode", "unknown")
        return "unknown"

    # ── Fan Speed Control ───────────────────────────────────────────────

    def set_part_fan_speed(self, speed: int) -> bool:
        """Set part cooling fan speed (0-255)."""
        gcode = f"M106 P1 S{speed}"
        return self.send_raw({"print": {"command": "gcode_line", "param": gcode}})

    def set_aux_fan_speed(self, speed: int) -> bool:
        """Set auxiliary fan speed (0-255)."""
        gcode = f"M106 P2 S{speed}"
        return self.send_raw({"print": {"command": "gcode_line", "param": gcode}})

    def set_chamber_fan_speed(self, speed: int) -> bool:
        """Set chamber fan speed (0-255)."""
        gcode = f"M106 P3 S{speed}"
        return self.send_raw({"print": {"command": "gcode_line", "param": gcode}})

    # ── Print Speed Control ──────────────────────────────────────────────

    def set_print_speed(self, speed_lvl: int) -> bool:
        """
        Set print speed level.
        0 = Slowest, 1 = Slow, 2 = Fast, 3 = Fastest
        """
        if not (0 <= speed_lvl <= 3):
            logger.error("Invalid speed level: %d (must be 0-3)", speed_lvl)
            return False
        return self.send_raw({"print": {"command": "print_speed", "param": f"{speed_lvl}"}})

    def get_print_speed(self) -> int:
        """Get current print speed level from cached status."""
        return self.status.get("print", {}).get("spd_lvl", 1)

    # ── AMS (Automatic Material System) ────────────────────────────────

    def get_ams_status(self) -> dict:
        """Get AMS status from cached data."""
        return self.status.get("ams", {})

    def set_filament(
        self,
        ams_id: int,
        tray_id: int,
        color: str,
        tray_info_idx: int = 0,
        tray_type: str = "PLA",
        temp_min: float = 170.0,
        temp_max: float = 230.0,
    ) -> bool:
        """Set filament settings for an AMS tray.

        Args:
            ams_id: AMS unit ID (0-3, or 255 for external spool)
            tray_id: Tray index (0-3)
            color: 6-char hex color (e.g., "FF0000" for red)
            tray_info_idx: Filament material index
            tray_type: Filament type (PLA, ABS, PETG, etc.)
            temp_min: Minimum nozzle temperature
            temp_max: Maximum nozzle temperature
        """
        payload = {
            "print": {
                "command": "ams_filament_setting",
                "ams_id": ams_id,
                "tray_id": tray_id,
                "tray_info_idx": tray_info_idx,
                "tray_color": f"{color.upper()}FF",
                "nozzle_temp_min": temp_min,
                "nozzle_temp_max": temp_max,
                "tray_type": tray_type,
            }
        }
        return self.send_raw(payload)

    def load_filament(self, target: int = 255, temp: int = 215) -> bool:
        """Load filament (target=255 for external spool)."""
        return self.send_raw({
            "print": {
                "command": "ams_change_filament",
                "target": target,
                "curr_temp": temp,
                "tar_temp": temp,
            }
        })

    def unload_filament(self, target: int = 254) -> bool:
        """Unload filament."""
        return self.send_raw({
            "print": {
                "command": "ams_change_filament",
                "target": target,
                "curr_temp": 215,
                "tar_temp": 0,
            }
        })

    def resume_filament_action(self) -> bool:
        """Resume filament load/unload after user intervention."""
        return self.send_raw({
            "print": {"command": "ams_control", "param": "resume"}
        })

    def get_ams_hub(self) -> dict:
        """Get full AMS hub info from cached status."""
        return self.status.get("ams", {})

    # ── Motion / G-code ────────────────────────────────────────────────

    def send_gcode(self, gcode: str) -> bool:
        """Send a raw G-code command to the printer."""
        return self.send_raw({"print": {"command": "gcode_line", "param": gcode}})

    def home_printer(self) -> bool:
        """Home all axes (G28)."""
        return self.send_gcode("G28")

    def move_z_axis(self, height: float) -> bool:
        """Move Z-axis to specified height."""
        gcode = f"G90\nG0 Z{height}"
        return self.send_gcode(gcode)

    # ── Calibration ─────────────────────────────────────────────────────

    def calibrate(self, bed_level: bool = True,
                 vibration: bool = True,
                 motor_noise: bool = True) -> bool:
        """
        Run printer calibration.
        bitmask: 2=bed leveling, 4=vibration compensation, 8=motor noise
        """
        bitmask = 0
        if bed_level:
            bitmask |= 2
        if vibration:
            bitmask |= 4
        if motor_noise:
            bitmask |= 8
        return self.send_raw({"print": {"command": "calibration", "option": bitmask}})

    # ── System Commands ─────────────────────────────────────────────────

    def reboot(self) -> bool:
        """Reboot the printer."""
        return self.send_raw({"system": {"command": "reboot"}})

    # ── Properties ──────────────────────────────────────────────────────

    @property
    def connected(self) -> bool:
        with self._lock:
            return self._connected

    @property
    def mode(self) -> str:
        """Return 'cloud' if connected via cloud MQTT, 'local' otherwise."""
        return "cloud" if self.cloud_mode else "local"

    def disconnect(self):
        """Disconnect from the printer."""
        logger.info("Disconnecting from printer %s", self.serial)
        self._stop = True
        try:
            self._client.disconnect()
        except Exception:
            pass
        try:
            self._client.loop_stop()
        except Exception:
            pass
