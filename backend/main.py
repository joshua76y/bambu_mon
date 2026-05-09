"""Bambu Monitor - FastAPI application entry point."""

import json
import logging
import os
import asyncio
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional

import requests
from fastapi import FastAPI, File, Form, Query, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import uvicorn

from .camera_client import CameraClient
from .config import Config
from .discovery import discover_printers
from .printer_manager import PrinterManager
from .ftp_client import PrinterFTPClient
from .bambu_cloud import (
    BambuCloudClient,
    CodeRequiredError,
    TfaCodeRequiredError,
    CodeExpiredError,
    CodeIncorrectError,
    CloudflareError,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

# ── Pydantic Models ─────────────────────────────────────────


class PrinterAddRequest(BaseModel):
    name: str
    serial: str
    ip: str
    access_code: str
    model: str = ""
    cloud_mode: bool = False
    cloud_host: str = ""


class CommandRequest(BaseModel):
    command: str
    nozzle_temp: Optional[float] = None
    bed_temp: Optional[float] = None


class LightRequest(BaseModel):
    state: str


class FanRequest(BaseModel):
    fan_type: str
    speed: int


class SpeedRequest(BaseModel):
    speed_lvl: int


class TemperatureRequest(BaseModel):
    nozzle_temp: Optional[float] = None
    bed_temp: Optional[float] = None
    chamber_temp: Optional[float] = None


class GCodeRequest(BaseModel):
    gcode: str


class CalibrateRequest(BaseModel):
    bed_level: bool = True
    vibration: bool = True
    motor_noise: bool = True


class AMSFilamentRequest(BaseModel):
    ams_id: int = 255
    tray_id: int = 254
    color: str = "FFFFFF"
    tray_info_idx: int = 0
    tray_type: str = "PLA"
    temp_min: float = 170.0
    temp_max: float = 230.0


class NotificationRequest(BaseModel):
    type: str  # "wechat" | "telegram" | "webhook"
    webhook_url: Optional[str] = None
    chat_id: Optional[str] = None
    bot_token: Optional[str] = None


# ── Cloud Auth Models ─────────────────────────────────


class CloudLoginRequest(BaseModel):
    email: str
    password: str
    region: str = "Global"


class CloudVerifyRequest(BaseModel):
    code: str
    verify_type: str = "code"  # "code" or "tfa"


# ── WebSocket Connection Manager ────────────────────────────────


class ConnectionManager:
    def __init__(self):
        self._connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self._connections.append(websocket)
        logger.info("WebSocket client connected (%d total)", len(self._connections))

    def disconnect(self, websocket: WebSocket):
        if websocket in self._connections:
            self._connections.remove(websocket)
            logger.info("WebSocket client disconnected (%d remaining)", len(self._connections))

    async def broadcast(self, message: dict):
        dead = []
        for ws in self._connections:
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)


# ── Global State ──────────────────────────────────────────────

config = Config()
ws_manager = ConnectionManager()
printer_manager: Optional[PrinterManager] = None
notification_config: Dict[str, dict] = {}  # serial -> notification config
cloud_client: Optional[BambuCloudClient] = None
cloud_credentials: Dict[str, str] = {}  # cloud username/token for reconnection


def on_printer_status(serial: str, data: dict):
    try:
        printer_config = config.get_by_serial(serial)
        status_data = {
            "type": "printer_status",
            "serial": serial,
            "data": data,
            "connected": True,
            "name": printer_config.get("name", serial) if printer_config else serial,
            "ip": printer_config.get("ip", "") if printer_config else "",
        }
        asyncio.ensure_future(ws_manager.broadcast(status_data))

        # Check for print completion and send notification
        print_info = data.get("print", {})
        gcode_state = print_info.get("gcode_state", "")
        if gcode_state in ("FINISH", "FAILED"):
            asyncio.ensure_future(_send_notification(serial, gcode_state, print_info))
    except Exception as e:
        logger.error("Error in status callback: %s", e)


