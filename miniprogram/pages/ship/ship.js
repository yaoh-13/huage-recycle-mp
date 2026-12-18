const app = getApp();
const util = require('../../utils/util.js');

const PAY_OPTIONS = ['支付宝', '微信', '银行卡'];
const EXPRESS_OPTIONS = ['顺丰速运', '京东快递', '中通快递', '圆通速递', '韵达快递', '极兔速递', '邮政EMS', '德邦快递'];

const SERVICE_RULES = {
  title: '商品寄售服务规则',
  lines: [
    '一、回收物品申报',
    '1. 请如实填写回收物品名称与数量，到货不卖的请在名称中备注“寄存”。',
    '2. 多个快递单号请在输入框中用英文逗号“,”隔开。',
    '3. 平台不收政府补贴购买的任何物品。',
    '二、签收与质检',
    '1. 快递签收后 1-3 个工作日完成专业质检，结果以平台质检为准。',
    '2. 实际回收结算价以质检结果为准，质检通过后 24 小时内打款。',
    '三、风控提示',
    '多次提交定价或报单未到货的，将列入黑名单，限制继续参与回收。'
  ]
};

const PRIVACY_RULES = {
  title: '隐私协议',
  lines: [
    '一、信息收集与使用',
    '1. 平台收集的姓名、电话、收货地址仅用于回收履约（寄件、签收、打款），不会用于其他用途或提供给无关第三方。',
    '2. 订单展示等场景对手机号等信息进行脱敏处理，支付类敏感信息不落库、不传输。',
    '3. 回收前请退出设备账号并清除个人数据，平台对回收物品中的数据不做留存。',
    '二、您的权利',
    '您可通过在线客服查询、更正或删除您的个人信息。'
  ]
};

Page({
  data: {
    wmItems: [],
    recv: {},
    pay: '',
    express: '顺丰速运',
    items: [{ name: '', count: 1 }],
    tracking: '',
    agreed: false,
    submitting: false,
    valid: false,
    ruleShow: false,
    ruleTitle: '',
    ruleLines: []
  },

  onLoad() {
    this.setData({ wmItems: util.buildWatermark() });
    app.ensureData().then((d) => {
      this.setData({ recv: d.shipTo || {} });
      if (app.globalData.offline && !this._offlineToasted) {
        this._offlineToasted = true;
        app.toast('后端未启动，已加载离线示例数据');
      }
    });
  },

  computeValid() {
    const s = this.data;
    const itemsOk = s.items.length > 0 && s.items.every((it) => String(it.name || '').trim() && Number(it.count) >= 1);
    return !!(s.pay && itemsOk && s.express && String(s.tracking || '').trim() && s.agreed);
  },

  syncValid() {
    this.setData({ valid: this.computeValid() });
  },

  choosePay() {
    wx.showActionSheet({
      itemList: PAY_OPTIONS,
      success: (res) => {
        this.setData({ pay: PAY_OPTIONS[res.tapIndex] });
        this.syncValid();
      }
    });
  },

  chooseExpress() {
    wx.showActionSheet({
      itemList: EXPRESS_OPTIONS,
      success: (res) => {
        this.setData({ express: EXPRESS_OPTIONS[res.tapIndex] });
        this.syncValid();
      }
    });
  },

  onItemName(e) {
    const i = Number(e.currentTarget.dataset.i);
    if (this.data.items[i]) this.data.items[i].name = e.detail.value;
    this.syncValid();
  },

  onStep(e) {
    const i = Number(e.currentTarget.dataset.i);
    const act = e.currentTarget.dataset.act;
    const it = this.data.items[i];
    if (!it) return;
    if (act === 'plus') it.count = Math.min(9999, (Number(it.count) || 1) + 1);
    else it.count = Math.max(1, (Number(it.count) || 1) - 1);
    this.setData({ items: this.data.items });
    this.syncValid();
  },

  onAddItem() {
    this.setData({ items: this.data.items.concat([{ name: '', count: 1 }]) });
    this.syncValid();
  },

  onDelItem(e) {
    const i = Number(e.currentTarget.dataset.i);
    const items = this.data.items.slice();
    items.splice(i, 1);
    if (!items.length) items.push({ name: '', count: 1 });
    this.setData({ items });
    this.syncValid();
  },

  onTracking(e) {
    this.data.tracking = e.detail.value;
    this.syncValid();
  },

  noopScan() {
    app.toast('扫码识别将在后续版本开放');
  },

  toggleAgree() {
    this.setData({ agreed: !this.data.agreed });
    this.syncValid();
  },

  showRule(e) {
    const k = e.currentTarget.dataset.k;
    const r = k === 'service' ? SERVICE_RULES : PRIVACY_RULES;
    const lines = r.lines.map((t) => ({ text: t, head: /^[一二三]、/.test(t) }));
    this.setData({ ruleShow: true, ruleTitle: r.title, ruleLines: lines });
  },

  closeRule() {
    this.setData({ ruleShow: false });
  },

  noop() {},

  submit() {
    const s = this.data;
    if (s.submitting) return;
    if (!s.pay) return app.toast('请先选择收款方式');
    if (s.items.some((it) => !String(it.name || '').trim())) return app.toast('请输入回收物品名称');
    if (!s.express) return app.toast('请选择快递公司');
    if (!String(s.tracking || '').trim()) return app.toast('请输入快递单号');
    if (!s.agreed) return app.toast('请先阅读并同意商品寄售服务规则与隐私协议');

    const recv = s.recv || {};
    const payload = {
      payMethod: s.pay,
      express: s.express,
      trackingNo: String(s.tracking).trim(),
      items: s.items.map((it) => ({ name: String(it.name).trim(), count: Number(it.count) || 1 })),
      receive: { name: recv.name || '', phone: recv.phone || '', address: recv.address || '' }
    };
    this.setData({ submitting: true });
    app.request('/api/recycle-orders', 'POST', payload).then((res) => {
      if (res && res.ok) {
        app.toast('报单成功，已保存到「我的报单」');
        this.setData({
          pay: '', express: '顺丰速运', items: [{ name: '', count: 1 }],
          tracking: '', agreed: false, submitting: false, valid: false
        });
        setTimeout(() => {
          wx.redirectTo({ url: '/pages/orders/orders?tab=pending' });
        }, 900);
      } else {
        this.setData({ submitting: false });
        app.toast('提交失败：' + ((res && res.msg) || '请检查填写内容'));
      }
    }).catch(() => {
      this.setData({ submitting: false });
      app.toast('提交失败：后端未启动');
    });
  }
});
