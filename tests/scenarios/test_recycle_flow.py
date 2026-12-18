import pytest

from common import AssertionEngine
from data.factory import recycle_order_payload


def _create_order(api, context) -> str:
    resp = api.recycle.create(recycle_order_payload(context))
    order_id = AssertionEngine(resp).status(200).ok(True).extract("order.id")
    context.lifecycle.created("recycle_order", order_id)
    return order_id


@pytest.mark.P0
def test_status_flow_until_settled(api, context):
    order_id = _create_order(api, context)

    # 待入库 -> 待出货 -> 待结算（不带金额）
    for status in ("待出货", "待结算"):
        resp = api.recycle.update_status(order_id, status)
        AssertionEngine(resp).status(200).ok(True).field("order.status", status)

    # 调整为「已结算」但未填金额 -> 400
    resp = api.recycle.update_status(order_id, "已结算")
    AssertionEngine(resp).status(400).ok(False).msg_contains("必须填写结算金额")

    # 金额格式非法 -> 400，且状态保持待结算
    for bad_amount in ("0", "-8", "12.345", "abc"):
        resp = api.recycle.update_status(order_id, "已结算", amount=bad_amount)
        AssertionEngine(resp).status(400).ok(False)

    # 正确结算
    resp = api.recycle.update_status(order_id, "已结算", amount="88.50")
    a = AssertionEngine(resp).status(200).ok(True)
    a.field("order.status", "已结算")
    a.field("order.amount", 88.5)

    # 已结算状态再次提交且不带金额：保持原金额
    resp = api.recycle.update_status(order_id, "已结算")
    AssertionEngine(resp).status(200).ok(True).field("order.amount", 88.5)

    # 已结算状态可再次带金额修改
    resp = api.recycle.update_status(order_id, "已结算", amount="99.99")
    AssertionEngine(resp).status(200).ok(True).field("order.amount", 99.99)


@pytest.mark.P1
def test_status_validation_errors(api, context):
    order_id = _create_order(api, context)

    resp = api.recycle.update_status(order_id, "已完成")
    AssertionEngine(resp).status(400).ok(False).msg_contains("状态不合法")

    resp = api.recycle.update_status("R-NOT-EXIST-000", "待出货")
    AssertionEngine(resp).status(404).ok(False).msg_contains("报单不存在")


@pytest.mark.P1
def test_seeded_order_status_restored_by_lifecycle(api, context):
    """演示数据生命周期：改动种子报单状态，用例内显式触发清理后验证已还原。"""
    orders = AssertionEngine(api.recycle.list()).status(200).ok(True).extract("orders")
    target = next((o for o in orders if o["id"].startswith("R2026") and o["status"] != "已结算"), None)
    assert target is not None, "需要至少一条未结算的种子报单用于回滚演示"

    order_id = target["id"]
    original_status = target["status"]
    original_amount = target["amount"]

    def restore():
        resp = api.recycle.update_status(order_id, original_status)
        AssertionEngine(resp).status(200).ok(True)

    context.lifecycle.register(
        "recycle_status", f"还原种子报单 {order_id} 状态为 {original_status}", restore
    )

    new_status = "待结算" if original_status != "待结算" else "待出货"
    resp = api.recycle.update_status(order_id, new_status)
    AssertionEngine(resp).status(200).ok(True).field("order.status", new_status)

    # 显式执行清理/回滚，再查询确认状态与金额已恢复
    context.cleanup()
    orders = AssertionEngine(api.recycle.list()).status(200).ok(True).extract("orders")
    after = next(o for o in orders if o["id"] == order_id)
    assert after["status"] == original_status
    assert after["amount"] == original_amount
