import pytest

from common import AssertionEngine
from config.settings import settings


@pytest.mark.smoke
@pytest.mark.P0
def test_health(api):
    resp = api.system.health()
    AssertionEngine(resp).status(200).ok(True).field("db", "mysql").field("service", "huage-recycle-backend")


@pytest.mark.P0
def test_bootstrap_returns_demo_data(api):
    resp = api.system.bootstrap()
    a = AssertionEngine(resp).status(200).ok(True)
    a.field("user.name", settings.DEMO_NAME)
    a.field("user.phone", settings.DEMO_PHONE)
    a.field("user.address", settings.DEMO_ADDRESS)
    a.field("shipTo.name", settings.DEMO_NAME)
    orders = a.extract("recycleOrders")
    assert isinstance(orders, list) and len(orders) >= 1
    prices = a.extract("prices")
    assert isinstance(prices, dict) and prices
