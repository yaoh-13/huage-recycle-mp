"""定价求货接口。"""


class PricingAPI:
    def __init__(self, client) -> None:
        self.client = client

    def create(self, payload: dict):
        return self.client.post("/api/orders", json_body=payload)

    def list(self):
        return self.client.get("/api/orders")
