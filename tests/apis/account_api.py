"""收款方式接口。"""


class AccountAPI:
    def __init__(self, client) -> None:
        self.client = client

    def list(self):
        return self.client.get("/api/pay-accounts")

    def create(self, payload: dict):
        return self.client.post("/api/pay-accounts", json_body=payload)

    def update(self, account_id: str, payload: dict):
        return self.client.put(f"/api/pay-accounts/{account_id}", json_body=payload)
