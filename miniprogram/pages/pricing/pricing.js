const app = getApp();
const util = require('../../utils/util.js');

Page({
  data: {
    loaded: false,
    wmItems: [],
    keyword: '',
    brandTabs: [],
    activeBrand: 'all',
    goodsView: [],
    selectedCount: 0,
    submitting: false
  },

  onLoad() {
    this._selected = {};
    this.setData({ wmItems: util.buildWatermark() });
    app.ensureData().then(() => {
      this.setData({ loaded: true });
      this.refresh();
    });
  },

  onShow() {
    if (!this.data.loaded) return;
    if (app.globalData.keywordForPricing) {
      const kw = app.globalData.keywordForPricing;
      app.globalData.keywordForPricing = '';
      this.setData({ keyword: kw, activeBrand: 'all' });
      this.refresh();
    }
    if (app.globalData.offline && !this._offlineToasted) {
      this._offlineToasted = true;
      app.toast('后端未启动，已加载离线示例数据');
    }
  },

  keywordList() {
    const goods = (app.globalData.data.goods || []);
    const kw = String(this.data.keyword || '').trim().toLowerCase();
    if (!kw) return goods;
    return goods.filter((g) => (g.name + ' ' + g.brand + ' ' + g.price).toLowerCase().indexOf(kw) !== -1);
  },

  refresh() {
    const list = this.keywordList();
    const counts = {};
    const order = [];
    list.forEach((g) => {
      if (!counts[g.brand]) { counts[g.brand] = 0; order.push(g.brand); }
      counts[g.brand] += 1;
    });
    let activeBrand = this.data.activeBrand;
    if (activeBrand !== 'all' && counts[activeBrand] === undefined) activeBrand = 'all';
    const brandTabs = [{ key: 'all', label: '全部[' + list.length + ']' }].concat(
      order.map((b) => ({ key: b, label: b + '[' + counts[b] + ']' }))
    );
    const shown = activeBrand === 'all' ? list : list.filter((g) => g.brand === activeBrand);
    const sel = this._selected;
    const goodsView = shown.map((g) => ({
      id: g.id, name: g.name, hot: g.hot, price: g.price, date: g.date, arrive: g.arrive, on: !!sel[g.id]
    }));
    this.setData({ brandTabs, activeBrand, goodsView, selectedCount: Object.keys(sel).length });
  },

  onKeywordInput(e) {
    this.data.keyword = e.detail.value;
    this.setData({ activeBrand: 'all' });
    this.refresh();
  },

  onClear() {
    this.setData({ keyword: '', activeBrand: 'all' });
    this.refresh();
  },

  onBrandTap(e) {
    this.setData({ activeBrand: e.currentTarget.dataset.k });
    this.refresh();
  },

  onItemTap(e) {
    const id = e.currentTarget.dataset.id;
    if (this._selected[id]) delete this._selected[id];
    else this._selected[id] = true;
    this.refresh();
  },

  submit() {
    if (this.data.submitting) return;
    const sel = this._selected;
    const ids = Object.keys(sel);
    if (!ids.length) { app.toast('请先选择求货机型'); return; }
    const goods = app.globalData.data.goods || [];
    const items = goods.filter((g) => sel[g.id]).map((g) => ({ id: g.id, name: g.name, price: g.price }));
    this.setData({ submitting: true });
    app.request('/api/orders', 'POST', { items }).then((res) => {
      if (res && res.ok) {
        app.toast('提交成功 单号' + res.orderId + ' 共' + res.count + '件');
        this._selected = {};
        this.setData({ submitting: false });
        this.refresh();
      } else {
        this.setData({ submitting: false });
        app.toast('提交失败' + (res && res.msg ? '：' + res.msg : ''));
      }
    }).catch(() => {
      this.setData({ submitting: false });
      app.toast('提交失败：后端未启动');
    });
  }
});
