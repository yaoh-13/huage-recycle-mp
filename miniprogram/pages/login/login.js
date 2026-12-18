const app = getApp();

Page({
  data: { agreed: false, loading: false },

  onLoad() {
    wx.setNavigationBarTitle({ title: '登录' });
  },

  onHome() {
    wx.switchTab({ url: '/pages/home/home' });
  },

  toggleAgree() {
    this.setData({ agreed: !this.data.agreed });
  },

  openAgreement(e) {
    wx.navigateTo({ url: '/pages/agreement/agreement?type=' + e.currentTarget.dataset.type });
  },

  noop() {},

  doLogin(way) {
    if (this.data.loading) return;
    if (!this.data.agreed) {
      app.toast('请先阅读并同意用户协议和隐私协议');
      return;
    }
    this.setData({ loading: true });
    const finish = (code) => {
      app.request('/api/auth/wx-login', 'POST', { code: code || 'demo', way: way }).then((res) => {
        if (res && res.ok) {
          app.setUser(res.user, res.token);
          app.toast('登录成功');
          setTimeout(() => {
            const pages = getCurrentPages();
            if (pages.length > 1) wx.navigateBack();
            else wx.switchTab({ url: '/pages/mine/mine' });
          }, 600);
        } else {
          this.setData({ loading: false });
          app.toast((res && res.msg) || '登录失败，请重试');
        }
      }).catch(() => {
        // 后端不可用时的离线兜底演示登录
        const d = app.globalData.data || {};
        const u = d.user || { name: '演示用户', phone: '13800138000' };
        app.setUser({ name: u.name, phone: u.phone }, 'T-demo');
        app.toast('登录成功');
        setTimeout(() => {
          const pages = getCurrentPages();
          if (pages.length > 1) wx.navigateBack();
          else wx.switchTab({ url: '/pages/mine/mine' });
        }, 600);
      });
    };
    if (way === 'wx') {
      // 微信一键登录：wx.login 获取 code 后交给后端换取会话
      wx.login({
        success: (r) => finish(r.code),
        fail: () => finish('demo')
      });
    } else {
      finish('phone-demo');
    }
  },

  onWxLogin() { this.doLogin('wx'); },
  onPhoneLogin() { this.doLogin('phone'); },
  goAdmin() { wx.navigateTo({ url: '/pages/admin/admin' }); }
});
