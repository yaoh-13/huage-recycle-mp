/** 计算水印铺排坐标（rpx），与网页端"华哥回收"水印一致（C-04） */
function buildWatermark() {
  let w = 375;
  let h = 667;
  try {
    const sys = wx.getSystemInfoSync();
    w = sys.windowWidth || w;
    h = sys.windowHeight || h;
  } catch (e) { /* ignore */ }
  const k = 750 / w; // px -> rpx
  const cols = Math.ceil(w / 110) + 2;
  const rows = Math.ceil(h / 100) + 2;
  const items = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      items.push({
        left: Math.round((c * 110 - 40) * k),
        top: Math.round((r * 100 - 40) * k)
      });
    }
  }
  return items;
}

module.exports = { buildWatermark };
