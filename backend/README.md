# 华哥回收 · 后端服务（Node.js + Express + MySQL）

小程序端接口服务，数据存储在 MySQL 8.0，默认监听 `0.0.0.0:3000`。启动时自动建库、建表；首次启动（库为空）自动从 `data/seed.json` 导入种子数据（5 条报单、1 个收款账户、默认报价）。

## 一、本地启动

1. 确认本机 MySQL 已启动（默认 `127.0.0.1:3306`）；
2. 检查/修改同目录 `.env`（可从 `.env.example` 复制）：

   ```ini
   MYSQL_HOST=127.0.0.1
   MYSQL_PORT=3306
   MYSQL_USER=root
   MYSQL_PASSWORD=root
   MYSQL_DATABASE=huage_recycle
   PORT=3000
   HOST=0.0.0.0
   ```

3. 安装依赖并启动：

   ```bash
   cd backend
   npm install
   npm start
   ```

- 健康检查：<http://127.0.0.1:3000/api/health>（返回 `"db":"mysql"` 表示数据库连接正常）
- 无需手动建库：服务启动时执行 `CREATE DATABASE IF NOT EXISTS huage_recycle` 并创建 5 张表
- 小程序 `miniprogram/app.js` 中 `globalData.baseUrl` 默认已是 `http://127.0.0.1:3000`
- 开发者工具需关闭域名校验（`project.config.json` 中 `urlCheck: false` 已配置）

### 可选环境变量

| 变量 | 说明 |
| --- | --- |
| `MYSQL_HOST` / `MYSQL_PORT` | MySQL 地址与端口，默认 `127.0.0.1:3306` |
| `MYSQL_USER` / `MYSQL_PASSWORD` | MySQL 账号密码 |
| `MYSQL_DATABASE` | 数据库名，默认 `huage_recycle`（启动时自动创建） |
| `PORT` / `HOST` | 服务监听端口/地址，默认 `3000` / `0.0.0.0` |
| `WX_APPID` | 小程序 AppID（配置后走真实微信登录） |
| `WX_SECRET` | 小程序 AppSecret，只放在服务端，切勿写入小程序代码 |

## 二、MySQL 表结构

建表 SQL 见 `sql/schema.sql`（服务启动时会自动执行等价语句）。

| 表 | 说明 |
| --- | --- |
| `app_meta` | 元信息，记录种子数据是否已导入 |
| `recycle_orders` | 回收寄件报单（状态：待入库 / 待出货 / 待结算 / 已结算 / 退货；`amount` 为结算金额，`已结算` 时必填） |
| `pricing_orders` | 定价求货提交记录 |
| `pay_accounts` | 收款方式（`PA1` 起递增） |
| `price_overrides` | 管理员改价覆盖（品牌 + 报价组下标 + 行下标 → 新价格），种子报价结构仍来自 `data/seed.json` |

- 重启服务后数据保留；重新测试种子状态可执行 `DROP DATABASE huage_recycle;` 后重启（会自动重建并重新导入种子）。
- 管理员改价持久化在 `price_overrides`，`/api/bootstrap` 返回的 `prices` 会合并覆盖后的最新报价。

## 三、接口列表

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查（含数据库连通性） |
| GET | `/api/bootstrap` | 首页/回收价/定价求货初始化数据 |
| POST / GET | `/api/orders` | 定价求货提交 / 查询 |
| GET / POST | `/api/recycle-orders` | 我的报单列表 / 提交回收寄件报单（状态「待入库」） |
| PUT | `/api/recycle-orders/:id/status` | 管理员调整状态：待入库 / 待出货 / 待结算 / 已结算 / 退货；调整为 `已结算` 时必须带 `amount`（结算金额，大于 0，最多两位小数；已是已结算状态可不带表示保持原金额） |
| POST | `/api/admin/price` | 管理员改价 `{ brand, groupIndex, rowIndex, price }`，price 为 0~999999 整数 |
| POST | `/api/auth/wx-login` | 微信登录 / 演示登录 |
| GET / POST | `/api/pay-accounts` | 收款方式列表 / 新增 |
| PUT | `/api/pay-accounts/:id` | 修改收款方式 |

## 四、部署到云服务（上线路径）

1. **准备正式小程序 AppID**：游客模式 `touristappid` 仅能本地预览，不能上传、不能配置域名、不能用真实登录。到 <https://mp.weixin.qq.com> 注册小程序，把 `project.config.json` 的 `appid` 换成自己的。
2. **准备云服务器 + 云数据库 MySQL**：轻量应用服务器（1 核 2G 起步）+ 云厂商 MySQL（或同机安装 MySQL）。上线不建议用 root，请新建只授权 `huage_recycle` 库的账号并在云数据库白名单中放行服务器公网 IP。
3. **上传代码并启动**：上传 `backend` 目录（`node_modules` 可不上传），配置服务器上的 `.env`：

   ```bash
   npm install --omit=dev
   npm i -g pm2
   pm2 start server.js --name huage-backend
   pm2 save && pm2 startup
   ```

4. **域名 + HTTPS**：域名需完成 ICP 备案，用 Nginx 反向代理到 `127.0.0.1:3000` 并申请 SSL 证书（微信要求 HTTPS、不能带端口、不能用 IP）。

   ```nginx
   server {
     listen 443 ssl;
     server_name api.example.com;
     ssl_certificate     /etc/nginx/cert/api.example.com.pem;
     ssl_certificate_key /etc/nginx/cert/api.example.com.key;
     location / {
       proxy_pass http://127.0.0.1:3000;
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
     }
   }
   ```

5. **配置小程序合法域名**：微信公众平台 → 开发管理 → 开发设置 → 服务器域名 → `request` 合法域名添加 `https://api.example.com`。
6. **修改小程序后端地址**：`app.js` 的 `baseUrl` 改为 `https://api.example.com`，再上传代码、提交审核发布。
7. **配置真实微信登录**：在服务器 `.env` 中填写 `WX_APPID`、`WX_SECRET`。也可使用**微信云托管**部署 Express 容器（自带 HTTPS 域名，把公网域名加入 request 合法域名即可）。

## 五、上线前还缺的能力

- **管理员鉴权**：`/api/admin/price`、调整报单状态、后台页面目前没有鉴权，任何人可调用。
- **手机号快捷登录**：目前是演示逻辑，真实「手机号快速验证」需企业主体并调用微信接口。
- **订单金额/状态流转**：已支持五状态流转与管理员在「已结算」时录入结算金额；质检定价、打款等业务逻辑仍未实现。
- **数据库账号与备份**：生产环境使用独立低权限账号、开启定时备份；`.env` 不入库、不提交代码仓库。
- **合规**：小程序需在后台配置《用户隐私保护指引》，声明收集的姓名/电话/地址用途；涉及支付需申请微信支付商户号。
