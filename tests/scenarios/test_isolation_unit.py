"""隔离与生命周期子系统的纯单元测试（不依赖网络）。"""
from framework import DataLifecycle, TestIdentity


def test_identity_tag_format_and_apply_to():
    ident = TestIdentity.new("test_demo")
    assert ident.tag.startswith("t") and len(ident.tag) == 9

    source = {"name": "演示用户", "phone": "13800138000", "username": ""}
    tagged = ident.apply_to(source)
    assert tagged["name"] == f"{ident.tag}_演示用户"
    assert tagged["username"] == ""  # 空值不加前缀
    assert source["name"] == "演示用户"  # 不修改原对象

    assert ident.tag_text("演示手机") == f"{ident.tag}_演示手机"
    assert ident.marker("recycle_order", "R1") == f"{ident.tag}:recycle_order:R1"

    # 已带前缀不重复加
    again = ident.apply_to({"name": f"{ident.tag}_已打标"}, fields=["name"])
    assert again["name"] == f"{ident.tag}_已打标"


def test_lifecycle_cleanup_priority_and_failure_tolerance():
    ident = TestIdentity.new("t")
    lc = DataLifecycle(ident)
    calls = []

    lc.register("recycle_order", "低优先级任务", lambda: calls.append("recycle_order"))
    lc.register("price_override", "高优先级任务", lambda: calls.append("price_override"))

    def boom():
        raise RuntimeError("清理故意失败")

    lc.register("pay_account", "会失败的任务", boom)
    assert lc.task_count == 3

    lc.cleanup()
    # 高优先级先执行；中间任务失败不打断后面的任务
    assert calls == ["price_override", "recycle_order"]
    assert lc.task_count == 0

    # 再次 cleanup 是空操作
    lc.cleanup()
    assert calls == ["price_override", "recycle_order"]

    lc.created("pricing_order", "P123")
    assert lc.created_markers == [f"{ident.tag}:pricing_order:P123"]
