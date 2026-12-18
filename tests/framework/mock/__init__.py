"""Mock 子系统：声明式 MockProfile + 模式切换（live / mock / hybrid）。

- live   : 全部走真实 HTTP，已加载的 Profile 不生效
- mock   : 全部走 Mock，未注册 Mock 的请求直接抛 MockNotRegistered
- hybrid : 命中的 Mock 优先，其余放行真实 HTTP

用法：
    profile = MockProfile("health")
    profile.get("/api/health", MockResponse(200, {"ok": True, "db": "mock"}))
    mock_session.load(profile)      # 仅当前用例生效，fixture 结束自动 reset
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional


class MockMode(str, Enum):
    LIVE = "live"
    MOCK = "mock"
    HYBRID = "hybrid"


class MockNotRegistered(RuntimeError):
    """mock 模式下请求了未注册 Mock 的接口。"""


@dataclass
class MockResponse:
    status_code: int = 200
    body: Any = None
    headers: Dict[str, str] = field(default_factory=dict)

    def text(self) -> str:
        if isinstance(self.body, str):
            return self.body
        return json.dumps(self.body, ensure_ascii=False)


@dataclass
class _Route:
    method: str
    path: str
    response: MockResponse
    pattern: re.Pattern

    def matches(self, method: str, path: str) -> bool:
        return method == self.method and bool(self.pattern.match(path))


class MockProfile:
    def __init__(self, name: str) -> None:
        self.name = name
        self.routes: List[_Route] = []

    def get(self, path: str, response: MockResponse) -> "MockProfile":
        return self._add("GET", path, response)

    def post(self, path: str, response: MockResponse) -> "MockProfile":
        return self._add("POST", path, response)

    def put(self, path: str, response: MockResponse) -> "MockProfile":
        return self._add("PUT", path, response)

    def delete(self, path: str, response: MockResponse) -> "MockProfile":
        return self._add("DELETE", path, response)

    def _add(self, method: str, path: str, response: MockResponse) -> "MockProfile":
        regex = re.sub(r"\{[^/}]+\}", "[^/]+", path)
        self.routes.append(_Route(method, path, response, re.compile(f"^{regex}$")))
        return self

    def match(self, method: str, path: str) -> Optional[MockResponse]:
        for route in reversed(self.routes):
            if route.matches(method.upper(), path):
                return route.response
        return None


class MockServer:
    def __init__(self, mode: MockMode = MockMode.HYBRID) -> None:
        self.mode = MockMode(mode)
        self._profiles: List[MockProfile] = []
        self._started = False

    def start(self, mode: Optional[MockMode] = None) -> "MockServer":
        if mode is not None:
            self.mode = MockMode(mode)
        self._started = True
        return self

    def stop(self) -> None:
        self._started = False

    def load(self, profile: MockProfile) -> "MockServer":
        self._profiles.append(profile)
        return self

    def reset(self) -> None:
        self._profiles.clear()

    @property
    def active_profiles(self) -> int:
        return len(self._profiles)

    def resolve(self, method: str, path: str) -> Optional[MockResponse]:
        """命中则返回 MockResponse；返回 None 表示放行真实请求。"""
        if not self._started or self.mode == MockMode.LIVE:
            return None
        path_only = path.split("?", 1)[0]
        for profile in reversed(self._profiles):
            hit = profile.match(method, path_only)
            if hit is not None:
                return hit
        if self.mode == MockMode.MOCK:
            raise MockNotRegistered(f"mock 模式下未注册 Mock：{method.upper()} {path_only}")
        return None