async def _send_notification(serial: str, status: str, print_info: dict):
    """Send print completion notification."""
    if serial not in notification_config:
        return

    nconfig = notification_config[serial]
    ntype = nconfig.get("type", "")
    file_name = print_info.get("gcode_file", "unknown")
    message = f"打印机 {serial} 打印{'完成' if status == 'FINISH' else '失败'}: {file_name}"

    try:
        if ntype == "wechat" and nconfig.get("webhook_url"):
            # WeChat Work (QiYeWeiXin) webhook
            url = nconfig["webhook_url"]
            payload = {"msgtype": "text", "text": {"content": message}}
            requests.post(url, json=payload, timeout=5)
            logger.info("WeChat notification sent for %s", serial)

        elif ntype == "telegram" and nconfig.get("bot_token") and nconfig.get("chat_id"):
            token = nconfig["bot_token"]
            chat_id = nconfig["chat_id"]
            url = f"https://api.telegram.org/bot{token}/sendMessage"
            payload = {"chat_id": chat_id, "text": message}
            requests.post(url, json=payload, timeout=5)
            logger.info("Telegram notification sent for %s", serial)

        elif ntype == "webhook" and nconfig.get("webhook_url"):
            url = nconfig["webhook_url"]
            payload = {"serial": serial, "status": status, "file": file_name}
            requests.post(url, json=payload, timeout=5)
            logger.info("Webhook notification sent for %s", serial)

    except Exception as e:
        logger.error("Failed to send notification for %s: %s", serial, e)


# ── Application Setup ──────────────────────────────────────────


@asynccontextmanager
async def lifespan(app: FastAPI):
    global printer_manager, cloud_credentials, notification_config

    # Load saved configs
    cloud_credentials = _load_cloud_credentials()
    notification_config = _load_notification_config()

    logger.info("Starting Bambu Monitor...")

    frontend_dist = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "frontend", "dist")
    if os.path.isdir(frontend_dist):
        app.mount("/", StaticFiles(directory=frontend_dist, html=True), name="frontend")
        logger.info("Serving frontend from %s", frontend_dist)
    else:
        logger.warning("Frontend dist not found. Build with: cd frontend && npm run build")

    printer_manager = PrinterManager(config=config, status_callback=on_printer_status)
    printer_manager.load_from_config(
        cloud_username=cloud_credentials.get("username", ""),
        cloud_token=cloud_credentials.get("token", ""),
    )

    yield

    logger.info("Shutting down Bambu Monitor...")
    if printer_manager:
        printer_manager.shutdown()


app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── REST API Endpoints ────────────────────────────────────────

@app.get("/api/printers")
async def get_printers():
    printers_config = config.get_all()
    all_status = printer_manager.get_all_status() if printer_manager else {}
    result = []
    for p in printers_config:
        serial = p["serial"]
        status_info = all_status.get(serial, {})
        result.append({
            "name": p["name"],
            "serial": serial,
            "ip": p["ip"],
            "model": p.get("model", ""),
            "access_code": p["access_code"],
            "connected": status_info.get("connected", False),
            "status": status_info.get("status", {}),
            "cloud_mode": p.get("cloud_mode", False),
            "cloud_host": p.get("cloud_host", ""),
        })
    return {"printers": result}


@app.post("/api/printers")
async def add_printer(req: PrinterAddRequest):
    cloud_host = ""
    if req.cloud_mode:
        cloud_host = req.cloud_host or cloud_client.cloud_mqtt_host if cloud_client else ""

    p = config.add_printer(
        name=req.name,
        serial=req.serial,
        ip=req.ip,
        access_code=req.access_code,
        cloud_mode=req.cloud_mode,
        cloud_host=cloud_host,
    )
    if printer_manager:
        printer_manager.add_printer(
            serial=req.serial,
            ip=req.ip,
            access_code=req.access_code,
            cloud_mode=req.cloud_mode,
            cloud_host=cloud_host,
            cloud_username=cloud_credentials.get("username", ""),
            cloud_token=cloud_credentials.get("token", ""),
        )
    logger.info("Added printer: %s (%s)%s", req.name, req.serial,
                " [cloud]" if req.cloud_mode else "")
    return {"success": True, "printer": p}


@app.delete("/api/printers/{serial}")
async def remove_printer(serial: str):
    if printer_manager:
        printer_manager.remove_printer(serial)
    notification_config.pop(serial, None)
    removed = config.remove_printer(serial)
    return {"success": removed}


