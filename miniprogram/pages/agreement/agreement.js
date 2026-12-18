const legal = require('../../utils/legal.js');

Page({
  data: {
    doc: { navTitle: '', docTitle: '', meta: [], blocks: [] }
  },

  onLoad(options) {
    const type = (options && options.type) || 'user';
    const doc = legal.getDoc(type);
    this.setData({ doc: doc });
    wx.setNavigationBarTitle({ title: doc.navTitle });
  }
});
