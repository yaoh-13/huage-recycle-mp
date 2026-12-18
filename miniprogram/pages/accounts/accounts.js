const app = getApp();
const TYPES = ['支付宝', '微信', '银行卡'];

Page({
  data: {
    accounts: [],
    loaded: false,
    showForm: false,
    editingId: '',
    form: { name: '', type: '支付宝', account: '' },
    saving: false
  },

  onLoad() {
    wx.setNavigationBarTitle({ title: '收款方式列表' });
  },

  onShow() {
    if (!app.getUser()) {
      wx.redirectTo({ url: '/pages/login/login' });
      return;
    }
    this.loadAccounts();
  },

  loadAccounts() {
    app.request('/api/pay-accounts', 'GET').then((res) => {
      if (res && res.ok && Array.isArray(res.accounts)) {
        this.setData({ accounts: res.accounts, loaded: true });
      }
    }).catch(() => {
      if (!this.data.loaded) {
        const d = app.globalData.data || {};
        const u = d.user || { name: '演示用户', phone: '13800138000' };
        this.setData({
          accounts: [{ id: 'PA1', name: u.name, type: '支付宝', account: u.phone }],
          loaded: true
        });
      }
    });
  },

  onAdd() {
    const u = app.getUser() || {};
    this.setData({
      showForm: true,
      editingId: '',
      form: { name: u.name || '', type: '支付宝', account: '' }
    });
  },

  onEdit(e) {
    const id = e.currentTarget.dataset.id;
    const acc = this.data.accounts.filter((x) => String(x.id) === String(id))[0];
    if (!acc) return;
    this.setData({
      showForm: true,
      editingId: id,
      form: { name: acc.name, type: acc.type, account: acc.account }
    });
  },

  onFormInput(e) {
    const k = e.currentTarget.dataset.k;
    this.data.form[k] = e.detail.value;
  },

  pickType() {
    wx.showActionSheet({
      itemList: TYPES,
      success: (res) => {
        this.setData({ 'form.type': TYPES[res.tapIndex] });
      }
    });
  },

  closeForm() {
    this.setData({ showForm: false });
  },

  save() {
    if (this.data.saving) return;
    const f = this.data.form;
    const name = String(f.name || '').trim();
    const account = String(f.account || '').trim();
    if (!name) { app.toast('请输入姓名'); return; }
    if (!account) { app.toast('请输入收款账号'); return; }
    this.setData({ saving: true });
    const isEdit = !!this.data.editingId;
    const payload = { name: name, type: f.type, account: account };
    const promise = isEdit
      ? app.request('/api/pay-accounts/' + this.data.editingId, 'PUT', payload)
      : app.request('/api/pay-accounts', 'POST', payload);
    promise.then((res) => {
      this.setData({ saving: false });
      if (res && res.ok) {
        app.toast(isEdit ? '修改成功' : '新增成功');
        this.setData({ showForm: false });
        this.loadAccounts();
      } else {
        app.toast((res && res.msg) || '保存失败');
      }
    }).catch(() => {
      this.setData({ saving: false });
      app.toast('保存失败：后端未启动');
    });
  },

  noop() {}
});