@app.get("/api/printers/discover")
async def discover():
    printers = discover_printers()
    return {"printers": printers}


# ── Camera ──────────────────────────────────────────────────

@app.get("/api/printers/{serial}/camera")
async def get_camera_frame(serial: str):
    """Get the latest camera frame as base64."""
    if not printer_manager:
        return {"frame": None}
    camera = printer_manager.get_camera(serial)
    if not camera:
        return {"frame": None, "error": "Camera not available"}
    frame = camera.get_frame()
    return {"frame": frame}


@app.post("/api/printers/{serial}/camera/start")
async def start_camera(serial: str):
    if not printer_manager:
        return {"success": False}
    camera = printer_manager.get_camera(serial)
    if not camera:
        return {"success": False, "error": "Camera not available"}
    result = camera.start()
    return {"success": result}


@app.post("/api/printers/{serial}/camera/stop")
async def stop_camera(serial: str):
    if not printer_manager:
        return {"success": False}
    camera = printer_manager.get_camera(serial)
    if not camera:
        return {"success": False}
    camera.stop()
    return {"success": True}


# ── File Upload & Print ────────────────────────────────────

@app.post("/api/printers/{serial}/upload")
async def upload_file(serial: str, file: UploadFile = File(...), target_path: str = Form(...)):
    """Upload a G-code file to the printer."""
    if not printer_manager:
        return {"success": False, "error": "System not initialized"}
    ftp = printer_manager.get_ftp_client(serial)
    if not ftp:
        return {"success": False, "error": "FTP client not available"}
    try:
        content = await file.read()
        bio = __import__("io").BytesIO(content)
        result = ftp.upload_file(bio, target_path)
        return {"success": True, "response": result}
    except Exception as e:
        logger.error("Upload failed: %s", e)
        return {"success": False, "error": str(e)}


@app.post("/api/printers/{serial}/print")
async def start_print(serial: str, file_path: str = Form(...)):
    """Start printing a file on the printer."""
    if not printer_manager:
        return {"success": False, "error": "System not initialized"}
    client = printer_manager.get_client(serial)
    if not client:
        return {"success": False, "error": "Printer not found"}
    # Command to start print from file
    cmd = {
        "print": {
            "command": "project_file",
            "param": file_path,
        }
    }
    success = client.send_raw(cmd)
    return {"success": success}


@app.get("/api/printers/{serial}/files")
async def list_files(serial: str, path: str = Query(default="gcodes")):
    """List files on the printer."""
    if not printer_manager:
        return {"files": []}
    ftp = printer_manager.get_ftp_client(serial)
    if not ftp:
        return {"files": []}
    try:
        _, lines = ftp.list_directory(path)
        return {"files": lines}
    except Exception as e:
        return {"files": [], "error": str(e)}


# ── AMS Control ──────────────────────────────────────────────

@app.post("/api/printers/{serial}/ams/filament")
async def set_ams_filament(serial: str, req: AMSFilamentRequest):
    """Set filament settings for an AMS tray."""
    if not printer_manager:
        return {"success": False}
    client = printer_manager.get_client(serial)
    if not client:
        return {"success": False, "error": "Printer not found"}
    success = client.set_filament(
        ams_id=req.ams_id,
        tray_id=req.tray_id,
        color=req.color,
        tray_info_idx=req.tray_info_idx,
        tray_type=req.tray_type,
        temp_min=req.temp_min,
        temp_max=req.temp_max,
    )
    return {"success": success}


@app.post("/api/printers/{serial}/ams/load")
async def load_filament(serial: str, target: int = 255, temp: int = 215):
    if not printer_manager:
        return {"success": False}
    client = printer_manager.get_client(serial)
    if not client:
        return {"success": False}
    success = client.load_filament(target, temp)
    return {"success": success}


@app.post("/api/printers/{serial}/ams/unload")
async def unload_filament(serial: str, target: int = 254):
    if not printer_manager:
        return {"success": False}
    client = printer_manager.get_client(serial)
    if not client:
        return {"success": False}
    success = client.unload_filament(target)
    return {"success": success}


