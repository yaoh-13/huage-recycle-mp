"""管理员改价接口。"""


class AdminAPI:
    def __init__(self, client) -> None:
        self.client = client

    def update_price(self, brand, group_index, row_index, price):
        body = {
            "brand": brand,
            "groupIndex": group_index,
            "rowIndex": row_index,
            "price": price,
        }
        return self.client.post("/api/admin/price", json_body=body)
