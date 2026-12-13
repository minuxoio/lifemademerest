// ── 假遊戲：三根蠟燭一根一根亮 ──
var c = document.getElementById('c'), x = c.getContext('2d'), raf = 0, t = 0;
function size() { c.width = innerWidth; c.height = innerHeight; }
size(); addEventListener('resize', size);
function draw() {
  raf = requestAnimationFrame(draw); t += 1 / 60;
  x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height);
  for (var i = 0; i < 3; i++) {
    var cx = c.width * (0.3 + i * 0.2), cy = c.height * 0.55;
    x.fillStyle = '#ddd'; x.fillRect(cx - 18, cy, 36, 160);
    var f = 1 + Math.sin(t * 8 + i) * 0.08;
    var g = x.createRadialGradient(cx, cy - 30, 0, cx, cy - 30, 90 * f);
    g.addColorStop(0, 'rgba(255,230,170,.9)'); g.addColorStop(1, 'rgba(255,200,120,0)');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy - 30, 90 * f, 0, 7); x.fill();
  }
}
function startGame() { draw(); /* 正式版：在這裡開鏡頭、開始偵測… */ }
function pauseGame()  { cancelAnimationFrame(raf); }
function resumeGame() { draw(); }

// ⑤ 啟動開始畫面（game 填這一關的 id，對照 xiuxingFrame.js 裡的 GAMES）
const previewGame = new URLSearchParams(location.search).get('game') || 'candle';
// 這兩個預覽保留原本的示意文案，正式頁沿用完整說明。
const previewIntro = ['eye', 'twist'].includes(previewGame)
  ? { ...XiuxingFrame.GAMES[previewGame], intro: '（文案待定）', steps: ['（文案待定）'], howto: ['（文案待定）'] }
  : undefined;
XiuxingFrame.init({
  game: previewGame,
  intro: previewIntro,
  onStart:  startGame,     // 按下「開始休行」
  onPause:  pauseGame,     // 按暫停（或 Esc）
  onResume: resumeGame,    // 按繼續
  onComplete: function () { cancelAnimationFrame(raf); document.getElementById('pass').style.display = 'none'; }
  // 結束休行：預設直接關閉視窗；查看圖鑑：預設打開 collection.html（都不用寫）
  // onSettings: function () { … 打開設定頁 … }
});

// ⑥ 過關時呼叫這一行
document.getElementById('pass').onclick = function () { XiuxingFrame.complete(); };
