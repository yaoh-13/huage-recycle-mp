# 华哥回收 · 手机回收微信小程序（全栈 + 接口自动化测试）

原生微信小程序 + Node.js/Express + MySQL 的二手回收平台演示项目：支持报价查询、定价求货、回收寄件报单、管理员改状态/改价，并配套一套基于 **pytest** 的接口自动化测试框架（数据隔离 / Mock 策略 / 契约校验）。

> 仓库内全部为**脱敏演示数据**（演示用户、占位手机号、占位 AppID、演示运单号），不含真实个人信息与密钥。

## 页面截图

以下截图由微信开发者工具自动化连接真实渲染的页面截取，后端为本仓库的脱敏后端 + 演示数据。

| 首页 | 回收价 | 定价求货 |
| --- | --- | --- |
| ![首页](docs/screenshots/01-home.png) | ![回收价](docs/screenshots/02-price.png) | ![定价求货](docs/screenshots/03-pricing.png) |

| 我的报单 | 管理员端（报单处理） | 回收寄件 |
| --- | --- | --- |
| ![我的报单](docs/screenshots/04-orders.png) | ![管理员端](docs/screenshots/05-admin.png) | ![回收寄件](docs/screenshots/07-ship.png) |

| 登录 | 我的 |
| --- | --- |
| ![登录](docs/screenshots/06-login.png) | ![我的](docs/screenshots/08-mine.png) |

## 系统架构

```mermaid
flowchart LR
    subgraph MP["微信小程序端 miniprogram/"]
        Pages["12 个页面<br/>WXML / WXSS / JS"]
        Fallback["utils/fallback.js<br/>后端未启动时兜底"]
    end
    subgraph SERVER["后端服务 backend/"]
        API["Express REST API<br/>/api/* 共 12 个接口"]
        Seed["data/seed.json<br/>首次启动种子数据"]
    end
    DB[("MySQL 8.0<br/>huage_recycle 5 张表")]
    TESTS["接口自动化测试 tests/<br/>pytest · 隔离 / Mock / 契约"]

    Pages -->|"wx.request JSON"| API
    Pages -.->|"后端不可用"| Fallback
    API -->|"mysql2 连接池"| DB
    Seed -.->|"自动建表后导入"| API
    TESTS -->|"HTTP + 契约校验"| API
```

- **小程序端**：原生小程序（无第三方框架），12 个页面，自带接口请求封装与兜底数据。
- **后端**：Node.js + Express + MySQL；启动时自动建库建表，首次启动导入种子数据；写操作走参数化 SQL。
- **测试**：Python + pytest + requests，独立于业务代码，可切 `live / mock / hybrid` 三种模式。

## 技术栈

| 层 | 技术 |
| --- | --- |
| 小程序端 | 微信原生小程序（WXML / WXSS / JS）、`wx.request`、自定义 TabBar、组件化页面 |
| 后端 | Node.js ≥ 18、Express 4、mysql2 连接池、REST + JSON、CORS |
| 数据库 | MySQL 8.0（`recycle_orders` / `pricing_orders` / `pay_accounts` / `price_overrides` / `app_meta`） |
| 测试 | Python 3.10+、pytest 9、requests 2.x；自研轻量隔离 / Mock / 契约框架（零额外依赖） |

## 功能一览

| 端 | 能力 |
| --- | --- |
| 小程序 · 首页 / 回收价 / 定价求货 | 品牌头图与搜索、默认回收地址复制、品类入口、7 报价 Tab + 品牌侧栏报价组、求货勾选提交 |
| 小程序 · 回收寄件 / 我的报单 / 流转 | 收货人与收款方式、物品增删与步进器、快递单号提交；报单五状态页签（待入库/待出货/待结算/已结算/退货）、详情弹层、结算金额展示 |
| 小程序 · 管理员端 | 报单搜索与状态调整（调整为「已结算」时录入结算金额）、按品类/品牌/报价组逐行改价，实时生效 |
| 小程序 · 登录 / 我的 / 协议 | 微信一键登录（未配置 `WX_APPID/WX_SECRET` 时为演示登录）、个人账户信息、用户协议/隐私协议/交易规范 |
| 后端接口 | 见下方接口表，共 12 个接口，包含参数校验与统一错误信封 `{ok:false,msg}` |

