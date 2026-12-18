"""数据模型与契约 Schema：register_contracts() 在 pytest 启动时统一注册。

每个端点 Schema = oneOf[成功结构, 错误信封]，因此 4xx 业务错误也按契约校验。
"""
from framework import registry

ORDER_STATUS = ["待入库", "待出货", "待结算", "已结算", "退货"]
PAY_TYPES = ["支付宝", "微信", "银行卡"]

USER = {
    "type": "object",
    "required": ["name", "phone", "address"],
    "properties": {
        "name": {"type": "string"},
        "phone": {"type": "string"},
        "address": {"type": "string"},
    },
}

ERROR = {
    "type": "object",
    "required": ["ok", "msg"],
    "properties": {
        "ok": {"type": "boolean", "enum": [False]},
        "msg": {"type": "string"},
    },
}

HEALTH_SUCCESS = {
    "type": "object",
    "required": ["ok", "service", "db", "time"],
    "properties": {
        "ok": {"type": "boolean", "enum": [True]},
        "service": {"type": "string"},
        "db": {"type": "string", "enum": ["mysql"]},
        "time": {"type": "string"},
    },
}

# 报价行：[配置名称, 价格]
PRICE_ROW = {"type": "array", "items": [{"type": "string"}, {"type": "number"}]}

PRICE_GROUP = {
    "type": "object",
    "required": ["rows"],
    "properties": {
        "title": {"type": "string"},
        "time": {"type": "string"},
        "badge": {"type": "string"},
        "rows": {"type": "array", "items": PRICE_ROW},
    },
}

RECYCLE_ORDER = {
    "type": "object",
    "required": [
        "id", "express", "trackingNo", "status", "items", "itemCount",
        "amount", "time", "userName", "payMethod", "phone", "receive",
    ],
    "properties": {
        "id": {"type": "string"},
        "express": {"type": "string"},
        "trackingNo": {"type": "string"},
        "status": {"type": "string", "enum": ORDER_STATUS},
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["name", "count"],
                "properties": {"name": {"type": "string"}, "count": {"type": "integer"}},
            },
        },
        "itemCount": {"type": "integer"},
        "amount": {"type": "number"},
        "time": {"type": "string"},
        "userName": {"type": "string"},
        "payMethod": {"type": "string"},
        "phone": {"type": "string"},
        "receive": {
            "type": "object",
            "required": ["name", "phone", "address"],
            "properties": {
                "name": {"type": "string"},
                "phone": {"type": "string"},
                "address": {"type": "string"},
            },
        },
    },
}

PRICING_ORDER = {
    "type": "object",
    "required": ["id", "time", "items", "count", "userName"],
    "properties": {
        "id": {"type": "string"},
        "time": {"type": "string"},
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["name"],
                "properties": {"name": {"type": "string"}},
            },
        },
        "count": {"type": "integer"},
        "userName": {"type": "string"},
    },
}

PAY_ACCOUNT = {
    "type": "object",
    "required": ["id", "name", "type", "account"],
    "properties": {
        "id": {"type": "string"},
        "name": {"type": "string"},
        "type": {"type": "string"},
        "account": {"type": "string"},
    },
}

BOOTSTRAP_SUCCESS = {
    "type": "object",
    "required": [
        "ok", "appName", "slogan", "announcements", "user", "categories", "brands",
        "priceTabs", "prices", "goods", "priceCards", "stats", "flow", "shipTo", "recycleOrders",
    ],
    "properties": {
        "ok": {"type": "boolean", "enum": [True]},
        "appName": {"type": "string"},
        "slogan": {"type": "object"},
        "announcements": {"type": "array", "items": {"type": "string"}},
        "user": USER,
        "categories": {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["id", "name"],
                "properties": {"id": {"type": "string"}, "name": {"type": "string"}, "icon": {"type": "string"}},
            },
        },
        "brands": {"type": "array", "items": {"type": "string"}},
        "priceTabs": {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["name", "brands"],
                "properties": {
                    "name": {"type": "string"},
                    "brands": {"type": "array", "items": {"type": "string"}},
                },
            },
        },
        "prices": {
            "type": "object",
            "additionalProperties": {"type": "array", "items": PRICE_GROUP},
        },
        "goods": {
            "type": "array",
            "items": {
                "type": "object",
                "required": ["id", "name"],
                "properties": {"id": {"type": "integer"}, "name": {"type": "string"}},
            },
        },
        "priceCards": {"type": "array", "items": {"type": "object"}},
        "stats": {"type": "object"},
        "flow": {"type": "array", "items": {"type": "string"}},
        "shipTo": USER,
        "recycleOrders": {"type": "array", "items": RECYCLE_ORDER},
    },
}

