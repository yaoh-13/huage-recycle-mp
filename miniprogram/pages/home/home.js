const app = getApp();
const util = require('../../utils/util.js');

const CAT_ICON = { phone: '/images/ic-phone.png', game: '/images/ic-gamepad.png', wine: '/images/ic-wine.png', acc: '/images/ic-headphones.png', drone: '/images/ic-drone.png' };

Page({
  data: {
    loaded: false,
    appName: '',
    slogan: {},
    user: {},
    categories: [],
    priceCards: [],
    flow: [],
    announcements: [],
    wmItems: [],
    keyword: '',
    showCS: false,
    csWechat: 'huage-service',
    csPhone: '400-800-1234'
  },

  onLoad() {
    this.setData({ wmItems: util.buildWatermark() });
    app.ensureData().then((d) => {
      this.setData({
        loaded: true,
        appName: d.appName,
        slogan: d.slogan || {},
        user: d.user || {},
        categories: (d.categories || []).map((c) => Object.assign({}, c, { iconSrc: CAT_ICON[c.id] || CAT_ICON.phone })),
        priceCards: (d.priceCards || []).map((p) => Object.assign({}, p, { priceText: this.fmt(p.price) })),
        flow: d.flow || [],
        announcements: d.announcements || []
      });
    });
  },

  onShow() {
    if (app.globalData.offline && !this._offlineToasted) {
      this._offlineToasted = true;
      setTimeout(() => app.toast('后端未启动，已加载离线示例数据'), 500);
    }
  },

  fmt(n) {
    const x = Number(n);
    return isFinite(x) ? x.toLocaleString('en-US') : String(n);
  },

  onSearchInput(e) {
    this.data.keyword = e.detail.value;
  },

  doSearch() {
    app.globalData.keywordForPricing = String(this.data.keyword || '').trim();
    wx.switchTab({ url: '/pages/pricing/pricing' });
  },

  copyAddress() {
    const u = this.data.user || {};
    wx.setClipboardData({
      data: (u.address || '') + '（' + (u.name || '') + ' ' + (u.phone || '') + '）',
      success: () => app.toast('回收地址已复制'),
      fail: () => app.toast('回收地址已复制')
    });
  },

  goShip() {
    wx.navigateTo({ url: '/pages/ship/ship' });
  },

  goPrice() {
    wx.switchTab({ url: '/pages/price/price' });
  },

  openCS() {
    this.setData({ showCS: true });
  },

  closeCS() {
    this.setData({ showCS: false });
  },

  copyWechat() {
    wx.setClipboardData({
      data: this.data.csWechat,
      success: () => app.toast('客服微信已复制')
    });
  },

  noop() {}
});