## 接口一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查（含数据库连通性） |
| GET | `/api/bootstrap` | 初始化数据：用户、品类、报价、报单、收款方式等 |
| POST / GET | `/api/orders` | 定价求货提交 / 列表 |
| GET / POST | `/api/recycle-orders` | 回收寄件报单列表 / 提交（初始状态「待入库」） |
| PUT | `/api/recycle-orders/{id}/status` | 管理员调整状态；`已结算` 必须带 `amount`（>0，最多两位小数，可再次修改） |
| POST | `/api/admin/price` | 管理员改价（`brand` / `groupIndex` / `rowIndex` / `price` 0~999999 整数） |
| POST | `/api/auth/wx-login` | 微信登录（配置 `WX_APPID/WX_SECRET` 走 `code2session`，否则演示登录） |
| GET / POST | `/api/pay-accounts` | 收款方式列表 / 新增 |
| PUT | `/api/pay-accounts/{id}` | 修改收款方式 |

## 目录结构

```text
huage-recycle-mp/
├── miniprogram/              微信小程序端（开发者工具导入此目录）
│   ├── pages/                12 个页面
│   ├── utils/                fallback 兜底数据 · legal 协议文本 · util 工具
│   ├── images/               TabBar 与界面图标
│   ├── app.js / app.json / app.wxss
│   └── project.config.json
├── backend/                  Node.js + Express + MySQL 后端
│   ├── server.js             全部路由（含建库建表、迁移、种子导入）
│   ├── data/seed.json        演示种子数据
│   ├── sql/schema.sql        表结构 SQL
│   ├── .env.example          环境变量模板（真实 .env 不入库）
│   └── README.md             后端部署 / 上线说明
├── tests/                    pytest 接口自动化测试框架
│   ├── conftest.py           装配层：契约注册、模式参数、fixtures
│   ├── framework/            框架核心：isolation / mock / contract
│   ├── common/               HttpClient（Mock 拦截 + 契约校验）· 断言引擎 · 日志
│   ├── models/               数据模型与契约 Schema 注册
│   ├── apis/                 接口封装（按业务域）
│   ├── data/                 测试数据工厂
│   ├── scenarios/            业务场景用例
│   └── contracts/            契约测试
├── docs/screenshots/         页面截图
├── pytest.ini
└── README.md
```

## 快速开始

### 1. 启动后端（MySQL）

```bash
# 1) 确认本机 MySQL 已启动，创建 backend/.env（可从 .env.example 复制）并填写账号密码
cd backend
cp .env.example .env
npm install
npm start
# 健康检查：curl http://127.0.0.1:3000/api/health  ->  {"ok":true,...,"db":"mysql"}
```

> 首次启动会自动执行 `CREATE DATABASE IF NOT EXISTS`、建表并导入种子数据。

### 2. 打开小程序

1. 微信开发者工具 → 导入项目，选择 `miniprogram` 目录（AppID 为游客模式 `touristappid`，可替换为自己的测试号）；
2. 详情 → 本地设置 → 勾选「不校验合法域名」（`project.config.json` 中 `urlCheck: false` 已默认关闭校验）；
3. 后端地址默认 `http://127.0.0.1:3000`，可在 `miniprogram/app.js` 的 `globalData.baseUrl` 修改；后端未启动时页面自动使用 `utils/fallback.js` 兜底数据。

### 3. 运行接口自动化测试

```bash
pip install -r tests/requirements.txt
# 建议为测试单独起一个后端 + 测试库，避免写入开发数据：
#   cd backend && MYSQL_DATABASE=huage_recycle_test PORT=3000 npm start
pytest                                  # 默认 hybrid：未命中 Mock 的请求走真实后端
pytest -m smoke                         # 冒烟：3 条核心链路
pytest -m mock --mode=mock              # 纯 Mock 离线：5 条，无需启动后端
pytest -m contract                      # 契约测试：端点注册 + 真实响应结构校验
pytest --mode=live                      # 强制全部走真实服务（自动跳过 mock 用例）
pytest --no-cleanup                     # 调试：不执行用例结束后的回滚
```

当前用例共 **48 条**：hybrid 模式下 48 通过；纯 mock 离线 5 通过；live 模式 42 通过 6 跳过（mock 用例）。

## 接口自动化测试框架（pytest）

参考开源项目 `nanyu04/auto_api_test_framework` 的编排思路落地到本项目的真实接口：**三保障 + 单一装配层**，并针对本项目后端没有删除接口的实际情况，把「数据清理」实现为**快照回滚**。

```mermaid
flowchart TB
    CONFTEST["tests/conftest.py 装配层<br/>--mode / --no-cleanup / 契约注册 / fixtures"]
    subgraph FW["tests/framework/ 三保障"]
        ISO["isolation/<br/>TestIdentity · DataLifecycle · TestContext"]
        MOCK["mock/<br/>MockProfile · MockServer · live/mock/hybrid"]
        CONTRACT["contract/<br/>ContractRegistry · validate_schema"]
    end
    CASES["scenarios/ 业务用例 · contracts/ 契约测试"] --> APIS["apis/ 接口封装"]
    APIS --> CLIENT["common/http_client.py<br/>Mock 拦截 → 真实 HTTP → 契约校验"]
    CONFTEST --> FW
    CLIENT --> MOCK
    CLIENT --> CONTRACT
    CASES --> ISO
```

