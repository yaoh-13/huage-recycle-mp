"""系统类接口：健康检查、初始化数据。"""


class SystemAPI:
    def __init__(self, client) -> None:
        self.client = client

    def health(self):
        return self.client.get("/api/health")

    def bootstrap(self):
        return self.client.get("/api/bootstrap")
