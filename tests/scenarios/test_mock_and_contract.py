"""Mock 与契约的联动验证：命中 Mock、作用域隔离、契约告警不阻断业务。

这些用例（mock 标记）在 hybrid 与纯 mock 两种模式下都可运行，无需真实后端。
"""
import pytest

from common import AssertionEngine, HttpClient
from config.settings import settings
from framework import MockMode, MockProfile, MockResponse, MockServer, MockNotRegistered

MOCK_HEALTH = {"ok": True, "service": "mock-service", "db": "mysql", "time": "2026-01-01 00:00:00"}


@pytest.mark.mock
def test_mock_profile_intercepts_request(mock_session, api):
    profile = MockProfile("health-mock").get("/api/health", MockResponse(200, MOCK_HEALTH))
    mock_session.load(profile)
    resp = api.system.health()
    AssertionEngine(resp).status(200).ok(True).field("service", "mock-service")
    assert resp.url == "mock:///api/health"


@pytest.mark.mock
def test_mock_intercepts_path_parameters(mock_session, api):
    order = {
        "id": "R-MOCK-1",
        "express": "顺丰速运",
        "trackingNo": "MOCK-TRACK-1",
        "status": "已结算",
        "items": [{"name": "演示手机", "count": 1}],
        "itemCount": 1,
        "amount": 88.5,
        "time": "2026-01-01 10:00:00",
        "userName": "演示用户",
        "payMethod": "支付宝",
        "phone": "13800138000",
        "receive": {"name": "演示用户", "phone": "13800138000", "address": "演示地址"},
    }
    profile = MockProfile("status-mock").put(
        "/api/recycle-orders/{id}/status",
        MockResponse(200, {"ok": True, "order": order}),
    )
    mock_session.load(profile)
    resp = api.recycle.update_status("R-MOCK-1", "已结算", amount="88.5")
    a = AssertionEngine(resp).status(200).ok(True)
    a.field("order.id", "R-MOCK-1")
    a.field("order.status", "已结算")
    a.field("order.amount", 88.5)


@pytest.mark.mock
def test_mock_mode_raises_when_route_not_registered():
    ms = MockServer(MockMode.MOCK).start()
    client = HttpClient(settings.BASE_URL, mock_server=ms)
    with pytest.raises(MockNotRegistered):
        client.get("/api/health")


@pytest.mark.mock
def test_bad_mock_triggers_contract_warning_only(mock_session):
    """Mock 返回不合契约的响应：请求照常返回，只记录告警，不阻断业务。"""
    profile = MockProfile("bad-health").get(
        "/api/health", MockResponse(200, {"ok": True, "service": "bad"})
    )
    mock_session.load(profile)
    client = HttpClient(settings.BASE_URL, mock_server=mock_session)
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert client.violations, "不合契约的响应应当产生告警"
    assert any("契约告警" in v and "db" in v for v in client.violations)


@pytest.mark.mock
def test_valid_mock_passes_contract(mock_session):
    profile = MockProfile("good-health").get("/api/health", MockResponse(200, MOCK_HEALTH))
    mock_session.load(profile)
    client = HttpClient(settings.BASE_URL, mock_server=mock_session)
    client.get("/api/health")
    assert client.violations == []


def test_mock_does_not_leak_after_reset(mock_session, api, test_mode):
    """hybrid 模式下：reset 之后请求重新回到真实后端，证明 Mock 无残留。"""
    if test_mode != MockMode.HYBRID:
        pytest.skip("仅在 hybrid 模式下验证 Mock 提示/放行切换")
    profile = MockProfile("tmp-health").get("/api/health", MockResponse(200, MOCK_HEALTH))
    mock_session.load(profile)
    AssertionEngine(api.system.health()).field("service", "mock-service")

    mock_session.reset()
    AssertionEngine(api.system.health()).field("service", "huage-recycle-backend")
