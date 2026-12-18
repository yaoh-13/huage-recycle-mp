const app = getApp();

const TITLES = { ship: '待出货', settle: '待结算', settled: '已结算', ret: '退货' };
const FILTER = { ship: ['待出货'], settle: ['待结算'], settled: ['已结算'], ret: ['退货'] };
const EMPTY_TIP = { ship: '暂无待出货记录', settle: '暂无待结算记录', settled: '暂无已结算记录', ret: '暂无退货记录' };
const STATUS_KEY = { '待入库': 'pending', '待出货': 'ship', '待结算': 'settle', '已结算': 'done', '退货': 'ret' };

function formatAmount(v) {
  const n = Number(v) || 0;
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

Page({
  data: { type: 'ship', title: '', emptyTip: '', list: [], loaded: false },

  onLoad(options) {
    const type = options && TITLES[options.type] ? options.type : 'ship';
    const title = TITLES[type];
    this.setData({ type: type, title: title, emptyTip: EMPTY_TIP[type] });
    wx.setNavigationBarTitle({ title: title });
  },

  onShow() {
    if (!app.getUser()) {
      wx.redirectTo({ url: '/pages/login/login' });
      return;
    }
    this.load();
  },

  load() {
    app.request('/api/recycle-orders', 'GET').then((res) => {
      if (res && res.ok && Array.isArray(res.orders)) this.render(res.orders);
      else throw new Error('bad payload');
    }).catch(() => {
      const d = app.globalData.data || {};
      this.render(d.recycleOrders || []);
    });
  },

  render(orders) {
    const allow = FILTER[this.data.type] || [];
    const list = orders.filter((o) => allow.indexOf(o.status) !== -1).map((o) => ({
      id: o.id,
      express: o.express,
      trackingNo: o.trackingNo,
      status: o.status,
      statusKey: STATUS_KEY[o.status] || 'pending',
      itemsText: (o.items || []).map((it) => it.name + '*' + it.count).join(','),
      itemCount: o.itemCount || 0,
      amount: Number(o.amount) || 0,
      amountText: formatAmount(o.amount),
      time: o.time || ''
    }));
    this.setData({ list: list, loaded: true });
  }
});
