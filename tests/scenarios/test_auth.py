import pytest

from common import AssertionEngine
from config.settings import settings


@pytest.mark.smoke
@pytest.mark.P0
def test_wx_login_demo(api):
    resp = api.auth.wx_login(way="wx", code="demo")
    a = AssertionEngine(resp).status(200).ok(True)
    token = a.extract("token")
    assert token.startswith("T-") and len(token) > 6
    a.field("user.name", settings.DEMO_NAME)
    a.field("user.phone", settings.DEMO_PHONE)
    a.field("user.address", settings.DEMO_ADDRESS)


@pytest.mark.P1
def test_wx_login_empty_body_falls_back_to_demo(api):
    resp = api.auth.wx_login(way="", code="")
    a = AssertionEngine(resp).status(200).ok(True)
    assert a.extract("token").startswith("T-")
    a.field("user.phone", settings.DEMO_PHONE)
