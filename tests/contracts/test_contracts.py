"""契约测试：确认每个核心端点都注册了 Schema，且真实响应符合 Schema。"""
import pytest

from common import AssertionEngine
from framework import registry


@pytest.mark.contract
def test_registry_covers_core_endpoints():
    assert registry.count() >= 12
    cases = [
        ("GET", "/api/health"),
        ("GET", "/api/bootstrap"),
        ("POST", "/api/orders"),
        ("GET", "/api/orders"),
        ("GET", "/api/recycle-orders"),
        ("POST", "/api/recycle-orders"),
        ("PUT", "/api/recycle-orders/R1/status"),
        ("POST", "/api/admin/price"),
        ("POST", "/api/auth/wx-login"),
        ("GET", "/api/pay-accounts"),
        ("POST", "/api/pay-accounts"),
        ("PUT", "/api/pay-accounts/PA1"),
    ]
    for method, path in cases:
        assert registry.find(method, path), f"缺少契约: {method} {path}"


@pytest.mark.contract
@pytest.mark.P0
def test_live_responses_match_contracts(global_client, api):
    before = len(global_client.violations)

    AssertionEngine(api.system.health()).status(200)
    AssertionEngine(api.system.bootstrap()).status(200)
    AssertionEngine(api.pricing.list()).status(200)
    AssertionEngine(api.recycle.list()).status(200)
    AssertionEngine(api.account.list()).status(200)
    AssertionEngine(api.auth.wx_login()).status(200)

    # 业务错误响应（错误信封）同样受契约校验
    AssertionEngine(api.pricing.create({"items": []})).status(400)
    AssertionEngine(api.recycle.update_status("R-NOT-EXIST-000", "待出货")).status(404)

    new_violations = global_client.violations[before:]
    assert new_violations == [], f"真实响应不符合契约: {new_violations}"
