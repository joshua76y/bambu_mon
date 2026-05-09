"""mDNS discovery for Bambu Lab printers."""

import socket
import threading
from typing import Callable, List, Optional

from zeroconf import IPVersion, ServiceBrowser, ServiceStateChange, Zeroconf


SERVICE_TYPE = "_bambu._tcp.local."
DISCOVERY_TIMEOUT = 5.0


def parse_service_info(zeroconf, service_type, name, state_change):
    """Parse zeroconf service info into a printer dict."""
    if state_change != ServiceStateChange.Added:
        return None

    info = zeroconf.get_service_info(service_type, name)
    if info is None:
        return None

    # Extract serial from hostname (e.g., "Bambu-ABC123._bambu._tcp.local.")
    raw_name = name.replace(f".{service_TYPE}", "")
    serial = raw_name.replace("Bambu-", "").replace("bambu-", "")

    # Get IP address
    ip = ""
    if info.addresses:
        for addr in info.addresses:
            try:
                ip = socket.inet_ntoa(addr)
                break
            except Exception:
                pass
    elif info.parsed_addresses():
        ip = info.parsed_addresses()[0]

    # Parse properties (key=value from mDNS TXT record)
    props = {}
    if info.properties:
        for key, value in info.properties.items():
            try:
                k = key.decode("utf-8") if isinstance(key, bytes) else key
                v = value.decode("utf-8") if isinstance(value, bytes) else value
                props[k] = v
            except Exception:
                pass

    # Extract useful info from properties
    model = props.get("model", "")
    name_from_props = props.get("name", raw_name)
    version = props.get("ver", "")

    return {
        "name": name_from_props or f"Printer {serial}",
        "serial": serial,
        "ip": ip,
        "port": info.port,
        "model": model,
        "version": version,
        "properties": props,
    }


def discover_printers(timeout: float = DISCOVERY_TIMEOUT) -> List[dict]:
    """Discover Bambu Lab printers on the local network via mDNS.

    Returns a list of dicts with keys:
        name, serial, ip, port, model, version, properties
    """
    discovered = []
    event = threading.Event()

    def on_service_state_change(
        zeroconf: Zeroconf,
        service_type: str,
        name: str,
        state_change: ServiceStateChange,
    ):
        printer = parse_service_info(zeroconf, service_type, name, state_change)
        if printer is not None:
            # Avoid duplicates
            for p in discovered:
                if p["serial"] == printer["serial"]:
                    return
            discovered.append(printer)

    zc = Zeroconf(ip_version=IPVersion.V4Only)
    browser = ServiceBrowser(zc, SERVICE_TYPE, handlers=[on_service_state_change])

    try:
        event.wait(timeout=timeout)
    finally:
        browser.cancel()
        zc.close()

    return discovered
