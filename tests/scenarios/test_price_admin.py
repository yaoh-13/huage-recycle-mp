import pytest

from common import AssertionEngine


def _pick_price_node(api):
    """从 bootstrap 取一条真实存在的报价行 (brand, groupIndex, rowIndex, price)。"""
    prices = AssertionEngine(api.system.bootstrap()).status(200).ok(True).extract("prices")
    for brand, groups in prices.items():
        for group_index, group in enumerate(groups):
            for row_index, row in enumerate(group.get("rows", [])):
                return brand, group_index, row_index, row[1]
    raise AssertionError("bootstrap 中没有可改价的报价行")


def _current_price(api, brand, group_index, row_index) -> int:
    prices = AssertionEngine(api.system.bootstrap()).status(200).ok(True).extract("prices")
    return prices[brand][group_index]["rows"][row_index][1]


@pytest.mark.P0
def test_admin_price_update_and_restore(api, context):
    brand, gi, ri, original = _pick_price_node(api)
    new_price = original + 1 if original < 999999 else original - 1

    def restore():
        resp = api.admin.update_price(brand, gi, ri, original)
        AssertionEngine(resp).status(200).ok(True)

    context.lifecycle.register(
        "price_override", f"恢复 {brand}[{gi}][{ri}] 报价为 {original}", restore
    )

    resp = api.admin.update_price(brand, gi, ri, new_price)
    a = AssertionEngine(resp).status(200).ok(True)
    a.field("brand", brand)
    a.field("groupIndex", gi)
    a.field("rowIndex", ri)
    a.field("price", new_price)

    assert _current_price(api, brand, gi, ri) == new_price

    # 显式触发清理，验证报价已回到原值
    context.cleanup()
    assert _current_price(api, brand, gi, ri) == original


@pytest.mark.P1
@pytest.mark.parametrize(
    "overrides, expected_msg",
    [
        ({"brand": "不存在的品牌"}, "品牌不存在"),
        ({"groupIndex": 99}, "报价组不存在"),
        ({"rowIndex": 99}, "报价行不存在"),
        ({"price": -1}, "价格需为 0~999999 的整数"),
        ({"price": 1.5}, "价格需为 0~999999 的整数"),
        ({"price": "abc"}, "价格需为 0~999999 的整数"),
    ],
    ids=["unknown-brand", "bad-group", "bad-row", "negative-price", "decimal-price", "nan-price"],
)
def test_admin_price_validation(api, overrides, expected_msg):
    brand, gi, ri, original = _pick_price_node(api)
    fields = {"brand": brand, "groupIndex": gi, "rowIndex": ri, "price": original}
    fields.update(overrides)
    resp = api.admin.update_price(fields["brand"], fields["groupIndex"], fields["rowIndex"], fields["price"])
    AssertionEngine(resp).status(400).ok(False).msg_contains(expected_msg)