@app.get("/api/printers/{serial}/ams")
async def get_ams(serial: str):
    if not printer_manager:
        return {"ams": {}}
    status = printer_manager.get_printer_status(serial)
    if status:
        return status.get("status", {}).get("ams", {})
    return {"ams": {}}


# ── Print History ──────────────────────────────────────────

@app.get("/api/printers/{serial}/history")
async def get_print_history(serial: str):
    if not printer_manager:
        return {"history": []}
    return printer_manager.get_print_history(serial)


@app.delete("/api/printers/{serial}/history")
async def clear_print_history(serial: str):
    if not printer_manager:
        return {"success": False}
    printer_manager.clear_print_history(serial)
    return {"success": True}


# ── Notifications ─────────────────────────────────────────

@app.post("/api/printers/{serial}/notify")
async def set_notification(serial: str, req: NotificationRequest):
    """Configure print completion notification."""
    notification_config[serial] = {
        "type": req.type,
        "webhook_url": req.webhook_url,
        "chat_id": req.chat_id,
        "bot_token": req.bot_token,
    }
    _save_notification_config()
    return {"success": True}


@app.get("/api/printers/{serial}/notify")
async def get_notification(serial: str):
    return notification_config.get(serial, {"type": "none"})


# ── Print Control ───────────────────────────────────────────

@app.post("/api/printers/{serial}/pause")
async def pause_print(serial: str):
    if not printer_manager:
        return {"success": False}
    success = printer_manager.send_command(serial, {"print": {"command": "pause"}})
    return {"success": success}


@app.post("/api/printers/{serial}/resume")
async def resume_print(serial: str):
    if not printer_manager:
        return {"success": False}
    success = printer_manager.send_command(serial, {"print": {"command": "resume"}})
    return {"success": success}


@app.post("/api/printers/{serial}/stop")
async def stop_print(serial: str):
    if not printer_manager:
        return {"success": False}
    success = printer_manager.send_command(serial, {"print": {"command": "stop"}})
    return {"success": success}


# ── Temperature Control ───────────────────────────────────

@app.post("/api/printers/{serial}/temperature")
async def set_temperature(serial: str, req: TemperatureRequest):
    if not printer_manager:
        return {"success": False, "error": "System not initialized"}
    client = printer_manager.get_client(serial)
    if not client:
        return {"success": False, "error": "Printer not found"}
    results = []
    if req.nozzle_temp is not None:
        results.append(client.set_nozzle_temperature(req.nozzle_temp))
    if req.bed_temp is not None:
        results.append(client.set_bed_temperature(req.bed_temp))
    if req.chamber_temp is not None:
        results.append(client.set_chamber_temperature(req.chamber_temp))
    return {"success": all(results) if results else False}


# ── Light Control ─────────────────────────────────────────

@app.post("/api/printers/{serial}/light")
async def set_light(serial: str, req: LightRequest):
    if not printer_manager:
        return {"success": False}
    client = printer_manager.get_client(serial)
    if not client:
        return {"success": False}
    success = client.turn_light_on() if req.state == "on" else client.turn_light_off()
    return {"success": success, "state": req.state}


@app.get("/api/printers/{serial}/light")
async def get_light(serial: str):
    if not printer_manager:
        return {"state": "unknown"}
    client = printer_manager.get_client(serial)
    if not client:
        return {"state": "unknown"}
    return {"state": client.get_light_state()}


# ── Fan Speed Control ─────────────────────────────────────

@app.post("/api/printers/{serial}/fan")
async def set_fan(serial: str, req: FanRequest):
    if not printer_manager:
        return {"success": False}
    client = printer_manager.get_client(serial)
    if not client:
        return {"success": False}
    if req.fan_type == "part":
        success = client.set_part_fan_speed(req.speed)
    elif req.fan_type == "aux":
        success = client.set_aux_fan_speed(req.speed)
    elif req.fan_type == "chamber":
        success = client.set_chamber_fan_speed(req.speed)
    else:
        return {"success": False, "error": "Invalid fan_type"}
    return {"success": success, "fan_type": req.fan_type, "speed": req.speed}


# ── Print Speed Control ───────────────────────────────────

