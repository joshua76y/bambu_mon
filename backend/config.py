"""Configuration management for Bambu Monitor printers."""

import json
import os
from typing import Optional


class Config:
    """Manages printer configuration stored as JSON file."""

    def __init__(self, config_path: Optional[str] = None):
        if config_path is None:
            config_path = os.path.join(
                os.path.dirname(os.path.abspath(__file__)), "..", "config", "config.json"
            )
        self.config_path = os.path.abspath(config_path)
        self._data = {"printers": []}
        self._load()

    def _load(self):
        if os.path.exists(self.config_path):
            try:
                with open(self.config_path, "r") as f:
                    self._data = json.load(f)
            except (json.JSONDecodeError, IOError):
                self._data = {"printers": []}
        self._ensure_printers_list()

    def _save(self):
        os.makedirs(os.path.dirname(self.config_path), exist_ok=True)
        with open(self.config_path, "w") as f:
            json.dump(self._data, f, indent=2)

    def _ensure_printers_list(self):
        if "printers" not in self._data:
            self._data["printers"] = []

    def add_printer(
        self,
        name: str,
        serial: str,
        ip: str,
        access_code: str,
        cloud_mode: bool = False,
        cloud_host: str = "",
    ) -> dict:
        self._ensure_printers_list()
        # Check for existing printer with same serial
        for p in self._data["printers"]:
            if p["serial"] == serial:
                p.update({
                    "name": name,
                    "ip": ip,
                    "access_code": access_code,
                    "cloud_mode": cloud_mode,
                    "cloud_host": cloud_host,
                })
                self._save()
                return p
        printer = {
            "name": name,
            "serial": serial,
            "ip": ip,
            "access_code": access_code,
            "cloud_mode": cloud_mode,
            "cloud_host": cloud_host,
        }
        self._data["printers"].append(printer)
        self._save()
        return printer

    def remove_printer(self, serial: str) -> bool:
        self._ensure_printers_list()
        initial_len = len(self._data["printers"])
        self._data["printers"] = [
            p for p in self._data["printers"] if p["serial"] != serial
        ]
        if len(self._data["printers"]) < initial_len:
            self._save()
            return True
        return False

    def get_all(self) -> list:
        self._ensure_printers_list()
        return self._data["printers"]

    def get_by_serial(self, serial: str) -> Optional[dict]:
        self._ensure_printers_list()
        for p in self._data["printers"]:
            if p["serial"] == serial:
                return p
        return None

    def list_serials(self) -> list:
        self._ensure_printers_list()
        return [p["serial"] for p in self._data["printers"]]
