const app = getApp();
const util = require('../../utils/util.js');

Page({
  data: {
    loaded: false,
    wmItems: [],
    priceTabs: [],
    activeTab: 0,
    brands: [],
    activeBrand: '',
    groups: []
  },

  onLoad() {
    this.setData({ wmItems: util.buildWatermark() });
    app.ensureData().then((d) => {
      this.setData({ loaded: true, priceTabs: d.priceTabs || [] });
      this.selectTab(0);
    });
  },

  selectTab(i) {
    const d = app.globalData.data;
    const tab = (d.priceTabs || [])[i] || { brands: d.brands || [] };
    const brands = (tab.brands && tab.brands.length) ? tab.brands : (d.brands || []);
    const brand = brands[0] || '';
    this.setData({ activeTab: i, brands, activeBrand: brand });
    this.loadGroups(brand);
  },

  loadGroups(brand) {
    const d = app.globalData.data;
    const raw = (d.prices && d.prices[brand]) || [];
    const groups = raw.map((g) => ({
      title: g.title,
      time: g.time,
      badge: g.badge || '',
      rows: (g.rows || []).map((r) => ({ cfg: r[0], price: this.fmt(r[1]) }))
    }));
    this.setData({ groups });
  },

  fmt(n) {
    const x = Number(n);
    return isFinite(x) ? x.toLocaleString('en-US') : String(n);
  },

  onTabTap(e) {
    this.selectTab(Number(e.currentTarget.dataset.i));
  },

  onBrandTap(e) {
    const b = e.currentTarget.dataset.brand;
    this.setData({ activeBrand: b });
    this.loadGroups(b);
  },

  onPriceTap() {
    app.toast('历史报价查询将在后续版本开放');
  }
});