@app.post("/api/printers/{serial}/speed")
async def set_speed(serial: str, req: SpeedRequest):
    if not (0 <= req.speed_lvl <= 3):
        return {"success": False, "error": "speed_lvl must be 0-3"}
    if not printer_manager:
        return {"success": False}
    client = printer_manager.get_client(serial)
    if not client:
        return {"success": False}
    success = client.set_print_speed(req.speed_lvl)
    return {"success": success, "speed_lvl": req.speed_lvl}


@app.get("/api/printers/{serial}/speed")
async def get_speed(serial: str):
    if not printer_manager:
        return {"speed_lvl": 1}
    client = printer_manager.get_client(serial)
    if not client:
        return {"speed_lvl": 1}
    return {"speed_lvl": client.get_print_speed()}


# ── G-code / Motion Control ──────────────────────────────

@app.post("/api/printers/{serial}/gcode")
async def send_gcode(serial: str, req: GCodeRequest):
    if not printer_manager:
        return {"success": False}
    client = printer_manager.get_client(serial)
    if not client:
        return {"success": False}
    success = client.send_gcode(req.gcode)
    return {"success": success, "gcode": req.gcode}


@app.post("/api/printers/{serial}/home")
async def home_printer(serial: str):
    if not printer_manager:
        return {"success": False}
    client = printer_manager.get_client(serial)
    if not client:
        return {"success": False}
    success = client.home_printer()
    return {"success": success}


# ── Calibration & System ────────────────────────────────

@app.post("/api/printers/{serial}/calibrate")
async def calibrate_printer(serial: str, req: CalibrateRequest):
    if not printer_manager:
        return {"success": False}
    client = printer_manager.get_client(serial)
    if not client:
        return {"success": False}
    success = client.calibrate(
        bed_level=req.bed_level,
        vibration=req.vibration,
        motor_noise=req.motor_noise,
    )
    return {"success": success}


@app.post("/api/printers/{serial}/reboot")
async def reboot_printer(serial: str):
    if not printer_manager:
        return {"success": False}
    client = printer_manager.get_client(serial)
    if not client:
        return {"success": False}
    success = client.reboot()
    return {"success": success}


# ── Cloud Credentials & Notification Config Persistence ───

CLOUD_CRED_PATH = os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "..", "config", "cloud_credentials.json"
)
NOTIFY_CONFIG_PATH = os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "..", "config", "notifications.json"
)


def _save_cloud_credentials(data: dict):
    os.makedirs(os.path.dirname(CLOUD_CRED_PATH), exist_ok=True)
    with open(CLOUD_CRED_PATH, "w") as f:
        json.dump(data, f, indent=2)


def _load_cloud_credentials() -> dict:
    try:
        with open(CLOUD_CRED_PATH, "r") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def _save_notification_config():
    os.makedirs(os.path.dirname(NOTIFY_CONFIG_PATH), exist_ok=True)
    with open(NOTIFY_CONFIG_PATH, "w") as f:
        json.dump(notification_config, f, indent=2)


def _load_notification_config() -> dict:
    try:
        with open(NOTIFY_CONFIG_PATH, "r") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


# ── Cloud API Endpoints ──────────────────────────────


@app.post("/api/cloud/login")
async def cloud_login(req: CloudLoginRequest):
    """Step 1: Login to Bambu Cloud with email and password."""
    global cloud_client, cloud_credentials
    cloud_client = BambuCloudClient()
    try:
        result = cloud_client.login(req.email, req.password, req.region)
        # Success - get device list
        devices = cloud_client.get_device_list()
        cloud_credentials = {
            "username": cloud_client.username,
            "token": cloud_client.auth_token,
            "region": cloud_client.region,
            "email": req.email,
        }
        _save_cloud_credentials(cloud_credentials)
        return {"result": result, "devices": devices, "username": cloud_client.username}
    except CodeRequiredError as e:
        # Request verification code automatically
        cloud_client.request_verification_code()
        return {"result": "verify_code_required", "message": str(e)}
    except TfaCodeRequiredError:
        return {"result": "tfa_required", "message": "2FA code required"}
    except CloudflareError as e:
        return {"result": "error", "message": f"Cloudflare challenge: {e}"}
    except PermissionError as e:
        return {"result": "error", "message": str(e)}


