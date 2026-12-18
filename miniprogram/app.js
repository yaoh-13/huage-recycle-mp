const FALLBACK = require('./utils/fallback.js');

App({
  globalData: {
    baseUrl: 'http://127.0.0.1:3000',
    data: null,
    offline: false,
    keywordForPricing: '',
    userInfo: null
  },

  onLaunch() {
    this.ensureData();
  },

  /** 确保 bootstrap 数据已加载（失败自动降级 FALLBACK，NFR-U-01） */
  ensureData() {
    if (this.globalData.data) return Promise.resolve(this.globalData.data);
    if (!this._bootPromise) {
      this._bootPromise = this.loadBootstrap().then((d) => {
        this._bootPromise = null;
        return d;
      });
    }
    return this._bootPromise;
  },

  loadBootstrap() {
    return this.request('/api/bootstrap', 'GET').then((res) => {
      if (!res || res.ok !== true) throw new Error('bad bootstrap');
      this.globalData.data = this.normalize(res);
      this.globalData.offline = false;
      return this.globalData.data;
    }).catch(() => {
      this.globalData.data = this.normalize(JSON.parse(JSON.stringify(FALLBACK)));
      this.globalData.offline = true;
      return this.globalData.data;
    });
  },

  normalize(d) {
    const base = JSON.parse(JSON.stringify(FALLBACK));
    const src = d || {};
    const out = Object.assign(base, src);
    out.slogan = Object.assign({}, base.slogan, src.slogan || {});
    out.user = Object.assign({}, base.user, src.user || {});
    out.shipTo = Object.assign({}, base.shipTo, src.shipTo || {});
    out.stats = Object.assign({}, base.stats, src.stats || {});
    if (!Array.isArray(out.categories) || !out.categories.length) out.categories = base.categories;
    if (!Array.isArray(out.brands) || !out.brands.length) out.brands = base.brands;
    if (!Array.isArray(out.priceTabs) || !out.priceTabs.length) out.priceTabs = base.priceTabs;
    if (!out.prices || typeof out.prices !== 'object') out.prices = base.prices;
    if (!Array.isArray(out.goods)) out.goods = base.goods;
    if (!Array.isArray(out.announcements) || !out.announcements.length) out.announcements = base.announcements;
    if (!Array.isArray(out.flow) || !out.flow.length) out.flow = base.flow;
    if (!Array.isArray(out.priceCards)) out.priceCards = base.priceCards;
    if (!Array.isArray(out.recycleOrders)) out.recycleOrders = base.recycleOrders;
    return out;
  },

  /** 统一请求封装：2xx 直接返回 JSON；非 2xx 返回 { ok:false, msg }；网络失败 reject */
  request(path, method, data) {
    return new Promise((resolve, reject) => {
      wx.request({
        url: this.globalData.baseUrl + path,
        method: method || 'GET',
        data: data || {},
        header: { 'content-type': 'application/json' },
        timeout: 5000,
        success: (r) => {
          if (r.statusCode >= 200 && r.statusCode < 300) {
            resolve(r.data || { ok: false, msg: '响应异常' });
          } else {
            const body = (r.data && typeof r.data === 'object') ? r.data : {};
            resolve(Object.assign({ ok: false, msg: 'HTTP ' + r.statusCode }, body));
          }
        },
        fail: () => reject(new Error('network'))
      });
    });
  },

  /** 登录态（本地缓存 + 内存） */
  getUser() {
    if (this.globalData.userInfo) return this.globalData.userInfo;
    try {
      const u = wx.getStorageSync('hg_user');
      if (u && u.phone) { this.globalData.userInfo = u; return u; }
    } catch (e) { /* ignore */ }
    return null;
  },

  setUser(user, token) {
    this.globalData.userInfo = user || null;
    try {
      wx.setStorageSync('hg_user', user || null);
      if (token) wx.setStorageSync('hg_token', token);
    } catch (e) { /* ignore */ }
  },

  logout() {
    this.globalData.userInfo = null;
    try {
      wx.removeStorageSync('hg_user');
      wx.removeStorageSync('hg_token');
    } catch (e) { /* ignore */ }
  },

  /** 重新拉取 bootstrap（管理员改价后刷新报价数据） */
  refreshBootstrap() {
    return this.loadBootstrap();
  },

  toast(title) {
    wx.showToast({ title: String(title == null ? '' : title), icon: 'none', duration: 2000 });
  }
});
