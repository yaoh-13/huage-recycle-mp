"""框架核心：把 隔离 / Mock / 契约 三个子系统组装在一起，供 conftest 装配。"""
from .isolation import TestContext, TestIdentity, DataLifecycle
from .mock import MockServer, MockProfile, MockMode, MockResponse, MockNotRegistered
from .contract import registry, ContractRegistry, validate_schema

__all__ = [
    "TestContext", "TestIdentity", "DataLifecycle",
    "MockServer", "MockProfile", "MockMode", "MockResponse", "MockNotRegistered",
    "registry", "ContractRegistry", "validate_schema",
]
