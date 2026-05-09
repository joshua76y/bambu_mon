"""Camera client for Bambu Lab printers (port 6000 SSL socket)."""

import base64
import logging
import socket
import ssl
import struct
import threading
import time
from typing import Any, Optional

logger = logging.getLogger(__name__)

# Camera default port
CAMERA_PORT = 6000
CAMERA_TIMEOUT = 5.0

# JPEG markers
JPEG_START = b'\xff\xd8\xff\xe0'
JPEG_END = b'\xff\xd9'

# Auth packet constants
AUTH_MAGIC_1 = 0x40
AUTH_MAGIC_2 = 0x3000
AUTH_USERNAME_LEN = 32
AUTH_PASSWORD_LEN = 32


class CameraClient:
    """Connects to a Bambu Lab printer's camera via SSL socket (port 6000)."""

    def __init__(
        self,
        hostname: str,
        access_code: str,
        port: int = CAMERA_PORT,
        username: str = "bblp",
    ):
        self.hostname = hostname
        self.access_code = access_code
        self.port = port
        self.username = username
        self.last_frame: Optional[bytes] = None
        self._alive = False
        self._thread: Optional[threading.Thread] = None

    def start(self) -> bool:
        """Start the camera capture thread."""
        if self._alive:
            return False
        self._alive = True
        self._thread = threading.Thread(target=self._retriever, daemon=True)
        self._thread.start()
        return True

    def stop(self) -> None:
        """Stop the camera capture thread."""
        self._alive = False
        if self._thread is not None:
            self._thread.join(timeout=5)
            self._thread = None

    def get_frame(self) -> Optional[str]:
        """Get the latest camera frame as base64-encoded JPEG."""
        if self.last_frame is None:
            return None
        return base64.b64encode(self.last_frame).decode("utf-8")

    def _build_auth_packet(self) -> bytes:
        """Build the 128-byte authentication packet."""
        data = bytearray(128)
        # First 4 bytes: magic numbers
        struct.pack_into("<I", data, 0, AUTH_MAGIC_1)
        struct.pack_into("<I", data, 4, AUTH_MAGIC_2)
        # Bytes 8-11: reserved (0)
        # Bytes 12-43: username (padded to 32 bytes)
        user_bytes = self.username.encode("ascii")
        data[12:12 + len(user_bytes)] = user_bytes
        # Bytes 44-75: password/access_code (padded to 32 bytes)
        pass_bytes = self.access_code.encode("ascii")
        data[44:44 + len(pass_bytes)] = pass_bytes
        return bytes(data)

    def _retriever(self) -> None:
        """Background thread that continuously receives camera frames."""
        logger.info("Camera thread started for %s:%d", self.hostname, self.port)

        read_chunk_size = 4096
        reconnect_delay = 1.0

        while self._alive:
            try:
                # Create SSL socket connection
                ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
                ctx.check_hostname = False
                ctx.verify_mode = ssl.CERT_NONE

                with socket.create_connection(
                    (self.hostname, self.port), timeout=CAMERA_TIMEOUT
                ) as sock:
                    ssl_sock = ctx.wrap_socket(sock, server_hostname=self.hostname)
                    logger.info("Camera connected to %s:%d", self.hostname, self.port)

                    # Send authentication packet
                    auth_packet = self._build_auth_packet()
                    ssl_sock.write(auth_packet)
                    logger.debug("Camera auth packet sent")

                    # Read response header (16 bytes)
                    header = b""
                    while len(header) < 16 and self._alive:
                        chunk = ssl_sock.recv(16 - len(header))
                        if not chunk:
                            break
                        header += chunk

                    if len(header) == 16:
                        payload_size = int.from_bytes(header[0:4], byteorder="little")
                        logger.debug("Camera auth response, payload_size=%d", payload_size)

                    # Now receive JPEG frames
                    img_buf = bytearray()
                    expected_size = 0
                    ssl_sock.settimeout(2.0)

                    while self._alive:
                        try:
                            dr = ssl_sock.recv(read_chunk_size)
                        except (ssl.SSLWantReadError, socket.timeout):
                            time.sleep(0.1)
                            continue
                        except Exception:
                            break

                        if not dr or len(dr) == 0:
                            time.sleep(0.5)
                            break

                        # Check if this is a header packet (16 bytes)
                        if len(dr) == 16:
                            expected_size = int.from_bytes(dr[0:4], byteorder="little")
                            img_buf = bytearray()
                            continue

                        # Append image data
                        if expected_size > 0:
                            img_buf += bytearray(dr)

                            if len(img_buf) >= expected_size:
                                # Check JPEG markers
                                if img_buf[:4].startswith(JPEG_START[:2]) and img_buf[-2:] == JPEG_END:
                                    self.last_frame = bytes(img_buf[:expected_size])
                                    logger.debug("Camera frame received: %d bytes", expected_size)
                                img_buf = bytearray()
                                expected_size = 0

            except (ConnectionRefusedError, TimeoutError, OSError) as e:
                logger.warning("Camera connection failed for %s: %s", self.hostname, e)
            except Exception as e:
                logger.error("Camera error for %s: %s", self.hostname, e)

            if self._alive:
                time.sleep(reconnect_delay)

        logger.info("Camera thread stopped for %s", self.hostname)

    @property
    def alive(self) -> bool:
        """Check if the camera thread is running."""
        return self._alive and self.last_frame is not None
