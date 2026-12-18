"""隔离子系统：每次测试运行一个唯一身份 + 资源生命周期回滚。

- TestIdentity : run_id / test_name / tag；给新建数据打唯一前缀，避免并行或重复运行互相踩数据
- DataLifecycle: 记录本次用例产生的资源与改动前的快照，用例结束按优先级自动回滚
- TestContext   : 组合 identity + lifecycle，由 conftest 注入用例
"""
from __future__ import annotations

import time
import uuid
from dataclasses import dataclass
from typing import Any, Callable, Dict, List, Optional

from common.logger import logger

# 清理优先级：数字越大越先执行（先恢复报价，再还原状态与账户）
DEFAULT_PRIORITY = {
    "price_override": 100,
    "recycle_status": 80,
    "pay_account": 60,
    "pricing_order": 20,
    "recycle_order": 10,
}


@dataclass
class TestIdentity:
    __test__ = False  # 避免 pytest 把框架类当成测试用例收集

    run_id: str
    test_name: str
    timestamp: float
    tag: str

    @classmethod
    def new(cls, test_name: str) -> "TestIdentity":
        short_id = uuid.uuid4().hex[:8]
        return cls(
            run_id=f"{short_id}_{time.strftime('%Y%m%d_%H%M%S')}",
            test_name=test_name,
            timestamp=time.time(),
            tag=f"t{short_id}",
        )

    def apply_to(self, data: Dict[str, Any], fields: Optional[List[str]] = None) -> Dict[str, Any]:
        """返回新 dict：给指定字符串字段加 `<tag>_` 前缀（空值或已带前缀的不动）。"""
        result = dict(data)
        targets = fields or [k for k in ("name", "username") if k in result]
        for f in targets:
            v = result.get(f)
            if isinstance(v, str) and v and not v.startswith(self.tag + "_"):
                result[f] = f"{self.tag}_{v}"
        return result

    def tag_text(self, value: str) -> str:
        return f"{self.tag}_{value}"

    def marker(self, resource_type: str, resource_id: Any) -> str:
        return f"{self.tag}:{resource_type}:{resource_id}"


@dataclass
class CleanupTask:
    resource_type: str
    description: str
    action: Callable[[], None]
    priority: int


class DataLifecycle:
    def __init__(self, identity: TestIdentity) -> None:
        self._identity = identity
        self._tasks: List[CleanupTask] = []
        self._created: List[str] = []

    def created(self, resource_type: str, resource_id: Any) -> "DataLifecycle":
        """登记一个本次用例创建的资源（用于追溯；后端无删除接口时不做物理删除）。"""
        marker = self._identity.marker(resource_type, resource_id)
        self._created.append(marker)
        logger.info("  已登记创建资源: %s", marker)
        return self

    def register(self, resource_type: str, description: str, action: Callable[[], None],
                 priority: Optional[int] = None) -> "DataLifecycle":
        """登记一个回滚动作（通常是恢复改动前的快照）。"""
        self._tasks.append(CleanupTask(
            resource_type=resource_type,
            description=description,
            action=action,
            priority=DEFAULT_PRIORITY.get(resource_type, 50) if priority is None else priority,
        ))
        return self

    def cleanup(self) -> None:
        if not self._tasks:
            return
        ordered = sorted(self._tasks, key=lambda t: t.priority, reverse=True)
        self._tasks.clear()
        for task in ordered:
            try:
                task.action()
                logger.info("  已清理[%s] %s", task.resource_type, task.description)
            except Exception as exc:  # 单项清理失败只告警，不中断其它任务
                logger.warning("  清理失败[%s] %s -> %s", task.resource_type, task.description, exc)

    @property
    def task_count(self) -> int:
        return len(self._tasks)

    @property
    def created_markers(self) -> List[str]:
        return list(self._created)


class TestContext:
    __test__ = False  # 避免 pytest 把框架类当成测试用例收集

    def __init__(self, test_name: str) -> None:
        self.identity = TestIdentity.new(test_name)
        self.lifecycle = DataLifecycle(self.identity)
        self._start_time = time.time()

    def tag(self, data: Dict[str, Any], fields: Optional[List[str]] = None) -> Dict[str, Any]:
        return self.identity.apply_to(data, fields)

    def tag_text(self, value: str) -> str:
        return self.identity.tag_text(value)

    @property
    def elapsed(self) -> float:
        return time.time() - self._start_time

    def cleanup(self) -> None:
        self.lifecycle.cleanup()