PRICING_CREATE_SUCCESS = {
    "type": "object",
    "required": ["ok", "orderId", "count", "order"],
    "properties": {
        "ok": {"type": "boolean", "enum": [True]},
        "orderId": {"type": "string"},
        "count": {"type": "integer"},
        "order": PRICING_ORDER,
    },
}

PRICING_LIST_SUCCESS = {
    "type": "object",
    "required": ["ok", "orders"],
    "properties": {
        "ok": {"type": "boolean", "enum": [True]},
        "orders": {"type": "array", "items": PRICING_ORDER},
    },
}

RECYCLE_CREATE_SUCCESS = {
    "type": "object",
    "required": ["ok", "order"],
    "properties": {
        "ok": {"type": "boolean", "enum": [True]},
        "order": RECYCLE_ORDER,
    },
}

RECYCLE_LIST_SUCCESS = {
    "type": "object",
    "required": ["ok", "orders"],
    "properties": {
        "ok": {"type": "boolean", "enum": [True]},
        "orders": {"type": "array", "items": RECYCLE_ORDER},
    },
}

ADMIN_PRICE_SUCCESS = {
    "type": "object",
    "required": ["ok", "brand", "groupIndex", "rowIndex", "price", "cfg"],
    "properties": {
        "ok": {"type": "boolean", "enum": [True]},
        "brand": {"type": "string"},
        "groupIndex": {"type": "integer"},
        "rowIndex": {"type": "integer"},
        "price": {"type": "integer"},
        "cfg": {"type": ["string", "null"]},
    },
}

LOGIN_SUCCESS = {
    "type": "object",
    "required": ["ok", "token", "user"],
    "properties": {
        "ok": {"type": "boolean", "enum": [True]},
        "token": {"type": "string"},
        "user": USER,
    },
}

ACCOUNT_CREATE_SUCCESS = {
    "type": "object",
    "required": ["ok", "account"],
    "properties": {
        "ok": {"type": "boolean", "enum": [True]},
        "account": PAY_ACCOUNT,
    },
}

ACCOUNTS_LIST_SUCCESS = {
    "type": "object",
    "required": ["ok", "accounts"],
    "properties": {
        "ok": {"type": "boolean", "enum": [True]},
        "accounts": {"type": "array", "items": PAY_ACCOUNT},
    },
}


def envelope(success_schema, name: str = "") -> dict:
    """成功结构 or 统一错误信封。"""
    return {"oneOf": [success_schema, ERROR], "__contract__": name or "envelope"}


def register_contracts() -> None:
    registry.register("GET", "/api/health", envelope(HEALTH_SUCCESS))
    registry.register("GET", "/api/bootstrap", envelope(BOOTSTRAP_SUCCESS))
    registry.register("POST", "/api/orders", envelope(PRICING_CREATE_SUCCESS))
    registry.register("GET", "/api/orders", envelope(PRICING_LIST_SUCCESS))
    registry.register("GET", "/api/recycle-orders", envelope(RECYCLE_LIST_SUCCESS))
    registry.register("POST", "/api/recycle-orders", envelope(RECYCLE_CREATE_SUCCESS))
    registry.register("PUT", "/api/recycle-orders/{id}/status", envelope(RECYCLE_CREATE_SUCCESS))
    registry.register("POST", "/api/admin/price", envelope(ADMIN_PRICE_SUCCESS))
    registry.register("POST", "/api/auth/wx-login", envelope(LOGIN_SUCCESS))
    registry.register("GET", "/api/pay-accounts", envelope(ACCOUNTS_LIST_SUCCESS))
    registry.register("POST", "/api/pay-accounts", envelope(ACCOUNT_CREATE_SUCCESS))
    registry.register("PUT", "/api/pay-accounts/{id}", envelope(ACCOUNT_CREATE_SUCCESS))
