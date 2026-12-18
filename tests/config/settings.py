"""测试配置：目标服务地址、超时与演示数据常量，均可通过环境变量覆盖。"""
import os


class Settings:
    BASE_URL: str = os.getenv("TEST_BASE_URL", "http://127.0.0.1:3000").rstrip("/")
    ENV: str = os.getenv("TEST_ENV", "local")
    TIMEOUT: float = float(os.getenv("TEST_TIMEOUT", "10"))

    # 脱敏后的演示数据（seed 与 fallback 中统一使用）
    DEMO_NAME: str = "演示用户"
    DEMO_PHONE: str = "13800138000"
    DEMO_ADDRESS: str = "广东省深圳市南山区演示路1号演示大厦A座"


settings = Settings()
