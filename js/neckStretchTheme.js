// 依照 neckStretchConfig.js 的 theme 切換黑底 / 白底
document.documentElement.dataset.theme =
  (window.NECK_CONFIG && window.NECK_CONFIG.theme) || "dark";
