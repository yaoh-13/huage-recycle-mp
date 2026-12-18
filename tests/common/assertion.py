"""断言引擎：对 JSON 响应做状态码 / 业务 ok / 字段 / 路径提取断言。

用法：
    AssertionEngine(resp).status(200).ok(True).field("order.status", "待入库")
    order_id = AssertionEngine(resp).extract("order.id")
"""
from typing import Any

_MISSING = object()


class AssertionEngine:
    def __init__(self, resp) -> None:
        self.resp = resp

    def _fail(self, message: str) -> None:
        body = self.resp.text or ""
        if len(body) > 500:
            body = body[:500] + "...(truncated)"
        raise AssertionError(
            f"{message} | {self.resp.method} {self.resp.url} -> HTTP {self.resp.status_code} | body={body}"
        )

    def json(self) -> Any:
        try:
            return self.resp.json()
        except Exception:
            self._fail("响应不是合法 JSON")

    def status(self, expected: int = 200) -> "AssertionEngine":
        if self.resp.status_code != expected:
            self._fail(f"期望 HTTP {expected}，实际 {self.resp.status_code}")
        return self

    def ok(self, expected: bool = True) -> "AssertionEngine":
        data = self.json()
        actual = data.get("ok") if isinstance(data, dict) else None
        if actual is not expected:
            self._fail(f"期望 ok={expected}，实际 {actual}")
        return self

    def field(self, path: str, expected: Any) -> "AssertionEngine":
        actual = self.extract(path)
        if actual != expected:
            self._fail(f"字段 {path} 期望 {expected!r}，实际 {actual!r}")
        return self

    def contains(self, path: str, needle: Any) -> "AssertionEngine":
        value = self.extract(path)
        if needle not in value:
            self._fail(f"字段 {path} 不包含 {needle!r}，实际 {value!r}")
        return self

    def msg_contains(self, needle: str) -> "AssertionEngine":
        return self.contains("msg", needle)

    def extract(self, path: str, default: Any = _MISSING) -> Any:
        """按点号路径取值：支持 dict 键与 list 下标，如 order.items.0.name。"""
        current: Any = self.json()
        for part in path.split("."):
            if isinstance(current, dict) and part in current:
                current = current[part]
            elif isinstance(current, list) and part.lstrip("-").isdigit():
                idx = int(part)
                if -len(current) <= idx < len(current):
                    current = current[idx]
                elif default is not _MISSING:
                    return default
                else:
                    self._fail(f"路径 {path} 下标越界（list 长度 {len(current)}）")
            elif default is not _MISSING:
                return default
            else:
                self._fail(f"路径 {path} 不存在于响应中")
        return current