### 1. 数据隔离 → `tests/framework/isolation/`

- 每条用例创建独有的 `TestIdentity`，`tag` 形如 `t3f9a1b2c`；`context.tag_text()` / `context.tag()` 给收货人、物品名、账户名加前缀，用例重复运行或并行时不互撞。
- `DataLifecycle` 记录本次用例改动前的快照，用例结束（或显式 `context.cleanup()`）按优先级回滚：报价覆盖 → 报单状态 → 收款账户。单项失败只告警，不影响其它任务。
- 新建的报单/求货单没有删除接口，用 `lifecycle.created(type, id)` 登记可追溯标记（`tag:type:id`）。

### 2. Mock 策略 → `tests/framework/mock/`

- `MockProfile` 声明式注册路由（支持 `{id}` 路径参数），`MockResponse` 定义状态码与响应体；
- `MockServer` 提供三种模式：`live`（忽略 Mock）、`mock`（全部 Mock，未注册即抛 `MockNotRegistered`）、`hybrid`（命中 Mock 优先，其余放行真实后端）；
- `mock_session` 是**函数级** fixture，用例结束自动 `reset()`，避免上个用例的 Mock 污染后续用例。

### 3. 契约校验 → `tests/framework/contract/`

- `models/__init__.py` 用声明式 Schema 描述 12 个端点的响应结构，全部是 `oneOf[成功结构, 错误信封]`，因此 4xx 也按契约校验；
- `HttpClient` 每次请求后自动匹配契约并校验，不符合只打印「契约告警」并记入 `client.violations`，**不阻断业务测试**；
- `contracts/test_contracts.py` 额外断言：端点是完整注册的、真实响应的违规数为 0。

### 目录职责速查

| 路径 | 职责 |
| --- | --- |
| `tests/framework/{isolation,mock,contract}` | 三保障核心，与业务无关，可整体复用到其它接口项目 |
| `tests/common/http_client.py` | 统一请求入口：`resolve` Mock → 真实请求 → 契约校验 |
| `tests/common/assertion.py` | `AssertionEngine`：链式 `status().ok().field()` 与 `extract("order.id")` |
| `tests/models/` | 数据模型 + 契约 Schema + `register_contracts()` |
| `tests/apis/` | 按业务域封装接口，用例里不出现裸 URL |
| `tests/data/factory.py` | 测试数据工厂（演示数据 + tag 注入） |
| `tests/scenarios/` `tests/contracts/` | 业务场景用例、契约用例 |

## 演示数据与脱敏

- 用户 / 收货人：`演示用户`、`13800138000`、`广东省深圳市南山区演示路1号演示大厦A座`；
- 小程序 AppID：`touristappid`（游客模式占位）；运单号为 `JD0000000000001` 等演示值；
- 种子数据、兜底数据、测试用例中的账号/姓名/电话/地址均为演示值；
- `backend/.env`、`node_modules`、小程序私有配置均被 `.gitignore` 忽略，不进入仓库。

## 本地部署到线上（简述）

完整步骤见 [`backend/README.md`](backend/README.md)：准备正式小程序 AppID → 云服务器 + 云数据库 MySQL → `pm2` 启动后端 → 域名 + HTTPS 反向代理 → 小程序后台配置合法域名 → 修改 `miniprogram/app.js` 的 `baseUrl` 后上传审核。

## 已知限制与后续计划

- 管理员接口（改状态、改价）目前**未做鉴权**，仅用于演示；上线前需补登录态校验与角色权限；
- 手机号快捷登录为占位逻辑；微信登录在未配置 `WX_APPID/WX_SECRET` 时返回演示 token；
- 未接入支付、质检定价、真实打款；
- 测试未接入 CI（可加 GitHub Actions 起 MySQL service 后执行 `pytest`）；
- 骨架偏单文件（`backend/server.js` 约 575 行），后续可拆 controller / service / repository 分层。

## 致谢

- 接口自动化测试的编排方式借鉴自 [`nanyu04/auto_api_test_framework`](https://github.com/nanyu04/auto_api_test_framework)（隔离 / Mock / 契约三保障、`conftest` 单一装配层、命令行模式切换）；本仓库的框架代码为本项目接口重新实现。
