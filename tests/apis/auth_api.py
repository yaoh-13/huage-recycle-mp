"""登录接口。"""


class AuthAPI:
    def __init__(self, client) -> None:
        self.client = client

    def wx_login(self, way: str = "wx", code: str = "demo"):
        return self.client.post("/api/auth/wx-login", json_body={"way": way, "code": code})
