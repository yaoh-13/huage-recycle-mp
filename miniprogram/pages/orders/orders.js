const app = getApp();
const util = require('../../utils/util.js');

/* 报单状态 -> 页签 key / 样式类 */
const STATUS_KEY = {
  '待入库': 'pending',
  '待出货': 'ship',
  '待结算': 'settle',
  '已结算': 'done',
  '退货': 'ret'
};
const TAB_KEYS = ['pending', 'ship', 'settle', 'done', 'ret'];

function formatAmount(v) {
  const n = Number(v) || 0;
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

Page({
  data: {
    wmItems: [],
    keyword: '',
    applied: '',
    tab: 'pending',
    tabs: [
      { key: 'pending', label: '待入库' },
      { key: 'ship', label: '待出货' },
      { key: 'settle', label: '待结算' },
      { key: 'done', label: '已结算' },
      { key: 'ret', label: '退货' }
    ],
    shown: [],
    loading: true,
    detailShow: false,
    detail: null
  },

  onLoad(options) {
    this.setData({ wmItems: util.buildWatermark() });
    if (options && options.tab && TAB_KEYS.indexOf(options.tab) !== -1) {
      this.setData({ tab: options.tab });
    }
    app.ensureData().then(() => this.loadOrders());
  },

  onShow() {
    if (this._loadedOnce) this.loadOrders();
  },

  loadOrders() {
    this.setData({ loading: true });
    app.request('/api/recycle-orders', 'GET').then((res) => {
      if (res && res.ok && Array.isArray(res.orders)) {
        this._orders = res.orders;
      } else {
        throw new Error('bad payload');
      }
    }).catch(() => {
      const d = app.globalData.data || {};
      this._orders = JSON.parse(JSON.stringify(d.recycleOrders || []));
    }).then(() => {
      this._loadedOnce = true;
      this.setData({ loading: false });
      this.applyFilter();
    });
  },

  itemsText(o) {
    return (o.items || []).map((it) => it.name + '*' + it.count).join(',');
  },

  applyFilter() {
    let list = this._orders || [];
    const kw = String(this.data.applied || '').trim().toLowerCase();
    if (kw) {
      list = list.filter((o) => {
        const hay = [o.express, o.trackingNo, o.userName, o.payMethod, o.phone, this.itemsText(o), o.status, o.id].join(' ').toLowerCase();
        return hay.indexOf(kw) !== -1;
      });
    }
    const tab = this.data.tab;
    const shown = list.filter((o) => (STATUS_KEY[o.status] || 'pending') === tab).map((o) => {
      const amount = Number(o.amount) || 0;
      return {
        id: o.id,
        express: o.express,
        trackingNo: o.trackingNo,
        status: o.status,
        statusKey: STATUS_KEY[o.status] || 'pending',
        itemsText: this.itemsText(o),
        time: o.time,
        userName: o.userName || '',
        payMethod: o.payMethod || '',
        phone: o.phone || '',
        itemCount: (o.itemCount != null) ? o.itemCount : (o.items || []).reduce((a, it) => a + (Number(it.count) || 0), 0),
        amount: amount,
        amountText: formatAmount(amount)
      };
    });
    this.setData({ shown });
  },

  onKeyword(e) {
    this.data.keyword = e.detail.value;
  },

  onSearch() {
    this.setData({ applied: String(this.data.keyword || '').trim() });
    this.applyFilter();
  },

  onTab(e) {
    this.setData({ tab: e.currentTarget.dataset.tab });
    this.applyFilter();
  },

  onCopy(e) {
    wx.setClipboardData({
      data: e.currentTarget.dataset.no,
      success: () => app.toast('单号已复制')
    });
  },

  onView(e) {
    const id = e.currentTarget.dataset.id;
    const o = (this._orders || []).filter((x) => String(x.id) === String(id))[0];
    if (!o) return;
    const cnt = (o.itemCount != null) ? o.itemCount : (o.items || []).reduce((a, it) => a + (Number(it.count) || 0), 0);
    const recv = o.receive || {};
    const recvText = recv.name ? (recv.name + ' ' + (recv.phone || '') + (recv.address ? ' ' + recv.address : '')) : '—';
    const amount = Number(o.amount) || 0;
    this.setData({
      detailShow: true,
      detail: {
        id: o.id,
        status: o.status,
        settled: o.status === '已结算',
        amountText: formatAmount(amount),
        express: o.express,
        trackingNo: o.trackingNo,
        items: (o.items || []).map((it) => it.name + ' × ' + it.count),
        itemCount: cnt,
        payMethod: o.payMethod || '',
        recvText: recvText,
        userName: o.userName || '',
        phone: o.phone || '',
        time: o.time || ''
      }
    });
  },

  closeDetail() {
    this.setData({ detailShow: false });
  },

  noop() {}
});
