const app = getApp();

/* 报单状态流转：待入库 -> 待出货 -> 待结算 -> 已结算；退货为独立分支 */
const ORDER_STATUS_LIST = ['待入库', '待出货', '待结算', '已结算', '退货'];
const STATUS_CLASS = { '待入库': 'pending', '待出货': 'ship', '待结算': 'settle', '已结算': 'done', '退货': 'ret' };

function formatAmount(v) {
  const n = Number(v) || 0;
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

Page({
  data: {
    tab: 'orders',
    statuses: ORDER_STATUS_LIST,
    orders: [],
    total: 0,
    keyword: '',
    loading: false,
    changingId: '',
    settleShow: false,
    settleId: '',
    settleInfo: '',
    settleAmount: '',
    settleSaving: false,
    priceTabs: [],
    activeTab: 0,
    brands: [],
    activeBrand: '',
    groups: []
  },

  onLoad() {
    wx.setNavigationBarTitle({ title: '管理员端' });
    this._all = [];
    this.loadOrders();
    app.ensureData().then((d) => this.initPrice(d));
  },

  onTab(e) {
    const tab = e.currentTarget.dataset.tab;
    this.setData({ tab: tab });
    if (tab === 'orders') this.loadOrders();
    else {
      const d = app.globalData.data;
      if (d) this.initPrice(d);
      else app.ensureData().then((dd) => this.initPrice(dd));
    }
  },

  /* ---------------- 报单处理 ---------------- */
  loadOrders() {
    this.setData({ loading: true });
    app.request('/api/recycle-orders', 'GET').then((res) => {
      if (res && res.ok && Array.isArray(res.orders)) {
        this._all = this.decorate(res.orders);
      } else {
        const d = app.globalData.data || {};
        this._all = this.decorate(d.recycleOrders || []);
      }
      this.setData({ loading: false });
      this.applyFilter();
    }).catch(() => {
      const d = app.globalData.data || {};
      this._all = this.decorate(d.recycleOrders || []);
      this.setData({ loading: false });
      this.applyFilter();
    });
  },

  decorate(orders) {
    return orders.map((o) => {
      const amount = Number(o.amount) || 0;
      return {
        id: o.id,
        express: o.express,
        trackingNo: o.trackingNo,
        status: o.status,
        statusClass: STATUS_CLASS[o.status] || 'pending',
        itemsText: (o.items || []).map((it) => it.name + '*' + it.count).join(','),
        itemCount: o.itemCount || 0,
        amount: amount,
        amountText: formatAmount(amount),
        time: o.time || '',
        userName: o.userName || '',
        payMethod: o.payMethod || '',
        phone: o.phone || ''
      };
    });
  },

  /** 按关键字过滤：报单号 / 快递公司 / 快递单号 / 提交人 / 手机号 / 收款方式 / 物品 / 状态 / 金额 */
  applyFilter() {
    const all = this._all || [];
    const kw = String(this.data.keyword || '').trim().toLowerCase();
    const orders = kw ? all.filter((o) => {
      const hay = [o.id, o.express, o.trackingNo, o.userName, o.phone, o.payMethod, o.itemsText, o.status, o.amountText].join(' ').toLowerCase();
      return hay.indexOf(kw) !== -1;
    }) : all;
    this.setData({ orders: orders, total: all.length });
  },

  onKeyword(e) {
    this.setData({ keyword: e.detail.value });
    this.applyFilter();
  },

  clearKeyword() {
    this.setData({ keyword: '' });
    this.applyFilter();
  },

  /** 调整报单状态：待入库 / 待出货 / 待结算 / 已结算 / 退货；点「已结算」弹出金额输入面板 */
  setStatus(e) {
    const id = e.currentTarget.dataset.id;
    const status = e.currentTarget.dataset.status;
    const order = (this._all || []).filter((x) => String(x.id) === String(id))[0];
    if (!order) return;
    if (status === '已结算') {
      this.openSettle(order);
      return;
    }
    if (order.status === status) return;
    if (this.data.changingId) return;
    this.setData({ changingId: id });
    app.request('/api/recycle-orders/' + id + '/status', 'PUT', { status: status }).then((res) => {
      this.setData({ changingId: '' });
      if (res && res.ok) {
        app.toast('已调整为「' + status + '」');
        this.loadOrders();
      } else {
        app.toast((res && res.msg) || '调整失败');
      }
    }).catch(() => {
      this.setData({ changingId: '' });
      app.toast('调整失败：后端未启动');
    });
  },

  /* ---------------- 已结算金额输入面板 ---------------- */
  openSettle(order) {
    const hasAmount = Number(order.amount) > 0;
    this.setData({
      settleShow: true,
      settleId: order.id,
      settleInfo: (order.userName || '') + ' · ' + order.express + ' ' + order.trackingNo,
      settleAmount: hasAmount ? order.amountText : ''
    });
  },

  onSettleInput(e) {
    this.setData({ settleAmount: e.detail.value });
  },

  closeSettle() {
    if (this.data.settleSaving) return;
    this.setData({ settleShow: false, settleId: '', settleInfo: '', settleAmount: '' });
  },

  confirmSettle() {
    if (this.data.settleSaving) return;
    const id = this.data.settleId;
    const raw = String(this.data.settleAmount || '').trim();
    if (!/^\d+(\.\d{1,2})?$/.test(raw) || !(Number(raw) > 0)) {
      app.toast('请输入大于 0 的结算金额，最多两位小数');
      return;
    }
    if (Number(raw) > 9999999.99) {
      app.toast('结算金额不能超过 9999999.99');
      return;
    }
    const amount = Number(raw);
    this.setData({ settleSaving: true });
    app.request('/api/recycle-orders/' + id + '/status', 'PUT', { status: '已结算', amount: amount }).then((res) => {
      this.setData({ settleSaving: false });
      if (res && res.ok) {
        this.setData({ settleShow: false, settleId: '', settleInfo: '', settleAmount: '' });
        app.toast('已结算，金额 ¥' + formatAmount(amount));
        this.loadOrders();
      } else {
        app.toast((res && res.msg) || '结算失败');
      }
    }).catch(() => {
      this.setData({ settleSaving: false });
      app.toast('结算失败：后端未启动');
    });
  },

  noop() {},

  /* ---------------- 报价管理 ---------------- */
  initPrice(d) {
    if (!d) return;
    const tabs = (d.priceTabs || []).map((t) => ({ name: t.name, brands: t.brands || [] }));
    let activeTab = this.data.activeTab || 0;
    if (activeTab >= tabs.length) activeTab = 0;
    const brands = (tabs[activeTab] && tabs[activeTab].brands) || d.brands || [];
    let activeBrand = this.data.activeBrand;
    if (brands.indexOf(activeBrand) === -1) activeBrand = brands[0] || '';
    this.setData({ priceTabs: tabs, activeTab: activeTab, brands: brands, activeBrand: activeBrand });
    this.loadGroups(activeBrand);
  },

  loadGroups(brand) {
    const d = app.globalData.data || {};
    const raw = (d.prices && d.prices[brand]) || [];
    const groups = raw.map((g) => ({
      title: g.title,
      time: g.time || '',
      rows: (g.rows || []).map((r) => ({ cfg: r[0], price: r[1] }))
    }));
    this.setData({ groups: groups });
  },

  onPriceTab(e) {
    const i = Number(e.currentTarget.dataset.i);
    const tab = this.data.priceTabs[i];
    const brands = (tab && tab.brands) || [];
    this.setData({ activeTab: i, brands: brands, activeBrand: brands[0] || '' });
    this.loadGroups(brands[0] || '');
  },

  onBrand(e) {
    const b = e.currentTarget.dataset.brand;
    this.setData({ activeBrand: b });
    this.loadGroups(b);
  },

  editPrice(e) {
    const gi = Number(e.currentTarget.dataset.gi);
    const ri = Number(e.currentTarget.dataset.ri);
    const brand = this.data.activeBrand;
    const group = this.data.groups[gi];
    if (!group) return;
    const row = group.rows[ri];
    if (!row) return;
    const cfg = row.cfg;
    wx.showModal({
      title: '修改报价',
      editable: true,
      placeholderText: '请输入新的回收价（整数元）',
      content: String(row.price),
      success: (res) => {
        if (!res.confirm) return;
        const val = String(res.content == null ? '' : res.content).trim();
        if (!/^\d+$/.test(val)) { app.toast('请输入非负整数价格'); return; }
        const price = Number(val);
        if (price > 999999) { app.toast('价格不能超过 999999'); return; }
        app.request('/api/admin/price', 'POST', {
          brand: brand, groupIndex: gi, rowIndex: ri, price: price
        }).then((r2) => {
          if (r2 && r2.ok) {
            app.toast('「' + cfg + '」报价已改为 ' + price + ' 元');
            app.refreshBootstrap().then((d) => {
              this.setData({ activeBrand: brand });
              this.initPrice(d);
            });
          } else {
            app.toast((r2 && r2.msg) || '修改失败');
          }
        }).catch(() => {
          app.toast('修改失败：后端未启动');
        });
      }
    });
  }
});
