"""回收寄件报单接口。"""


class RecycleAPI:
    def __init__(self, client) -> None:
        self.client = client

    def list(self):
        return self.client.get("/api/recycle-orders")

    def create(self, payload: dict):
        return self.client.post("/api/recycle-orders", json_body=payload)

    def update_status(self, order_id: str, status: str, amount=None, with_amount: bool = False):
        """amount 省略时不传该字段；传 with_amount=True 则显式携带 amount（包含 None/''）。"""
        body = {"status": status}
        if with_amount or amount is not None:
            body["amount"] = amount
        return self.client.put(f"/api/recycle-orders/{order_id}/status", json_body=body)
