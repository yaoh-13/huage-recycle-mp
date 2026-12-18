const app = getApp();
const util = require('../../utils/util.js');

const SHORTCUTS = [
  { type: 'ship', label: '待出货', icon: '/images/ic-truck.png' },
  { type: 'settle', label: '待结算', icon: '/images/ic-yen.png' },
  { type: 'settled', label: '已结算', icon: '/images/ic-walletsum.png' },
  { type: 'ret', label: '退货', icon: '/images/ic-return.png' }
];

const MENUS = [
  { key: 'orders', label: '我的报单', icon: '/images/ic-docedit.png' },
  { key: 'accounts', label: '收款账号', icon: '/images/ic-account.png' },
  { key: 'service', label: '联系客服', icon: '/images/ic-headset.png' },
  { key: 'notice', label: '首页通知', icon: '/images/ic-bell.png' },
  { key: 'must', label: '交易必看', icon: '/images/ic-book.png' },
  { key: 'about', label: '关于我们', icon: '/images/ic-info.png' },
  { key: 'rules', label: '交易规范', icon: '/images/ic-rules.png' },
  { key: 'feedback', label: '建议反馈', icon: '/images/ic-feedback.png' }
];

Page({
  data: {
    wmItems: [],
    logged: false,
    phone: '',
    stats: { sends: 0, items: 0, amount: 0 },
    shortcuts: SHORTCUTS,
    menus: MENUS,
    showCS: false,
    csWechat: 'huage-service',
    csPhone: '400-800-1234',
    showNotice: false,
    announcements: []
  },

  onLoad() {
    this.setData({ wmItems: util.buildWatermark() });
  },

  onShow() {
    const u = app.getUser();
    app.ensureData().then((d) => {
      this.setData({ announcements: (d && d.announcements) || [] });
    });
    if (!u) {
      this.setData({ logged: false, phone: '', stats: { sends: 0, items: 0, amount: 0 } });
      return;
    }
    this.setData({ logged: true, phone: u.phone });
    this.loadStats();
  },

  loadStats() {
    app.request('/api/recycle-orders', 'GET').then((res) => {
      if (res && res.ok && Array.isArray(res.orders)) {
        const list = res.orders;
        const sends = list.length;
        const items = list.reduce((a, o) => a + (Number(o.itemCount) || 0), 0);
        const amount = list.reduce((a, o) => a + (Number(o.amount) || 0), 0);
        this.setData({ stats: { sends, items, amount } });
      }
    }).catch(() => { /* 保持当前统计 */ });
  },

  /** 未登录点击头像/头部 -> 登录页；已登录 -> 个人账户信息 */
  onHeadTap() {
    if (!app.getUser()) {
      wx.navigateTo({ url: '/pages/login/login' });
      return;
    }
    wx.navigateTo({ url: '/pages/profile/profile' });
  },

  needLogin() {
    if (app.getUser()) return true;
    wx.navigateTo({ url: '/pages/login/login' });
    return false;
  },

  onShortcutTap(e) {
    if (!this.needLogin()) return;
    wx.navigateTo({ url: '/pages/flow/flow?type=' + e.currentTarget.dataset.type });
  },

  onMenuTap(e) {
    const key = e.currentTarget.dataset.key;
    if (key === 'service') { this.setData({ showCS: true }); return; }
    if (key === 'notice') { this.setData({ showNotice: true }); return; }
    if (key === 'orders') {
      if (this.needLogin()) wx.navigateTo({ url: '/pages/orders/orders' });
      return;
    }
    if (key === 'accounts') {
      if (this.needLogin()) wx.navigateTo({ url: '/pages/accounts/accounts' });
      return;
    }
    if (key === 'rules') {
      wx.navigateTo({ url: '/pages/agreement/agreement?type=rules' });
      return;
    }
    const labels = { must: '交易必看', about: '关于我们', feedback: '建议反馈' };
    app.toast('「' + (labels[key] || '') + '」功能将在后续版本开放');
  },

  closeCS() { this.setData({ showCS: false }); },
  closeNotice() { this.setData({ showNotice: false }); },
  copyWechat() {
    wx.setClipboardData({ data: this.data.csWechat, success: () => app.toast('客服微信已复制') });
  },
  noop() {}
});
