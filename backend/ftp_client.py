"""FTP client for Bambu Lab printers (implicit FTPS on port 990)."""

import ftplib
import io
import ssl
from typing import Any, BinaryIO, Optional, Tuple

logger = None  # set during import

# FTP default
FTP_PORT = 990
FTP_USER = "bblp"


class ImplicitFTPTLS(ftplib.FTP_TLS):
    """FTP_TLS subclass that supports implicit FTPS (port 990)."""

    def __init__(self, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self._sock: Optional[ssl.SSLSocket] = None

    @property
    def sock(self) -> Optional[ssl.SSLSocket]:  # type: ignore[override]
        return self._sock

    @sock.setter
    def sock(self, value: Any) -> None:  # type: ignore[override]
        if value is not None and not isinstance(value, ssl.SSLSocket):
            value = self.context.wrap_socket(value)  # type: ignore[attr-defined]
        self._sock = value

    def ntransfercmd(self, cmd: str, rest: Optional[str] = None) -> Tuple[Any, int]:
        """Override to wrap data connection in TLS."""
        conn, size = ftplib.FTP.ntransfercmd(self, cmd, rest)
        if getattr(self, "_prot_p", False):
            conn = self.context.wrap_socket(conn, server_hostname=self.host)  # type: ignore[attr-defined]
        return conn, size

    def storbinary(self, cmd: str, fp: BinaryIO, blocksize: int = 8192,  # type: ignore[override]
                    callback: Optional[Any] = None, rest: Optional[str] = None) -> str:
        """Override storbinary to fix SSL shutdown issue."""
        self.voidcmd("TYPE I")
        conn, size = self.transfercmd(cmd, rest)
        try:
            while True:
                buf = fp.read(blocksize)
                if not buf:
                    break
                conn.sendall(buf)  # type: ignore[union-attr]
                if callback:
                    callback(buf)
            if isinstance(conn, ssl.SSLSocket):
                conn.unwrap()
        finally:
            conn.close()  # type: ignore[union-attr]
        return self.voidresp()


class PrinterFTPClient:
    """FTP client for uploading/downloading files to/from Bambu Lab printer."""

    def __init__(
        self,
        server_ip: str,
        access_code: str,
        user: str = FTP_USER,
        port: int = FTP_PORT,
    ):
        self.server_ip = server_ip
        self.port = port
        self.user = user
        self.access_code = access_code
        self._ftps: Optional[ImplicitFTPTLS] = None

    def _connect(self) -> ImplicitFTPTLS:
        """Connect and login to the printer's FTP server."""
        ftps = ImplicitFTPTLS()
        ftps.connect(host=self.server_ip, port=self.port)
        ftps.login(user=self.user, passwd=self.access_code)
        ftps.prot_p()  # Enable TLS data connection
        return ftps

    def upload_file(self, file_data: BinaryIO, file_path: str) -> str:
        """Upload a file to the printer.

        Args:
            file_data: File-like object (BytesIO or opened file in rb mode)
            file_path: Target path on the printer (e.g., "gcodes/my_print.gcode")

        Returns:
            The FTP response string.
        """
        ftps = self._connect()
        try:
            logger and logger.info("Uploading %s to printer...", file_path)
            result = ftps.storbinary(
                f"STOR {file_path}",
                file_data,
                blocksize=32768,
            )
            return result
        finally:
            ftps.quit()

    def download_file(self, file_path: str) -> bytes:
        """Download a file from the printer.

        Args:
            file_path: Path on the printer (e.g., "image/preview.jpg")

        Returns:
            The file content as bytes.
        """
        ftps = self._connect()
        try:
            buf = io.BytesIO()
            logger and logger.info("Downloading %s from printer...", file_path)
            ftps.retrbinary(f"RETR {file_path}", buf.write, blocksize=524288)
            return buf.getvalue()
        finally:
            ftps.quit()

    def delete_file(self, file_path: str) -> str:
        """Delete a file on the printer.

        Args:
            file_path: Path on the printer to delete.

        Returns:
            The FTP response string.
        """
        ftps = self._connect()
        try:
            logger and logger.info("Deleting %s from printer...", file_path)
            return ftps.delete(file_path)
        finally:
            ftps.quit()

    def list_directory(self, path: Optional[str] = None) -> Tuple[str, list[str]]:
        """List files in a directory on the printer.

        Args:
            path: Directory path (e.g., "gcodes", "image", "cache", "timelapse").
                   If None, lists root.

        Returns:
            Tuple of (FTP response string, list of file lines).
        """
        ftps = self._connect()
        try:
            lines: list[str] = []
            cmd = f"LIST {path}" if path else "LIST"
            result = ftps.retrlines(cmd, callback=lines.append)
            return result, lines
        finally:
            ftps.quit()

    def list_gcodes(self) -> Tuple[str, list[str]]:
        """List G-code files on the printer."""
        return self.list_directory("gcodes")

    def list_images(self) -> Tuple[str, list[str]]:
        """List image files on the printer."""
        return self.list_directory("image")

    def list_cache(self) -> Tuple[str, list[str]]:
        """List cache files on the printer."""
        return self.list_directory("cache")

    def list_timelapse(self) -> Tuple[str, list[str]]:
        """List timelapse files on the printer."""
        return self.list_directory("timelapse")