@app.post("/api/cloud/request-code")
async def cloud_request_code():
    """Request email verification code."""
    global cloud_client
    if not cloud_client:
        return {"result": "error", "message": "Not logged in"}
    try:
        cloud_client.request_verification_code()
        return {"result": "success", "message": "Code sent"}
    except Exception as e:
        return {"result": "error", "message": str(e)}


@app.post("/api/cloud/verify")
async def cloud_verify(req: CloudVerifyRequest):
    """Step 2: Verify with code (email/SMS) or 2FA."""
    global cloud_client, cloud_credentials
    if not cloud_client:
        return {"result": "error", "message": "Not logged in"}
    try:
        if req.verify_type == "tfa":
            cloud_client.login_with_2fa(req.code)
        else:
            cloud_client.login_with_code(req.code)

        # Login successful - get device list
        devices = cloud_client.get_device_list()
        cloud_credentials = {
            "username": cloud_client.username,
            "token": cloud_client.auth_token,
            "region": cloud_client.region,
            "email": cloud_client.email if hasattr(cloud_client, 'email') else "",
        }
        _save_cloud_credentials(cloud_credentials)
        return {"result": "success", "devices": devices, "username": cloud_client.username}
    except CodeExpiredError as e:
        return {"result": "code_expired", "message": str(e)}
    except CodeIncorrectError as e:
        return {"result": "code_incorrect", "message": str(e)}
    except PermissionError as e:
        return {"result": "error", "message": str(e)}


@app.get("/api/cloud/devices")
async def cloud_devices():
    """Get device list from Bambu Cloud."""
    global cloud_client
    if not cloud_client or not cloud_client.logged_in:
        return {"result": "error", "message": "Not logged in"}
    try:
        devices = cloud_client.get_device_list()
        return {"result": "success", "devices": devices}
    except PermissionError:
        return {"result": "error", "message": "Auth expired. Please login again."}


@app.post("/api/cloud/add")
async def cloud_add_printer(req: PrinterAddRequest):
    """Add a printer from Bambu Cloud to local config."""
    global cloud_client, cloud_credentials
    cloud_host = cloud_client.cloud_mqtt_host if cloud_client else ""

    p = config.add_printer(
        name=req.name,
        serial=req.serial,
        ip=req.ip,
        access_code=req.access_code,
        cloud_mode=True,
        cloud_host=cloud_host,
    )
    if printer_manager:
        printer_manager.add_printer(
            serial=req.serial,
            ip=req.ip,
            access_code=req.access_code,
            cloud_mode=True,
            cloud_host=cloud_host,
            cloud_username=cloud_credentials.get("username", ""),
            cloud_token=cloud_credentials.get("token", ""),
        )
    logger.info("Added cloud printer: %s (%s)", req.name, req.serial)
    return {"success": True, "printer": p}


# ── Health Check ──────────────────────────────────────────

@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "printers_configured": len(config.get_all()),
        "printers_connected": printer_manager.get_connected_printers() if printer_manager else 0,
    }


# ── WebSocket Endpoint ────────────────────────────────────

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await ws_manager.connect(websocket)
    if printer_manager:
        all_status = printer_manager.get_all_status()
        enriched = {}
        for serial, info in all_status.items():
            printer_config = config.get_by_serial(serial)
            enriched[serial] = {
                "status": info.get("status", {}),
                "connected": info.get("connected", False),
                "name": printer_config.get("name", serial) if printer_config else serial,
                "ip": printer_config.get("ip", "") if printer_config else "",
                "cloud_mode": printer_config.get("cloud_mode", False) if printer_config else False,
            }
        await websocket.send_json({"type": "initial_status", "printers": enriched})

    try:
        while True:
            data = await websocket.receive_text()
            if data:
                try:
                    msg = json.loads(data)
                    if msg.get("type") == "ping":
                        await websocket.send_json({"type": "pong"})
                except json.JSONDecodeError:
                    pass
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception as e:
        logger.error("WebSocket error: %s", e)
        ws_manager.disconnect(websocket)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    uvicorn.run("backend.main:app", host="0.0.0.0", port=port, reload=False, log_level="info")
