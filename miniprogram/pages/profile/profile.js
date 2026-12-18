const app = getApp();

Page({
  data: {
    logged: false,
    phone: ''
  },

  onShow() {
    const u = app.getUser();
    if (!u) {
      wx.redirectTo({ url: '/pages/login/login' });
      return;
    }
    this.setData({ logged: true, phone: u.phone || '' });
  },

  openDoc(e) {
    wx.navigateTo({ url: '/pages/agreement/agreement?type=' + e.currentTarget.dataset.type });
  },

  changePhone() {
    app.toast('更换手机号功能将在后续版本开放');
  },

  /** 退出当前账号并回到登录页，登录后返回「我的」 */
  switchAccount() {
    app.logout();
    wx.redirectTo({ url: '/pages/login/login' });
  },

  logout() {
    app.logout();
    app.toast('已退出登录');
    const pages = getCurrentPages();
    if (pages.length > 1) wx.navigateBack();
    else wx.switchTab({ url: '/pages/mine/mine' });
  }
});
