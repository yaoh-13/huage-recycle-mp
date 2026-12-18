import pytest

from common import AssertionEngine
from config.settings import settings
from data.factory import recycle_order_payload


@pytest.mark.smoke
@pytest.mark.P0
def test_create_recycle_order(api, context):
    payload = recycle_order_payload(context)
    resp = api.recycle.create(payload)
    a = AssertionEngine(resp).status(200).ok(True)
    order_id = a.extract("order.id")
    assert order_id.startswith("R")
    a.field("order.status", "待入库")
    a.field("order.amount", 0)
    a.field("order.itemCount", 3)
    a.field("order.trackingNo", payload["trackingNo"])
    a.field("order.userName", payload["receive"]["name"])
    a.field("order.payMethod", "支付宝")
    a.field("order.phone", settings.DEMO_PHONE)
    a.field("order.receive.address", settings.DEMO_ADDRESS)
    context.lifecycle.created("recycle_order", order_id)


@pytest.mark.P0
def test_list_recycle_orders_contains_created(api, context):
    payload = recycle_order_payload(context)
    created_id = AssertionEngine(api.recycle.create(payload)).status(200).ok(True).extract("order.id")
    context.lifecycle.created("recycle_order", created_id)

    resp = api.recycle.list()
    a = AssertionEngine(resp).status(200).ok(True)
    orders = a.extract("orders")
    mine = next((o for o in orders if o["id"] == created_id), None)
    assert mine is not None, f"列表里找不到刚创建的报单 {created_id}"
    assert mine["status"] == "待入库"
    assert mine["receive"]["name"] == payload["receive"]["name"]


def _set(path: str, value):
    def mutate(payload: dict) -> dict:
        keys = path.split(".")
        target = payload
        for key in keys[:-1]:
            target = target[key]
        target[keys[-1]] = value
        return payload

    return mutate


@pytest.mark.P1
@pytest.mark.parametrize(
    "mutate, expected_msg",
    [
        (_set("payMethod", "比特币"), "请选择正确的收款方式"),
        (_set("express", "   "), "请选择快递公司"),
        (_set("trackingNo", ""), "请输入快递单号"),
        (_set("receive.name", ""), "请填写收货人姓名"),
        (_set("receive.phone", ""), "请填写收货人电话"),
        (_set("receive.address", ""), "请填写收货地址"),
        (_set("items", []), "请填写回收物品"),
        (_set("items", [{"name": "", "count": 1}]), "请输入回收物品名称"),
        (_set("items", [{"name": "演示手机", "count": 0}]), "回收物品数量需为 1~9999 的整数"),
        (_set("items", [{"name": "演示手机", "count": 1.5}]), "回收物品数量需为 1~9999 的整数"),
        (_set("items", [{"name": "演示手机", "count": 10000}]), "回收物品数量需为 1~9999 的整数"),
    ],
    ids=[
        "bad-payMethod", "empty-express", "empty-trackingNo", "empty-receive-name",
        "empty-receive-phone", "empty-receive-address", "empty-items", "empty-item-name",
        "count-zero", "count-decimal", "count-too-large",
    ],
)
def test_create_recycle_order_validation(api, context, mutate, expected_msg):
    payload = mutate(recycle_order_payload(context))
    resp = api.recycle.create(payload)
    AssertionEngine(resp).status(400).ok(False).msg_contains(expected_msg)
