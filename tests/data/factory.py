"""测试数据工厂：默认值全部使用脱敏演示数据，并结合 TestContext 注入唯一 tag。"""
from config.settings import settings
from framework import TestContext


def recycle_order_payload(ctx: TestContext, **overrides) -> dict:
    payload = {
        "payMethod": "支付宝",
        "express": "顺丰速运",
        "trackingNo": f"{ctx.identity.tag.upper()}-DEMO-TRACK",
        "receive": {
            "name": ctx.tag_text(settings.DEMO_NAME),
            "phone": settings.DEMO_PHONE,
            "address": settings.DEMO_ADDRESS,
        },
        "items": [
            {"name": ctx.tag_text("演示手机"), "count": 2},
            {"name": ctx.tag_text("演示耳机"), "count": 1},
        ],
    }
    payload.update(overrides)
    return payload


def pricing_order_payload(ctx: TestContext, **overrides) -> dict:
    payload = {
        "items": [
            {"id": "101", "name": ctx.tag_text("华为 Mate 80 Pro"), "price": "5080"},
            {"id": "102", "name": ctx.tag_text("华为 Mate 80 Pro Max"), "price": "6899"},
        ]
    }
    payload.update(overrides)
    return payload


def pay_account_payload(ctx: TestContext, **overrides) -> dict:
    payload = {
        "name": ctx.tag_text(settings.DEMO_NAME),
        "type": "支付宝",
        "account": f"{ctx.identity.tag}@demo.test",
    }
    payload.update(overrides)
    return payload
