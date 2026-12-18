/**
 * 华哥回收平台 · 后端服务（Node.js + Express + MySQL）
 *
 * 数据库配置读取同目录 .env（MYSQL_HOST / MYSQL_PORT / MYSQL_USER / MYSQL_PASSWORD / MYSQL_DATABASE），
 * 也支持直接通过环境变量传入。启动时自动建库、建表；首次启动且表为空时导入 data/seed.json 种子数据。
 *
 * 其他环境变量：
 *   PORT        监听端口，默认 3000
 *   HOST        监听地址，默认 0.0.0.0
 *   WX_APPID    小程序 AppID（真实微信登录可选）
 *   WX_SECRET   小程序 AppSecret（只放服务端，切勿写入小程序代码）
 */
const fs = require('fs');
const path = require('path');
const express = require('express');
const mysql = require('mysql2/promise');

/* ---------------- 读取 .env ---------------- */
function loadEnv(file) {
  try {
    const text = fs.readFileSync(file, 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const s = line.trim();
      if (!s || s.startsWith('#')) continue;
      const i = s.indexOf('=');
      if (i <= 0) continue;
      const key = s.slice(0, i).trim();
      let val = s.slice(i + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = val;
    }
  } catch (e) { /* 没有 .env 时忽略，使用环境变量或默认值 */ }
}
loadEnv(path.join(__dirname, '.env'));

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const DB_NAME = String(process.env.MYSQL_DATABASE || 'huage_recycle').trim();
if (!/^[A-Za-z0-9_$]+$/.test(DB_NAME)) {
  console.error('MYSQL_DATABASE 名称不合法：' + DB_NAME);
  process.exit(1);
}
const dbConfig = {
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT) || 3306,
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: DB_NAME
};

const SEED_FILE = path.join(__dirname, 'data', 'seed.json');
const seed = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'));

/* 报单状态流转：待入库 -> 待出货 -> 待结算 -> 已结算；退货为独立分支 */
const ORDER_STATUS = ['待入库', '待出货', '待结算', '已结算', '退货'];
const PAY_TYPES = ['支付宝', '微信', '银行卡'];

