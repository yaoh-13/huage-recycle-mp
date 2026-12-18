"""HTTP 客户端：所有请求的统一入口，内置 Mock 拦截 + 响应契约校验。"""
from __future__ import annotations

from typing import Any, Dict, List, Optional

import requests

from common.logger import logger
from config.settings import settings
from framework.contract import registry


class HttpResponse:
    """与 requests.Response 对齐的最小响应对象（Mock 与真实请求共用）。"""

    def __init__(self, status_code: int, text: str, method: str, url: str) -> None:
        self.status_code = status_code
        self.text = text
        self.method = method
        self.url = url

    def json(self) -> Any:
        import json

        return json.loads(self.text)


class HttpClient:
    def __init__(self, base_url: Optional[str] = None, mock_server=None) -> None:
        self.base_url = (base_url or settings.BASE_URL).rstrip("/")
        self.timeout = settings.TIMEOUT
        self._session = requests.Session()
        self._mock_server = mock_server
        self.violations: List[str] = []

    def close(self) -> None:
        self._session.close()

    # ---------- 基础方法 ----------
    def request(self, method: str, path: str, json_body: Any = None,
                params: Optional[Dict[str, Any]] = None,
                headers: Optional[Dict[str, str]] = None) -> HttpResponse:
        method = method.upper()
        full_path = path if path.startswith("/") else "/" + path

        mock = self._mock_server.resolve(method, full_path) if self._mock_server is not None else None
        if mock is not None:
            resp = HttpResponse(mock.status_code, mock.text(), method, f"mock://{full_path}")
            logger.debug("MOCK 命中 %s %s -> %s", method, full_path, mock.status_code)
        else:
            url = self.base_url + full_path
            raw = self._session.request(
                method, url, json=json_body, params=params, headers=headers, timeout=self.timeout
            )
            resp = HttpResponse(raw.status_code, raw.text, method, url)

        self._check_contract(method, full_path, resp)
        return resp

    def get(self, path: str, params=None, headers=None) -> HttpResponse:
        return self.request("GET", path, params=params, headers=headers)

    def post(self, path: str, json_body=None, headers=None) -> HttpResponse:
        return self.request("POST", path, json_body=json_body, headers=headers)

    def put(self, path: str, json_body=None, headers=None) -> HttpResponse:
        return self.request("PUT", path, json_body=json_body, headers=headers)

    def delete(self, path: str, headers=None) -> HttpResponse:
        return self.request("DELETE", path, headers=headers)

    # ---------- 契约校验（只告警，不阻断业务） ----------
    def _check_contract(self, method: str, path: str, resp: HttpResponse) -> None:
        if not registry.find(method, path):
            return
        try:
            body = resp.json()
        except Exception:
            violation = f"契约告警 [{method} {path}] 响应不是合法 JSON"
            logger.warning(violation)
            self.violations.append(violation)
            return
        for err in registry.check(method, path, body):
            violation = f"契约告警 {err}"
            logger.warning(violation)
            self.violations.append(violation)
