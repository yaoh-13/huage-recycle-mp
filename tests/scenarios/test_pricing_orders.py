import pytest

from common import AssertionEngine
from config.settings import settings
from data.factory import pricing_order_payload


@pytest.mark.P0
def test_create_pricing_order(api, context):
    payload = pricing_order_payload(context)
    resp = api.pricing.create(payload)
    a = AssertionEngine(resp).status(200).ok(True)
    order_id = a.extract("orderId")
    assert order_id.startswith("P")
    a.field("count", 2)
    a.field("order.id", order_id)
    a.field("order.count", 2)
    a.field("order.items.0.name", payload["items"][0]["name"])
    a.field("order.userName", settings.DEMO_NAME)
    context.lifecycle.created("pricing_order", order_id)


@pytest.mark.P1
def test_create_pricing_order_empty_items(api):
    resp = api.pricing.create({"items": []})
    AssertionEngine(resp).status(400).ok(False).msg_contains("请先选择求货机型")


@pytest.mark.P1
def test_create_pricing_order_missing_name(api):
    resp = api.pricing.create({"items": [{"id": "101", "name": "  ", "price": "5080"}]})
    AssertionEngine(resp).status(400).ok(False).msg_contains("求货机型信息不完整")


@pytest.mark.P0
def test_list_pricing_orders_contains_created(api, context):
    payload = pricing_order_payload(context)
    created_id = AssertionEngine(api.pricing.create(payload)).status(200).ok(True).extract("orderId")
    context.lifecycle.created("pricing_order", created_id)

    resp = api.pricing.list()
    a = AssertionEngine(resp).status(200).ok(True)
    orders = a.extract("orders")
    mine = next((o for o in orders if o["id"] == created_id), None)
    assert mine is not None, f"列表里找不到刚创建的求货单 {created_id}"
    assert mine["count"] == 2
    assert mine["items"][0]["name"] == payload["items"][0]["name"]
