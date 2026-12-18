"""契约子系统：响应 Schema 注册表 + 轻量校验器（零第三方依赖）。

在 models/ 中注册 Schema 后，所有经过 HttpClient 的响应都会自动按 Schema 校验；
不匹配只打印告警、记录到 client.violations，不阻断业务测试（与参考框架一致）。
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Dict, List, Optional

Schema = Dict[str, Any]

_TYPE_MAP = {
    "object": dict,
    "array": list,
    "string": str,
    "integer": int,
    "number": (int, float),
    "boolean": bool,
}


def _is_type(value: Any, expected: str) -> bool:
    if expected == "integer":
        return isinstance(value, int) and not isinstance(value, bool)
    if expected == "number":
        return isinstance(value, (int, float)) and not isinstance(value, bool)
    if expected == "null":
        return value is None
    py = _TYPE_MAP.get(expected)
    if py is None:
        return True
    return isinstance(value, py)


def validate_schema(value: Any, schema: Schema, path: str = "$") -> List[str]:
    """按声明式 Schema 校验值，返回违规信息列表（空列表 = 通过）。

    支持的规则：
      type（可为列表）/ nullable / enum / oneOf（任一通过即可）
      required / properties / additionalProperties（False 或子 Schema）
      items（子 Schema 或按位置的列表）
    """
    if schema is True or schema is None:
        return []
    if schema is False:
        return [f"{path}: 不允许出现"]

    if value is None and schema.get("nullable"):
        return []

    if "oneOf" in schema:
        details: List[str] = []
        for sub in schema["oneOf"]:
            sub_errors = validate_schema(value, sub, path)
            if not sub_errors:
                return []
            if sub_errors:
                details.append(sub_errors[0])
        return [f"{path}: 不满足 oneOf 任一结构（{' | '.join(details)}）"]

    errors: List[str] = []

    expected_type = schema.get("type")
    if expected_type is not None:
        types = expected_type if isinstance(expected_type, list) else [expected_type]
        if not any(_is_type(value, t) for t in types):
            return [f"{path}: 类型应为 {types}，实际为 {type(value).__name__}"]

    if "enum" in schema and value not in schema["enum"]:
        errors.append(f"{path}: 取值应在 {schema['enum']} 中，实际为 {value!r}")

    if isinstance(value, dict):
        for key in schema.get("required", []):
            if key not in value:
                errors.append(f"{path}: 缺少必填字段 {key}")
        props: Dict[str, Schema] = schema.get("properties", {})
        for key, sub in props.items():
            if key in value:
                errors.extend(validate_schema(value[key], sub, f"{path}.{key}"))
        extra = schema.get("additionalProperties")
        if extra is False:
            for key in value:
                if key not in props:
                    errors.append(f"{path}: 多出未声明字段 {key}")
        elif isinstance(extra, dict):
            for key, item in value.items():
                if key not in props:
                    errors.extend(validate_schema(item, extra, f"{path}.{key}"))

    if isinstance(value, list) and "items" in schema:
        item_schema = schema["items"]
        if isinstance(item_schema, list):
            for idx, (item, sub) in enumerate(zip(value, item_schema)):
                errors.extend(validate_schema(item, sub, f"{path}[{idx}]"))
        else:
            for idx, item in enumerate(value):
                errors.extend(validate_schema(item, item_schema, f"{path}[{idx}]"))
    return errors


@dataclass
class Contract:
    name: str
    method: str
    path: str
    schema: Schema

    def __post_init__(self) -> None:
        # /api/recycle-orders/{id}/status -> /api/recycle-orders/[^/]+/status
        regex = re.sub(r"\{[^/}]+\}", "[^/]+", self.path)
        self._pattern = re.compile(f"^{regex}$")

    def matches(self, method: str, path: str) -> bool:
        return method.upper() == self.method and bool(self._pattern.match(path))


class ContractRegistry:
    def __init__(self) -> None:
        self._contracts: List[Contract] = []

    def register(self, method: str, path: str, schema: Schema, name: Optional[str] = None) -> None:
        cname = name or f"{method.upper()} {path}"
        self._contracts = [c for c in self._contracts if c.name != cname]
        self._contracts.append(Contract(cname, method.upper(), path, schema))

    def find(self, method: str, path: str) -> List[Contract]:
        path_only = path.split("?", 1)[0]
        return [c for c in self._contracts if c.matches(method, path_only)]

    def check(self, method: str, path: str, body: Any) -> List[str]:
        violations: List[str] = []
        for contract in self.find(method, path):
            for err in validate_schema(body, contract.schema):
                violations.append(f"[{contract.name}] {err}")
        return violations

    def count(self) -> int:
        return len(self._contracts)

    @property
    def contracts(self) -> List[Contract]:
        return list(self._contracts)


registry = ContractRegistry()
