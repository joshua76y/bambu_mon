"""Bambu Lab Cloud API client for adding printers via cloud account."""

import base64
import json
import logging
from typing import Any, Dict, List, Optional, Tuple

import requests

logger = logging.getLogger(__name__)

# API Base URLs
API_BASE_COM = "https://api.bambulab.com"
API_BASE_CN = "https://api.bambulab.cn"
BAMBU_COM = "https://bambulab.com"

# China MQTT
MQTT_HOST_CN = "cn.mqtt.bambulab.com"
MQTT_HOST_GLOBAL = "us.mqtt.bambulab.com"

# ── Custom Exceptions ──────────────────────────────────────────


class CloudflareError(Exception):
    """Cloudflare challenge triggered."""


class CodeRequiredError(Exception):
    """Email/sms verification code is required to continue login."""


class CodeExpiredError(Exception):
    """Verification code has expired."""


class CodeIncorrectError(Exception):
    """Verification code is incorrect."""


class TfaCodeRequiredError(Exception):
    """Two-factor authentication code is required."""


# ── BambuCloudClient ───────────────────────────────────────────


class BambuCloudClient:
    """Client for Bambu Lab Cloud API.

    Supports email/password login, verification code login, 2FA,
    device listing, and cloud MQTT connection info.
    """

    def __init__(self):
        self._region: str = ""
        self._email: str = ""
        self._password: str = ""
        self._auth_token: str = ""       # JWT access token
        self._username: str = ""         # e.g. "u_1234567890"
        self._tfa_key: Optional[str] = None

    # ── Properties ─────────────────────────────────────────────────

    @property
    def auth_token(self) -> str:
        return self._auth_token

    @property
    def username(self) -> str:
        return self._username

    @property
    def region(self) -> str:
        return self._region

    @property
    def logged_in(self) -> bool:
        return bool(self._auth_token)

    @property
    def cloud_mqtt_host(self) -> str:
        return MQTT_HOST_CN if self._region == "China" else MQTT_HOST_GLOBAL

    # ── URL Helpers ───────────────────────────────────────────────

    def _api_url(self, path: str) -> str:
        """Build API URL, replacing .com with .cn for China region."""
        base = API_BASE_COM
        if self._region == "China":
            base = API_BASE_CN
        return f"{base}{path}"

    # ── Headers ───────────────────────────────────────────────────

    def _get_headers(self) -> Dict[str, str]:
        return {
            "User-Agent": "bambu_network_agent/01.09.05.01",
            "X-BBL-Client-Name": "BambuMonitor",
            "X-BBL-Client-Type": "slicer",
            "X-BBL-Client-Version": "01.09.05.51",
            "X-BBL-Language": "en-US",
            "accept": "application/json",
            "Content-Type": "application/json",
            "Accept-Encoding": "gzip, deflate",
        }

    def _get_auth_headers(self) -> Dict[str, str]:
        headers = self._get_headers()
        if self._auth_token:
            headers["Authorization"] = f"Bearer {self._auth_token}"
        return headers

    # ── Login - Step 1: Email/Password ────────────────────────────

    def login(self, email: str, password: str, region: str = "Global") -> str:
        """Login to Bambu Cloud with email and password.

        Args:
            email: Bambu Lab account email (or phone number for SMS)
            password: Account password
            region: "China" or "Global"

        Returns:
            "success" | "verify_code_required" | "tfa_required"

        Raises:
            CloudflareError: If request is blocked by Cloudflare
        """
        self._region = region
        self._email = email
        self._password = password

        url = self._api_url("/v1/user-service/user/login")
        payload = {
            "account": email,
            "password": password,
            "apiError": "",
        }

        logger.info("Logging into Bambu Cloud as %s (region=%s)", email, region)

        try:
            resp = requests.post(url, json=payload, headers=self._get_headers(), timeout=15)
        except requests.RequestException as e:
            logger.error("Login request failed: %s", e)
            raise

        return self._handle_login_response(resp)

    def _handle_login_response(self, resp: requests.Response) -> str:
        """Process login response and return next step indicator."""
        data = resp.json()

        # Detect Cloudflare challenge
        if resp.status_code in (403, 429) and "cloudflare" in resp.text.lower():
            raise CloudflareError("Cloudflare challenge triggered. Try again later.")

        # Successful auth - access token returned
        token = data.get("accessToken") or data.get("access_token") or data.get("token")
        if token:
            self._auth_token = token
            self._username = self._extract_username_from_token()
            logger.info("Cloud login successful, username=%s", self._username)
            return "success"

        # Verification code required (email or SMS)
        login_type = data.get("loginType", "")
        if login_type == "verifyCode":
            msg = data.get("message", "")
            logger.info("Verification code required: %s", msg)
            raise CodeRequiredError(msg or "Verification code required")

        # Two-factor auth required
        if login_type == "tfa" or resp.status_code == 403:
            tfa_key = data.get("tfaKey") or data.get("tfa_key")
            if tfa_key:
                self._tfa_key = tfa_key
            raise TfaCodeRequiredError("2FA code required")

        # Unexpected response
        error_msg = data.get("message", f"Login failed (status={resp.status_code})")
        logger.warning("Login failed: %s", error_msg)
        raise PermissionError(error_msg)

    # ── Login - Step 2a: Verification Code ────────────────────────

    def request_verification_code(self) -> bool:
        """Request email (or SMS) verification code.

        Returns True if code was sent successfully.
        """
        if "@" in self._email:
            url = self._api_url("/v1/user-service/user/sendemail/code")
            payload = {"email": self._email, "type": "codeLogin"}
        else:
            # SMS code - use .com base since SMS endpoint is different
            sms_url = "https://bambulab.cn/api/v1/user-service/user/sendsmscode"
            if self._region != "China":
                sms_url = "https://api.bambulab.com/v1/user-service/user/sendsmscode"
            url = sms_url
            payload = {"phone": self._email, "type": "codeLogin"}

        logger.info("Requesting verification code for %s", self._email)
        resp = requests.post(url, json=payload, headers=self._get_headers(), timeout=15)
        data = resp.json()

        if data.get("code") == "0" or resp.status_code == 200:
            logger.info("Verification code sent")
            return True

        error_msg = data.get("message", f"Failed to send code (status={resp.status_code})")
        logger.warning("Failed to send code: %s", error_msg)
        raise PermissionError(error_msg)

    def login_with_code(self, code: str) -> str:
        """Complete login using verification code.

        Args:
            code: The verification code received via email/SMS

        Returns:
            "success" on success
        """
        url = self._api_url("/v1/user-service/user/login")
        payload = {
            "account": self._email,
            "code": code,
        }

        logger.info("Logging in with verification code")
        resp = requests.post(url, json=payload, headers=self._get_headers(), timeout=15)

        data = resp.json()
        token = data.get("accessToken") or data.get("access_token") or data.get("token")

        if token:
            self._auth_token = token
            self._username = self._extract_username_from_token()
            logger.info("Code login successful, username=%s", self._username)
            return "success"

        # Check for code errors
        code_val = data.get("code", "")
        if resp.status_code == 400:
            if code_val == "1":
                # Code expired - request new one automatically
                self.request_verification_code()
                raise CodeExpiredError("Verification code has expired. A new code has been sent.")
            elif code_val == "2":
                raise CodeIncorrectError("Verification code is incorrect.")

        error_msg = data.get("message", f"Code login failed (status={resp.status_code})")
        raise PermissionError(error_msg)

    # ── Login - Step 2b: Two-Factor Auth ──────────────────────────

    def login_with_2fa(self, code: str) -> str:
        """Complete login using 2FA code.

        Args:
            code: The 2FA code from authenticator app

        Returns:
            "success" on success
        """
        if not self._tfa_key:
            raise PermissionError("No TFA key available. Start with login() first.")

        url = f"{BAMBU_COM}/api/sign-in/tfa"
        payload = {
            "tfaKey": self._tfa_key,
            "tfaCode": code,
        }

        logger.info("Logging in with 2FA code")
        resp = requests.post(url, json=payload, headers=self._get_headers(), timeout=15)

        # 2FA token is in the response cookie
        token = resp.cookies.get("token")
        if not token:
            data = resp.json()
            token = data.get("token") or data.get("accessToken") or data.get("access_token")

        if token:
            self._auth_token = token
            self._username = self._extract_username_from_token()
            logger.info("2FA login successful, username=%s", self._username)
            return "success"

        error_msg = f"2FA login failed (status={resp.status_code})"
        logger.warning(error_msg)
        raise PermissionError(error_msg)

    # ── Token Parsing ─────────────────────────────────────────────

    def _extract_username_from_token(self) -> str:
        """Extract username from JWT token or via API.

        JWT format: header.payload.signature
        The payload contains the "username" field (e.g. "u_1234567890").
        """
        # Try JWT parsing
        parts = self._auth_token.split(".")
        if len(parts) == 3:
            try:
                # Base64 decode the payload (middle part)
                payload_b64 = parts[1]
                # Add padding
                padding = 4 - len(payload_b64) % 4
                if padding != 4:
                    payload_b64 += "=" * padding
                payload_bytes = base64.b64decode(payload_b64)
                payload_data = json.loads(payload_bytes)
                username = payload_data.get("username", "")
                if username:
                    return username
            except (json.JSONDecodeError, base64.binascii.Error, ValueError):
                pass

        # Fallback: get username from preference API
        try:
            url = self._api_url("/v1/design-user-service/my/preference")
            resp = requests.get(url, headers=self._get_auth_headers(), timeout=10)
            if resp.status_code == 200:
                data = resp.json()
                uid = data.get("uid", "")
                if uid:
                    return f"u_{uid}"
        except Exception as e:
            logger.warning("Failed to fetch username from preference API: %s", e)

        logger.warning("Could not extract username from token")
        return ""

    # ── Device List ───────────────────────────────────────────────

    def get_device_list(self) -> List[Dict[str, Any]]:
        """Get list of printers associated with the cloud account.

        Returns:
            List of device dicts with keys:
                dev_id (str): Device serial number
                name (str): Device display name
                dev_access_code (str): Device access code
                dev_product_name (str): Product name (e.g. "X1 Carbon", "P1S")
                online (bool): Whether device is currently online
                print_status (str): Current print status
                nozzle_diameter (float): Nozzle size

        Raises:
            PermissionError: If auth token is invalid or expired
        """
        if not self._auth_token:
            raise PermissionError("Not logged in. Call login() first.")

        url = self._api_url("/v1/iot-service/api/user/bind")
        logger.info("Fetching device list from Bambu Cloud")

        resp = requests.get(url, headers=self._get_auth_headers(), timeout=15)

        if resp.status_code == 401:
            raise PermissionError("Auth token expired. Please login again.")

        data = resp.json()
        devices = data.get("devices", [])
        logger.info("Found %d devices in cloud", len(devices))
        return devices

    def test_authentication(self) -> bool:
        """Test whether the current auth token is valid."""
        try:
            devices = self.get_device_list()
            return devices is not None
        except Exception:
            return False

    # ── Serialize / Deserialize ───────────────────────────────────

    def to_dict(self) -> Dict[str, str]:
        """Serialize client state for persistence."""
        return {
            "region": self._region,
            "email": self._email,
            "auth_token": self._auth_token,
            "username": self._username,
        }

    def from_dict(self, data: Dict[str, str]):
        """Restore client state from dict."""
        self._region = data.get("region", "Global")
        self._email = data.get("email", "")
        self._auth_token = data.get("auth_token", "")
        self._username = data.get("username", "")
