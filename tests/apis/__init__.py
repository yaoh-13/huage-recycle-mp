"""接口封装层：按业务域拆分，测试用例只写业务步骤，不直接拼 URL。"""
from .admin_api import AdminAPI
from .account_api import AccountAPI
from .auth_api import AuthAPI
from .pricing_api import PricingAPI
from .recycle_api import RecycleAPI
from .system_api import SystemAPI


class APIs:
    """聚合入口：api.recycle.create(...)、api.admin.update_price(...)"""

    def __init__(self, client) -> None:
        self.client = client
        self.system = SystemAPI(client)
        self.auth = AuthAPI(client)
        self.pricing = PricingAPI(client)
        self.recycle = RecycleAPI(client)
        self.account = AccountAPI(client)
        self.admin = AdminAPI(client)


__all__ = ["APIs", "SystemAPI", "AuthAPI", "PricingAPI", "RecycleAPI", "AccountAPI", "AdminAPI"]
