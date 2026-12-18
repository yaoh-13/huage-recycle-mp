# 华哥回收平台 · 微信小程序（V0.1）

手机回收主题网站的微信小程序版本，原生小程序实现（WXML / WXSS / JS / JSON），数据接口复用同一个 Node.js + Express 后端。

## 一、页面与功能

| 页面 | 路径 | 说明 |
| --- | --- | --- |
| 首页 | `pages/home/home` | 品牌头图、搜索、默认回收地址一键复制、回收品类（一键报单入口）、双价格卡、四步流程、公告轮播、在线客服 |
| 回收价 | `pages/price/price` | 7 个品类 Tab + 品牌侧栏 + 报价组（划线占位 0、空态提示） |
| 定价求货 | `pages/pricing/pricing` | 品牌计数 Tab、热销标、勾选、底部悬浮条提交定价 |
| 我的 | `pages/mine/mine` | 未登录：头像 + 未登录（点击头像去登录），统计 0/0/0；已登录：显示手机号与寄件数/物品数/总金额，4 个流转入口（待出货/待结算/已结算/退货）、8 宫格菜单（我的报单、收款账号、联系客服、首页通知、交易必看、关于我们、交易规范（打开协议阅读页 `type=rules`）、建议反馈）、点击头像进入「个人账户信息」 |
| 登录 | `pages/login/login` | 「华哥回收」标题、微信一键登录（`wx.login` → `/api/auth/wx-login`）、手机号快捷登录、必须勾选同意《用户协议》《隐私协议》、底部「进入管理员端 ›」 |
| 协议 | `pages/agreement/agreement` | 协议阅读页，按 `type` 渲染：`user` 用户协议（商品寄售服务规则）/ `privacy` 隐私协议 / `rules` 交易规范，文本见 `utils/legal.js` |
| 个人账户信息 | `pages/profile/profile` | 登录后点击「我的」头像进入：用户协议 / 隐私协议 / 交易规范入口、更换手机号（占位，暂未开放）、切换账号、退出登录；实名认证暂不提供 |
| 回收寄件 | `pages/ship/ship` | 收货人、收款方式、回收物品（步进器/增删行）、快递公司、快递单号、协议弹层、提交（报单后状态自动记为「待入库」） |
| 我的报单 | `pages/orders/orders` | 关键字搜索、五状态页签（待入库/待出货/待结算/已结算/退货）、复制单号、报单详情弹层；已结算报单展示结算金额 |
| 我的报单流转 | `pages/flow/flow` | 待出货 / 待结算 / 已结算 / 退货四类列表，按 `type=ship\|settle\|settled\|ret` 直接按同状态过滤，已结算展示结算金额 |
| 收款方式 | `pages/accounts/accounts` | 收款方式列表（演示用户 / 支付宝 / 13800138000）、编辑、新增收款方式（姓名 + 类型：支付宝/微信/银行卡 + 账号） |
| 管理员端 | `pages/admin/admin` | 报单处理（搜索框：报单号/快递单号/姓名/手机号/物品/状态；调整状态：待入库 / 待出货 / 待结算 / 已结算 / 退货，点「已结算」弹出金额输入面板）、报价管理（按品类→品牌→报价组逐行改价，实时生效） |

底部 Tab：首页 / 回收价 / 定价求货 / 我的。

## 二、后端接口（`../backend/server.js`）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/bootstrap` | 首页/回收价/定价求货初始化数据、`user`、`shipTo` |
| POST | `/api/orders`、GET `/api/orders` | 定价求货提交 / 查询 |
| GET | `/api/recycle-orders` | 我的报单列表 |
| POST | `/api/recycle-orders` | 提交回收寄件报单（校验后保存，状态「待入库」，生成 `R`+13 位时间戳单号） |
| PUT | `/api/recycle-orders/:id/status` | 管理员调整报单状态（待入库 / 待出货 / 待结算 / 已结算 / 退货）；`status=已结算` 时需同时传 `amount`（结算金额，大于 0，最多两位小数） |
| POST | `/api/admin/price` | 管理员修改报价行价格（`brand`、`groupIndex`、`rowIndex`、`price` 0~999999 整数） |
| POST | `/api/auth/wx-login` | 微信一键登录（演示环境返回 token 与用户信息） |
| GET / POST | `/api/pay-accounts` | 收款方式列表 / 新增 |
| PUT | `/api/pay-accounts/:id` | 修改收款方式 |

数据持久化在 MySQL（`backend/`），首次启动自动建库建表并导入种子数据（5 条报单、1 个收款账户、默认报价）。

## 三、本地部署步骤

1. 启动后端（保持运行）：

   ```bash
   cd ../backend
   npm install
   npm start
   ```

2. 打开**微信开发者工具**，导入本目录 `miniprogram`（项目配置文件已含 `project.config.json`）；
3. 详情 → 本地设置：确认已勾选「不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」（项目配置中 `urlCheck: false` 已默认关闭校验）；
4. 后端地址默认为 `http://127.0.0.1:3000`（`app.js` 中 `globalData.baseUrl` 可修改）；
5. 无需后端即可演示：后端未启动时自动加载内置 `utils/fallback.js` 兜底数据并提示。

AppID 采用游客模式 `touristappid`，可在开发者工具中替换为自己的测试号 / AppID。
