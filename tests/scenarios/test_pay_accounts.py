import pytest

from common import AssertionEngine
from data.factory import pay_account_payload


@pytest.mark.P0
def test_list_pay_accounts(api):
    resp = api.account.list()
    a = AssertionEngine(resp).status(200).ok(True)
    accounts = a.extract("accounts")
    assert isinstance(accounts, list) and accounts
    for acc in accounts:
        assert set(acc) >= {"id", "name", "type", "account"}


@pytest.mark.P0
def test_create_and_update_account(api, context):
    payload = pay_account_payload(context)
    resp = api.account.create(payload)
    a = AssertionEngine(resp).status(200).ok(True)
    account_id = a.extract("account.id")
    assert account_id.startswith("PA")
    a.field("account.name", payload["name"])
    a.field("account.type", "支付宝")
    a.field("account.account", payload["account"])
    context.lifecycle.created("pay_account", account_id)

    updated = {"name": context.tag_text("更新后户名"), "type": "银行卡", "account": "6222000000000000"}
    resp = api.account.update(account_id, updated)
    b = AssertionEngine(resp).status(200).ok(True)
    b.field("account.name", updated["name"])
    b.field("account.type", "银行卡")
    b.field("account.account", "6222000000000000")

    accounts = AssertionEngine(api.account.list()).status(200).ok(True).extract("accounts")
    mine = next((acc for acc in accounts if acc["id"] == account_id), None)
    assert mine == {"id": account_id, **updated}


@pytest.mark.P1
def test_seed_account_update_restored_by_lifecycle(api, context):
    accounts = AssertionEngine(api.account.list()).status(200).ok(True).extract("accounts")
    target = next((acc for acc in accounts if acc["id"] == "PA1"), accounts[0])
    snapshot = {"name": target["name"], "type": target["type"], "account": target["account"]}

    def restore():
        resp = api.account.update(target["id"], snapshot)
        AssertionEngine(resp).status(200).ok(True)

    context.lifecycle.register(
        "pay_account", f"还原收款方式 {target['id']} 为初始快照", restore
    )

    alt_type = "微信" if snapshot["type"] != "微信" else "银行卡"
    changed = {
        "name": context.tag_text("演示用户"),
        "type": alt_type,
        "account": f"{context.identity.tag}@demo.test",
    }
    resp = api.account.update(target["id"], changed)
    AssertionEngine(resp).status(200).ok(True).field("account.type", alt_type)

    context.cleanup()
    accounts = AssertionEngine(api.account.list()).status(200).ok(True).extract("accounts")
    after = next(acc for acc in accounts if acc["id"] == target["id"])
    assert after == {"id": target["id"], **snapshot}


@pytest.mark.P1
@pytest.mark.parametrize(
    "overrides, expected_msg",
    [
        ({"name": ""}, "请输入姓名"),
        ({"type": "比特币"}, "收款类型仅支持"),
        ({"account": "   "}, "请输入收款账号"),
    ],
    ids=["empty-name", "bad-type", "empty-account"],
)
def test_create_account_validation(api, context, overrides, expected_msg):
    payload = pay_account_payload(context)
    payload.update(overrides)
    resp = api.account.create(payload)
    AssertionEngine(resp).status(400).ok(False).msg_contains(expected_msg)


@pytest.mark.P1
def test_update_unknown_account_404(api, context):
    resp = api.account.update("PA-NOT-EXIST", pay_account_payload(context))
    AssertionEngine(resp).status(404).ok(False).msg_contains("收款方式不存在")
