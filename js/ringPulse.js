// 沿用圖鑑等級圓環的兩倍解析度座標，時間單位為秒。
function drawRingPulse(context, x, y, seconds) {
  const pulse = .5 + .5 * Math.sin(seconds * 3);
  context.fillStyle = `rgba(242,226,160,${.35 + .4 * pulse})`;
  context.beginPath();
  context.arc(x, y, 9 + pulse * 5, 0, 7);
  context.fill();
  context.fillStyle = "#F2E2A0";
  context.beginPath();
  context.arc(x, y, 5, 0, 7);
  context.fill();
}