const pad2 = (n) => String(n).padStart(2, '0');
function nowText(d) {
  const x = d || new Date();
  return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())} ` +
    `${pad2(x.getHours())}:${pad2(x.getMinutes())}:${pad2(x.getSeconds())}`;
}

function bad(res, status, msg) {
  return res.status(status).json({ ok: false, msg });
}

function parseJson(v, fallback) {
  if (v == null) return fallback;
  if (typeof v === 'object') return v;
  try { return JSON.parse(v); } catch (e) { return fallback; }
}

/* ---------------- 数据库初始化 ---------------- */
let pool = null;
/** 当前报价（seed 报价 + price_overrides 覆盖） */
let currentPrices = JSON.parse(JSON.stringify(seed.prices || {}));

const CREATE_TABLES = [
  `CREATE TABLE IF NOT EXISTS app_meta (
    k VARCHAR(64) NOT NULL,
    v VARCHAR(255) NOT NULL,
    PRIMARY KEY (k)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS recycle_orders (
    seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    id VARCHAR(32) NOT NULL,
    express VARCHAR(64) NOT NULL,
    tracking_no VARCHAR(255) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT '待入库',
    items JSON NOT NULL,
    item_count INT NOT NULL DEFAULT 0,
    amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    time VARCHAR(32) NOT NULL,
    user_name VARCHAR(64) NOT NULL DEFAULT '',
    pay_method VARCHAR(16) NOT NULL DEFAULT '',
    phone VARCHAR(32) NOT NULL DEFAULT '',
    receive JSON NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (seq),
    UNIQUE KEY uk_recycle_orders_id (id),
    KEY idx_recycle_orders_status (status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS pricing_orders (
    seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    id VARCHAR(32) NOT NULL,
    time VARCHAR(32) NOT NULL,
    items JSON NOT NULL,
    count INT NOT NULL DEFAULT 0,
    user_name VARCHAR(64) NOT NULL DEFAULT '',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (seq),
    UNIQUE KEY uk_pricing_orders_id (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS pay_accounts (
    seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    id VARCHAR(16) NOT NULL,
    name VARCHAR(64) NOT NULL,
    type VARCHAR(16) NOT NULL,
    account VARCHAR(128) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (seq),
    UNIQUE KEY uk_pay_accounts_id (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS price_overrides (
    brand VARCHAR(64) NOT NULL,
    group_index INT NOT NULL,
    row_index INT NOT NULL,
    price INT NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (brand, group_index, row_index)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
];

async function seedIfNeeded() {
  const [rows] = await pool.query("SELECT v FROM app_meta WHERE k = 'seeded' LIMIT 1");
  if (rows.length) return;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const orders = seed.recycleOrders || [];
    for (const o of orders) {
      const receive = o.receive || { name: o.userName || '', phone: o.phone || '', address: '' };
      await conn.query(
        `INSERT IGNORE INTO recycle_orders
          (id, express, tracking_no, status, items, item_count, amount, time, user_name, pay_method, phone, receive)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          String(o.id), String(o.express || ''), String(o.trackingNo || ''), String(o.status || '待入库'),
          JSON.stringify(o.items || []), Number(o.itemCount) || 0, Number(o.amount) || 0,
          String(o.time || ''), String(o.userName || ''), String(o.payMethod || ''),
          String(o.phone || ''), JSON.stringify(receive)
        ]
      );
    }

    // 初始收款方式（与旧内存版一致：PA1 为种子用户）
    const u = seed.user || {};
    const firstId = 'PA1';
    const [exists] = await conn.query('SELECT seq FROM pay_accounts WHERE id = ? LIMIT 1', [firstId]);
    if (!exists.length) {
      const [ins] = await conn.query(
        'INSERT INTO pay_accounts (id, name, type, account) VALUES (?,?,?,?)',
        ['t' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), u.name || '演示用户', '支付宝', u.phone || '13800138000']
      );
      await conn.query('UPDATE pay_accounts SET id = ? WHERE seq = ?', [firstId, ins.insertId]);
    }

    await conn.query("INSERT INTO app_meta (k, v) VALUES ('seeded', '1') ON DUPLICATE KEY UPDATE v = '1'");
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

async function loadPrices() {
  const prices = JSON.parse(JSON.stringify(seed.prices || {}));
  const [rows] = await pool.query('SELECT brand, group_index, row_index, price FROM price_overrides');
  for (const r of rows) {
    const groups = prices[r.brand];
    const g = Array.isArray(groups) ? groups[r.group_index] : null;
    const row = g && Array.isArray(g.rows) ? g.rows[r.row_index] : null;
    if (Array.isArray(row) && row.length >= 2) row[1] = Number(r.price);
  }
  currentPrices = prices;
}

/** 旧版本状态迁移：进行中 -> 待出货；已完成（无结算金额）-> 待结算，保证「已结算」订单都带金额 */
async function migrateLegacyStatuses() {
  await pool.query("UPDATE recycle_orders SET status = '待出货' WHERE status = '进行中'");
  await pool.query("UPDATE recycle_orders SET status = '待结算' WHERE status = '已完成'");
}

async function initDb() {
  // 先不指定库连接，自动创建数据库
  const admin = await mysql.createConnection({
    host: dbConfig.host, port: dbConfig.port, user: dbConfig.user, password: dbConfig.password
  });
  try {
    await admin.query(
      `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await admin.end();
  }

  pool = mysql.createPool(Object.assign({}, dbConfig, {
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: 'utf8mb4',
    dateStrings: true
  }));

  for (const sql of CREATE_TABLES) await pool.query(sql);
  await migrateLegacyStatuses();
  await seedIfNeeded();
  await loadPrices();
}

/* ---------------- 行 -> 接口对象 ---------------- */
function rowToOrder(r) {
  return {
    id: r.id,
    express: r.express,
    trackingNo: r.tracking_no,
    status: r.status,
    items: parseJson(r.items, []),
    itemCount: Number(r.item_count) || 0,
    amount: Number(r.amount) || 0,
    time: r.time,
    userName: r.user_name || '',
    payMethod: r.pay_method || '',
    phone: r.phone || '',
    receive: parseJson(r.receive, {})
  };
}

function rowToPricingOrder(r) {
  return {
    id: r.id,
    time: r.time,
    items: parseJson(r.items, []),
    count: Number(r.count) || 0,
    userName: r.user_name || ''
  };
}

function rowToAccount(r) {
  return { id: r.id, name: r.name, type: r.type, account: r.account };
}

/* ---------------- Express ---------------- */
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  return next();
});

/** 异步路由包装 */
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

app.get('/api/health', ah(async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true, service: 'huage-recycle-backend', db: 'mysql', time: nowText() });
}));

/* ---------------- 初始化数据 ---------------- */
app.get('/api/bootstrap', ah(async (req, res) => {
  await loadPrices();
  const [orders] = await pool.query(
    'SELECT id, express, tracking_no, status, items, item_count, amount, time, user_name, pay_method, phone, receive FROM recycle_orders ORDER BY seq DESC'
  );
  res.json({
    ok: true,
    appName: seed.appName,
    slogan: seed.slogan,
    announcements: seed.announcements,
    user: seed.user,
    categories: seed.categories,
    brands: seed.brands,
    priceTabs: seed.priceTabs,
    prices: currentPrices,
    goods: seed.goods,
    priceCards: seed.priceCards,
    stats: seed.stats,
    flow: seed.flow,
    shipTo: seed.shipTo,
    recycleOrders: orders.map(rowToOrder)
  });
}));

/* ---------------- 定价求货 ---------------- */
app.post('/api/orders', ah(async (req, res) => {
  const body = req.body || {};
  const rawItems = Array.isArray(body.items) ? body.items : [];
  const items = rawItems.map((it) => ({
    id: it && it.id != null ? it.id : '',
    name: it && String(it.name == null ? '' : it.name).trim() ? String(it.name).trim() : '',
    price: it && it.price != null ? it.price : ''
  }));
  if (!items.length) return bad(res, 400, '请先选择求货机型');
  if (items.some((it) => !it.name)) return bad(res, 400, '求货机型信息不完整');

  const orderId = 'P' + Date.now();
  const time = nowText();
  const userName = (seed.user && seed.user.name) || '';
  await pool.query(
    'INSERT INTO pricing_orders (id, time, items, count, user_name) VALUES (?,?,?,?,?)',
    [orderId, time, JSON.stringify(items), items.length, userName]
  );
  return res.json({
    ok: true, orderId, count: items.length,
    order: { id: orderId, time, items, count: items.length, userName }
  });
}));

app.get('/api/orders', ah(async (req, res) => {
  const [rows] = await pool.query('SELECT id, time, items, count, user_name FROM pricing_orders ORDER BY seq DESC');
  res.json({ ok: true, orders: rows.map(rowToPricingOrder) });
}));

/* ---------------- 回收寄件报单 ---------------- */
app.get('/api/recycle-orders', ah(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT id, express, tracking_no, status, items, item_count, amount, time, user_name, pay_method, phone, receive FROM recycle_orders ORDER BY seq DESC'
  );
  res.json({ ok: true, orders: rows.map(rowToOrder) });
}));

app.post('/api/recycle-orders', ah(async (req, res) => {
  const body = req.body || {};
  const payMethod = String(body.payMethod == null ? '' : body.payMethod).trim();
  const expressName = String(body.express == null ? '' : body.express).trim();
  const trackingNo = String(body.trackingNo == null ? '' : body.trackingNo).trim();
  const receive = body.receive && typeof body.receive === 'object' ? body.receive : {};
  const receiveName = String(receive.name == null ? '' : receive.name).trim();
  const receivePhone = String(receive.phone == null ? '' : receive.phone).trim();
  const receiveAddress = String(receive.address == null ? '' : receive.address).trim();

  if (!PAY_TYPES.includes(payMethod)) return bad(res, 400, '请选择正确的收款方式');
  if (!expressName) return bad(res, 400, '请选择快递公司');
  if (!trackingNo) return bad(res, 400, '请输入快递单号');
  if (!receiveName) return bad(res, 400, '请填写收货人姓名');
  if (!receivePhone) return bad(res, 400, '请填写收货人电话');
  if (!receiveAddress) return bad(res, 400, '请填写收货地址');

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (!rawItems.length) return bad(res, 400, '请填写回收物品');
  const items = [];
  for (const it of rawItems) {
    const name = String((it && it.name) == null ? '' : it.name).trim();
    const count = Number(it && it.count);
    if (!name) return bad(res, 400, '请输入回收物品名称');
    if (!Number.isInteger(count) || count < 1 || count > 9999) return bad(res, 400, '回收物品数量需为 1~9999 的整数');
    items.push({ name, count });
  }

  const itemCount = items.reduce((sum, it) => sum + it.count, 0);
  const order = {
    id: 'R' + Date.now(),
    express: expressName,
    trackingNo,
    status: '待入库',
    items,
    itemCount,
    amount: 0,
    time: nowText(),
    userName: receiveName,
    payMethod,
    phone: receivePhone,
    receive: { name: receiveName, phone: receivePhone, address: receiveAddress }
  };
  await pool.query(
    `INSERT INTO recycle_orders
      (id, express, tracking_no, status, items, item_count, amount, time, user_name, pay_method, phone, receive)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      order.id, order.express, order.trackingNo, order.status, JSON.stringify(order.items),
      order.itemCount, order.amount, order.time, order.userName, order.payMethod,
      order.phone, JSON.stringify(order.receive)
    ]
  );
  return res.json({ ok: true, order });
}));

/* 管理员调整报单状态；status=已结算时必须录入结算金额（amount，最多两位小数），已结算状态可再次提交金额修改 */
app.put('/api/recycle-orders/:id/status', ah(async (req, res) => {
  const body = req.body || {};
  const status = String(body.status == null ? '' : body.status).trim();
  if (!ORDER_STATUS.includes(status)) return bad(res, 400, '状态不合法，仅支持：' + ORDER_STATUS.join(' / '));
  const id = String(req.params.id);
  const [existRows] = await pool.query('SELECT status, amount FROM recycle_orders WHERE id = ? LIMIT 1', [id]);
  if (!existRows.length) return bad(res, 404, '报单不存在');
  const prev = existRows[0];

  let amount = null;
  const amountRaw = body.amount == null ? '' : String(body.amount).trim();
  if (amountRaw !== '') {
    if (!/^\d+(\.\d{1,2})?$/.test(amountRaw)) return bad(res, 400, '结算金额格式不正确：请输入大于 0 的数字，最多两位小数');
    amount = Number(amountRaw);
    if (!(amount > 0)) return bad(res, 400, '结算金额必须大于 0');
    if (amount > 9999999.99) return bad(res, 400, '结算金额不能超过 9999999.99');
  }
  if (status === '已结算') {
    if (amount === null) {
      if (prev.status === '已结算') amount = Number(prev.amount) || 0;
      else return bad(res, 400, '调整为「已结算」时必须填写结算金额');
    }
  }

  await pool.query(
    'UPDATE recycle_orders SET status = ?, amount = COALESCE(?, amount) WHERE id = ?',
    [status, amount, id]
  );
  const [rows] = await pool.query(
    'SELECT id, express, tracking_no, status, items, item_count, amount, time, user_name, pay_method, phone, receive FROM recycle_orders WHERE id = ? LIMIT 1',
    [id]
  );
  return res.json({ ok: true, order: rows.length ? rowToOrder(rows[0]) : null });
}));

/* ---------------- 管理员改价 ---------------- */
app.post('/api/admin/price', ah(async (req, res) => {
  const body = req.body || {};
  const brand = String(body.brand == null ? '' : body.brand);
  const groupIndex = Number(body.groupIndex);
  const rowIndex = Number(body.rowIndex);
  const price = Number(body.price);

  const groups = currentPrices && currentPrices[brand];
  if (!Array.isArray(groups)) return bad(res, 400, '品牌不存在：' + brand);
  if (!Number.isInteger(groupIndex) || groupIndex < 0 || groupIndex >= groups.length) return bad(res, 400, '报价组不存在');
  const group = groups[groupIndex];
  const rows = (group && Array.isArray(group.rows)) ? group.rows : [];
  if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex >= rows.length) return bad(res, 400, '报价行不存在');
  if (!Number.isInteger(price) || price < 0 || price > 999999) return bad(res, 400, '价格需为 0~999999 的整数');
  if (!Array.isArray(rows[rowIndex]) || rows[rowIndex].length < 2) return bad(res, 400, '报价行数据异常');

  await pool.query(
    `INSERT INTO price_overrides (brand, group_index, row_index, price) VALUES (?,?,?,?)
     ON DUPLICATE KEY UPDATE price = VALUES(price)`,
    [brand, groupIndex, rowIndex, price]
  );
  rows[rowIndex][1] = price;
  return res.json({ ok: true, brand, groupIndex, rowIndex, price, cfg: rows[rowIndex][0] });
}));

/* ---------------- 登录 ---------------- */
app.post('/api/auth/wx-login', ah(async (req, res) => {
  const body = req.body || {};
  const way = String(body.way || '').trim();
  const code = String(body.code || '').trim();
  const baseUser = Object.assign({}, seed.user || {});

  // 配置了 WX_APPID / WX_SECRET 且是真实 wx.login code 时，调用微信 code2session
  if (process.env.WX_APPID && process.env.WX_SECRET && way === 'wx' && code && code !== 'demo') {
    try {
      const url = 'https://api.weixin.qq.com/sns/jscode2session?appid=' + encodeURIComponent(process.env.WX_APPID) +
        '&secret=' + encodeURIComponent(process.env.WX_SECRET) +
        '&js_code=' + encodeURIComponent(code) + '&grant_type=authorization_code';
      const r = await fetch(url);
      const j = await r.json();
      if (!j || !j.openid) {
        return bad(res, 401, '微信登录失败：' + ((j && (j.errmsg || j.errcode)) || '未知错误'));
      }
      const user = Object.assign({}, baseUser, { openid: j.openid, unionid: j.unionid || '' });
      return res.json({ ok: true, token: 'WX-' + j.openid.slice(-8), user });
    } catch (e) {
      return bad(res, 502, '微信登录服务暂时不可用');
    }
  }

  // 演示环境：直接返回本地演示用户
  const token = 'T-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  return res.json({ ok: true, token, user: baseUser });
}));

/* ---------------- 收款方式 ---------------- */
app.get('/api/pay-accounts', ah(async (req, res) => {
  const [rows] = await pool.query('SELECT id, name, type, account FROM pay_accounts ORDER BY seq ASC');
  res.json({ ok: true, accounts: rows.map(rowToAccount) });
}));

app.post('/api/pay-accounts', ah(async (req, res) => {
  const body = req.body || {};
  const name = String(body.name == null ? '' : body.name).trim();
  const type = String(body.type == null ? '' : body.type).trim();
  const account = String(body.account == null ? '' : body.account).trim();
  if (!name) return bad(res, 400, '请输入姓名');
  if (!PAY_TYPES.includes(type)) return bad(res, 400, '收款类型仅支持：' + PAY_TYPES.join(' / '));
  if (!account) return bad(res, 400, '请输入收款账号');

  const tmpId = 't' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  const [ins] = await pool.query(
    'INSERT INTO pay_accounts (id, name, type, account) VALUES (?,?,?,?)',
    [tmpId, name, type, account]
  );
  const id = 'PA' + ins.insertId;
  await pool.query('UPDATE pay_accounts SET id = ? WHERE seq = ?', [id, ins.insertId]);
  return res.json({ ok: true, account: { id, name, type, account } });
}));

app.put('/api/pay-accounts/:id', ah(async (req, res) => {
  const id = String(req.params.id);
  const [rows] = await pool.query('SELECT id, name, type, account FROM pay_accounts WHERE id = ? LIMIT 1', [id]);
  if (!rows.length) return bad(res, 404, '收款方式不存在');
  const acc = rows[0];
  const body = req.body || {};
  const name = body.name == null ? acc.name : String(body.name).trim();
  const type = body.type == null ? acc.type : String(body.type).trim();
  const account = body.account == null ? acc.account : String(body.account).trim();
  if (!name) return bad(res, 400, '请输入姓名');
  if (!PAY_TYPES.includes(type)) return bad(res, 400, '收款类型仅支持：' + PAY_TYPES.join(' / '));
  if (!account) return bad(res, 400, '请输入收款账号');
  await pool.query('UPDATE pay_accounts SET name = ?, type = ?, account = ? WHERE id = ?', [name, type, account, id]);
  return res.json({ ok: true, account: { id, name, type, account } });
}));

/* ---------------- 兜底 ---------------- */
app.use((req, res) => {
  if (req.path.startsWith('/api/')) return bad(res, 404, '接口不存在：' + req.method + ' ' + req.path);
  return bad(res, 404, 'Not Found');
});

app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') return bad(res, 400, '请求体不是合法 JSON');
  console.error('[error]', req.method, req.originalUrl, err && err.stack ? err.stack : err);
  if (res.headersSent) return next(err);
  return bad(res, 500, '服务器内部错误');
});

/* ---------------- 启动 ---------------- */
let server = null;
initDb().then(() => {
  server = app.listen(PORT, HOST, () => {
    console.log('华哥回收后端已启动（MySQL 持久化）');
    console.log('  本地访问: http://127.0.0.1:' + PORT);
    console.log('  健康检查: http://127.0.0.1:' + PORT + '/api/health');
    console.log('  数据库: mysql://' + dbConfig.user + '@' + dbConfig.host + ':' + dbConfig.port + '/' + DB_NAME);
    const wxOn = !!(process.env.WX_APPID && process.env.WX_SECRET);
    console.log('  微信登录: ' + (wxOn ? '已配置 AppID/AppSecret（真实 code2session）' : '演示模式（未配置 WX_APPID/WX_SECRET）'));
  });
}).catch((e) => {
  console.error('后端启动失败：无法连接或初始化 MySQL');
  console.error('  数据库: ' + dbConfig.user + '@' + dbConfig.host + ':' + dbConfig.port + '/' + DB_NAME);
  console.error('  原因: ' + (e && e.message ? e.message : e));
  console.error('  请检查 MySQL 服务是否启动，以及 backend/.env 中的 MYSQL_* 配置');
  process.exit(1);
});

function shutdown() {
  const done = () => {
    if (pool) pool.end().catch(() => {}).finally(() => process.exit(0));
    else process.exit(0);
  };
  if (server) server.close(done); else done();
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
