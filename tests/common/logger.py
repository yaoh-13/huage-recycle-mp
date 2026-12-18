"""统一日志：输出到 stdout，方便 pytest 捕获与 CI 查看。"""
import logging
import sys


def _build_logger() -> logging.Logger:
    lg = logging.getLogger("api-test")
    if not lg.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(logging.Formatter("%(asctime)s [%(levelname)s] %(message)s", "%H:%M:%S"))
        lg.addHandler(handler)
        lg.setLevel(logging.INFO)
        lg.propagate = False
    return lg


logger = _build_logger()
