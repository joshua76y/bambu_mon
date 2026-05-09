"""Manager for multiple Bambu Lab printer clients."""

import logging
from typing import Any, Callable, Dict, Optional

from .camera_client import CameraClient
from .config import Config
from .ftp_client import PrinterFTPClient
from .printer_client import PrinterClient

logger = logging.getLogger(__name__)


class PrinterManager:
    """Coordinates multiple PrinterClient/ CameraClient/ FTPClient instances."""

    def __init__(
        self,
        config: Optional[Config] = None,
        status_callback: Optional[Callable[[str, dict], None]] = None,
    ):
        self._config = config or Config()
        self._printers: Dict[str, PrinterClient] = {}
        self._cameras: Dict[str, CameraClient] = {}
        self._ftp_clients: Dict[str, PrinterFTPClient] = {}
        self._status_callback = status_callback
        self._print_history: Dict[str, list[dict]] = {}  # serial -> list of print records
        self._notification_settings: Dict[str, dict] = {}  # serial -> notification config

    def _on_printer_status(self, serial: str, data: dict):
        """Internal callback when a printer reports status."""
        if self._status_callback:
            self._status_callback(serial, data)
        # Track print history
        self._track_print_history(serial, data)

    def _track_print_history(self, serial: str, data: dict):
        """Track print progress for history."""
        print_info = data.get("print", {})
        gcode_state = print_info.get("gcode_state", "")

        if serial not in self._print_history:
            self._print_history[serial] = []

        history = self._print_history[serial]

        # Detect print start (IDLE -> RUNNING)
        if gcode_state == "RUNNING":
            if not history or history[-1].get("end_time"):
                record = {
                    "file": print_info.get("gcode_file", ""),
                    "subtask": print_info.get("subtask_name", ""),
                    "start_time": __import__("time").time(),
                    "end_time": None,
                    "status": "RUNNING",
                }
                history.append(record)
                logger.info("Print started: %s on %s", record["file"], serial)

        # Detect print end (RUNNING -> FINISH/FALED)
        elif gcode_state in ("FINISH", "FAILED"):
            if history and not history[-1].get("end_time"):
                record = history[-1]
                record["end_time"] = __import__("time").time()
                record["status"] = gcode_state
                logger.info("Print %s: %s on %s", gcode_state, record["file"], serial)

    def add_printer(
        self,
        serial: str,
        ip: str,
        access_code: str,
        cloud_mode: bool = False,
        cloud_host: str = "",
        cloud_username: str = "",
        cloud_token: str = "",
    ) -> bool:
        """Create and start a printer client and associated services.

        Args:
            serial: Printer serial number
            ip: Printer IP address (local mode) or cloud host (cloud mode)
            access_code: Printer access code
            cloud_mode: If True, connect via Bambu Cloud MQTT
            cloud_host: Cloud MQTT host (e.g. cn.mqtt.bambulab.com)
            cloud_username: Cloud MQTT username (e.g. "u_1234567890")
            cloud_token: Cloud JWT auth token
        """
        if serial in self._printers:
            logger.warning("Printer %s already exists, updating connection", serial)
            self.remove_printer(serial)

        # MQTT client
        client = PrinterClient(
            serial=serial,
            ip=ip,
            access_code=access_code,
            callback=self._on_printer_status,
            cloud_mode=cloud_mode,
            cloud_host=cloud_host,
            cloud_username=cloud_username,
            cloud_token=cloud_token,
        )
        self._printers[serial] = client

        if not cloud_mode:
            # Camera client (port 6000) - only works in local mode
            camera = CameraClient(hostname=ip, access_code=access_code)
            self._cameras[serial] = camera

            # FTP client (port 990) - only works in local mode
            ftp = PrinterFTPClient(server_ip=ip, access_code=access_code)
            self._ftp_clients[serial] = ftp

        mode_label = "cloud" if cloud_mode else "local"
        logger.info("Added printer %s in %s mode at %s", serial, mode_label, ip)
        return True

    def remove_printer(self, serial: str) -> bool:
        """Disconnect and remove a printer and all associated clients."""
        removed = False
        for store, name in [(self._printers, "printer"), (self._cameras, "camera"), (self._ftp_clients, "ftp")]:
            if serial in store:
                try:
                    store[serial].stop() if hasattr(store[serial], "stop") else None
                except Exception as e:
                    logger.error("Error stopping %s for %s: %s", name, serial, e)
                del store[serial]
                removed = True
        if removed:
            logger.info("Removed printer %s", serial)
        return removed

    def get_client(self, serial: str) -> Optional[PrinterClient]:
        """Get the PrinterClient for a serial."""
        return self._printers.get(serial)

    def get_camera(self, serial: str) -> Optional[CameraClient]:
        """Get the CameraClient for a serial."""
        return self._cameras.get(serial)

    def get_ftp_client(self, serial: str) -> Optional[PrinterFTPClient]:
        """Get the FTPClient for a serial."""
        return self._ftp_clients.get(serial)

    def start_camera(self, serial: str) -> bool:
        """Start camera capture for a printer."""
        camera = self._cameras.get(serial)
        if camera:
            return camera.start()
        return False

    def get_printer_status(self, serial: str) -> dict:
        """Get status for a specific printer."""
        client = self._printers.get(serial)
        if not client:
            return {}
        return {
            "status": client.status,
            "connected": client.connected,
        }

    def get_all_status(self) -> Dict[str, dict]:
        """Return latest status for all printers."""
        result = {}
        for serial, client in self._printers.items():
            result[serial] = {
                "status": client.status,
                "connected": client.connected,
            }
        return result

    def send_command(self, serial: str, command: dict) -> bool:
        """Send a command to a specific printer."""
        if serial not in self._printers:
            logger.warning("Printer %s not found", serial)
            return False
        return self._printers[serial].send_raw(command)

    def get_connected_printers(self) -> int:
        """Get count of connected printers."""
        count = 0
        for client in self._printers.values():
            if client.connected:
                count += 1
        return count

    def get_print_history(self, serial: Optional[str] = None) -> dict:
        """Get print history. If serial is None, return all."""
        if serial:
            return {serial: self._print_history.get(serial, [])}
        return self._print_history

    def clear_print_history(self, serial: Optional[str] = None) -> None:
        """Clear print history for a printer, or all."""
        if serial:
            self._print_history.pop(serial, None)
        else:
            self._print_history.clear()

    def load_from_config(self, cloud_username: str = "", cloud_token: str = "") -> int:
        """Load printers from config file and connect to them.

        Args:
            cloud_username: Optional cloud MQTT username for cloud-mode printers
            cloud_token: Optional cloud JWT token for cloud-mode printers
        """
        printers = self._config.get_all()
        count = 0
        for p in printers:
            serial = p.get("serial", "")
            ip = p.get("ip", "")
            access_code = p.get("access_code", "")
            cloud_mode = p.get("cloud_mode", False)
            cloud_host = p.get("cloud_host", "")
            if serial and ip and access_code:
                self.add_printer(
                    serial=serial,
                    ip=ip,
                    access_code=access_code,
                    cloud_mode=cloud_mode,
                    cloud_host=cloud_host,
                    cloud_username=cloud_username,
                    cloud_token=cloud_token,
                )
                count += 1
        logger.info("Loaded %d printers from config", count)
        return count

    def shutdown(self):
        """Disconnect all printers and cameras."""
        serials = list(self._printers.keys())
        for serial in serials:
            self.remove_printer(serial)
        logger.info("All printers disconnected")
