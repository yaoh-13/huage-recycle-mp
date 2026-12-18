"""pytest 框架级装配：启动时注册契约，按用例注入 MockServer / HttpClient / TestContext。

运行方式：
    pytest                          # 默认 hybrid：没加载 Mock 就走真实后端
    pytest -m smoke                 # 冒烟
    pytest --mode=live              # 全部走真实服务
    pytest -m mock --mode=mock      # 纯 Mock，离线可跑
    pytest --no-cleanup             # 调试：保留测试数据与状态改动
"""
from __future__ import annotations

import pytest

from common import HttpClient, logger
from config.settings import settings
from framework import MockMode, MockServer, TestContext, registry


def pytest_configure(config):
    from models import register_contracts

    register_contracts()
    logger.info("契约注册完成: %d 条端点", registry.count())
    logger.info("测试目标: %s (ENV=%s)", settings.BASE_URL, settings.ENV)


def pytest_addoption(parser):
    parser.addoption(
        "--mode",
        action="store",
        default=None,
        choices=["live", "mock", "hybrid"],
        help="测试模式: live=真实服务, mock=全部 Mock, hybrid=混合（默认）",
    )
    parser.addoption(
        "--no-cleanup",
        action="store_true",
        default=False,
        help="跳过用例结束后的清理/回滚（调试用）",
    )


def pytest_collection_modifyitems(config, items):
    """live 模式下 Mock 不生效：自动跳过 mock 标记用例，避免误报失败。"""
    if (config.getoption("--mode") or "hybrid") == "live":
        skip_mock = pytest.mark.skip(reason="live 模式忽略 Mock，跳过 mock 用例")
        for item in items:
            if "mock" in item.keywords:
                item.add_marker(skip_mock)


def pytest_report_header(config):
    mode = config.getoption("--mode") or "hybrid"
    return [f"测试模式: {mode} | BASE_URL: {settings.BASE_URL} | 契约数: {registry.count()}"]


# ==================== Session 级 ====================


@pytest.fixture(scope="session")
def test_mode(request) -> MockMode:
    return MockMode(request.config.getoption("--mode") or "hybrid")


@pytest.fixture(scope="session")
def mock_server(test_mode):
    ms = MockServer(test_mode)
    ms.start(test_mode)
    yield ms
    ms.stop()


@pytest.fixture(scope="session")
def global_client(mock_server):
    """会话级共享客户端：复用连接，内置 Mock 拦截与契约校验。"""
    client = HttpClient(settings.BASE_URL, mock_server=mock_server)
    yield client
    client.close()


@pytest.fixture
def mock_session(mock_server):
    """函数级 Mock 作用域：用例内加载的 Profile 仅在当前用例生效，结束自动清空。"""
    yield mock_server
    mock_server.reset()


# ==================== 用例级 ====================


@pytest.fixture
def api(global_client):
    from apis import APIs

    return APIs(global_client)


@pytest.fixture
def context(request, global_client):
    """每个用例独享的上下文：identity 打标 + lifecycle 自动回滚。"""
    ctx = TestContext(request.node.name)
    yield ctx
    if not request.config.getoption("--no-cleanup"):
        ctx.cleanup()
