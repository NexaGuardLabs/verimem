"""Minimal zero-dependency Python client for the VeriMem REST API."""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from typing import Any


class VeriMemClient:
    """HTTP client for a running VeriMem server (default http://127.0.0.1:3456)."""

    def __init__(
        self,
        base_url: str = "http://127.0.0.1:3456",
        api_key: str | None = None,
        timeout: float = 10.0,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key if api_key is not None else os.environ.get("VERIMEM_API_KEY")
        self.timeout = timeout

    def _request(self, method: str, path: str, body: dict[str, Any] | None = None) -> dict[str, Any]:
        headers = {"Accept": "application/json"}
        data: bytes | None = None
        if body is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(body).encode("utf-8")
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"

        req = urllib.request.Request(
            f"{self.base_url}{path}",
            data=data,
            headers=headers,
            method=method,
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"VeriMem HTTP {exc.code}: {detail}") from exc

    def add_memory(
        self,
        user_id: str,
        content: str,
        *,
        tags: list[str] | None = None,
        importance: int = 3,
        source: str = "python-sdk",
    ) -> dict[str, Any]:
        return self._request(
            "POST",
            "/v1/memory/add",
            {
                "userId": user_id,
                "content": content,
                "tags": tags or [],
                "importance": importance,
                "source": source,
            },
        )

    def recall_context(
        self,
        user_id: str,
        query: str = "",
        *,
        limit: int = 10,
        max_chars: int = 2000,
    ) -> dict[str, Any]:
        return self._request(
            "POST",
            "/v1/memory/context",
            {
                "userId": user_id,
                "query": query,
                "limit": limit,
                "maxChars": max_chars,
            },
        )

    def export_memories(self, user_id: str) -> dict[str, Any]:
        return self._request("GET", f"/v1/memory/export/{user_id}")
