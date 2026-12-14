/* =========================================================
   休行｜噪點漣漪背景 grainRipple.js
   ---------------------------------------------------------
   效果：整個畫面鋪一層很淡的細顆粒。
         滑鼠經過時，游標附近的顆粒會亮起來；
         點一下，會從那裡擴散出一圈發亮的顆粒漣漪。

   用法（三步）：
   1. 把這個檔案放進遊戲資料夾
   2. 在 html 的 </body> 正上方加：
        <script src="grainRipple.js"></script>
   3. 想改顏色或強度，在那行下面加（可省略）：
        <script>
          GrainRipple.init({ accent: '#C9B8F0', strength: 1 });
        </script>

   程式裡也可以自己觸發漣漪（例如眨眼、過關的時候）：
        GrainRipple.wave(x, y, 1);   // x、y 是視窗座標（px），1 是強度 0~1

   不想要了：GrainRipple.destroy()
   暫停／繼續繪製：GrainRipple.stop() / GrainRipple.start()（xiuxing-frame 會自動呼叫）
   ========================================================= */
(function () {
  /* ============ ✎ 可以改的設定 ============ */
  const DEFAULTS = {
    ink: 'rgba(244,243,240,.12)', // 平常那層顆粒的顏色＋透明度（越小越淡）
    accent: '#C9B8F0',            // 亮起來的顆粒顏色（馬卡龍色）
    strength: 1,                  // 整體亮度倍率：0.5 更隱性、1.5 更明顯
    mouseRadius: 190,             // 游標光圈大小（px）
    mouseGlow: 0.3,               // 游標光圈亮度
    mouseIdle: 0.6,               // 滑鼠停下幾秒後光圈淡出（和 breathCursor 的 idleDelay 一致）
    waveGlow: 0.24,               // 點擊漣漪亮度
    waveSpeed: 480,               // 漣漪擴散速度（px / 秒）
    waveLife: 3.6,                // 漣漪持續秒數
    clickWave: true,              // 點擊要不要出漣漪
    density: [0.024, 0.11],       // 顆粒密度 [整體, 角落加密]
    zIndex: 0,                    // 放在畫面哪一層；遊戲內容要在它上面就保持 0，並讓內容 z-index > 0
    background: null,             // 要順便塗底色就填，例如 '#0a0a0b'；null＝透明，直接疊在你原本的背景上
  };
  /* ======================================== */

  let O, cvs, ctx, base, spark, fx, f, W, H, waves = [], mouse = null, lastMove = 0, ms = 0, raf, acc = [201, 184, 240];
  let pausedAt, pausedDuration = 0, resumeFrame = false, resizePending = false;
  const now = () => ((pausedAt ?? performance.now()) - pausedDuration) / 1000;
  const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };

  function grain(d0, d1) {
    const c = mk(), g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data;
    const bl = [{ x: W * 0.03, y: H * 0.98, r: Math.max(W, H) * 0.47 }, { x: W * 0.98, y: H * 0.04, r: Math.max(W, H) * 0.42 }];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = 0;
      for (const b of bl) { const dx = x - b.x, dy = y - b.y; v = Math.max(v, 1 - Math.sqrt(dx * dx + dy * dy) / b.r); }
      if (Math.random() < d0 + d1 * v * v) { const i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = 70 + Math.random() * 185; }
    }
    g.putImageData(img, 0, 0); return c;
  }
  function tint(src, col) { const c = mk(), g = c.getContext('2d'); g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, W, H); return c; }

  function build() {
    W = innerWidth; H = innerHeight; cvs.width = W; cvs.height = H;
    base = tint(grain(O.density[0], O.density[1]), O.ink);
    spark = grain(0.22, 0.16);
    fx = mk(); f = fx.getContext('2d');
  }

  const A = a => `rgba(${acc[0]},${acc[1]},${acc[2]},${a})`;
  function wave(x, y, s = 1) {
    if (!cvs || pausedAt !== undefined || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    waves.push({ x, y, s, t0: now() }); if (waves.length > 6) waves.shift();
  }

  function frame() {
    raf = requestAnimationFrame(frame);
    const t = now(), k = O.strength;
    waves = waves.filter(w => t - w.t0 < O.waveLife);
    ms += ((mouse && t - lastMove < O.mouseIdle ? 1 : 0) - ms) * 0.08;
    ctx.clearRect(0, 0, W, H);
    if (O.background) { ctx.fillStyle = O.background; ctx.fillRect(0, 0, W, H); }
    ctx.drawImage(base, 0, 0);
    if (!waves.length && ms < 0.01) return;
    f.globalCompositeOperation = 'source-over'; f.clearRect(0, 0, W, H);
    for (const w of waves) {
      const age = t - w.t0, R = age * O.waveSpeed, a = O.waveGlow * k * Math.min(1, w.s * Math.pow(1 - age / O.waveLife, 1.3)), o = R + 88;
      const g = f.createRadialGradient(w.x, w.y, Math.max(0, R - 88), w.x, w.y, o);
      g.addColorStop(0, A(0)); g.addColorStop(0.5, A(a)); g.addColorStop(1, A(0));
      f.fillStyle = g; f.fillRect(w.x - o, w.y - o, o * 2, o * 2);
    }
    if (mouse && ms > 0.01) {
      const r = O.mouseRadius, g = f.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, r);
      g.addColorStop(0, A(O.mouseGlow * k * ms)); g.addColorStop(1, A(0));
      f.fillStyle = g; f.fillRect(mouse.x - r, mouse.y - r, r * 2, r * 2);
    }
    f.globalCompositeOperation = 'destination-in'; f.drawImage(spark, 0, 0);
    ctx.drawImage(fx, 0, 0);
  }

  const onMove = e => {
    if (pausedAt !== undefined) return;
    if (!mouse || mouse.x !== e.clientX || mouse.y !== e.clientY) lastMove = now();   // 座標有變才算移動
    mouse = { x: e.clientX, y: e.clientY };
  };
  const onLeave = () => { mouse = null; };
  const onDown = e => { if (O.clickWave) wave(e.clientX, e.clientY, 1); };
  let rt;
  const onResize = () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (pausedAt !== undefined) resizePending = true;
      else build();
    }, 200);
  };

  function init(opts = {}) {
    destroy();
    O = Object.assign({}, DEFAULTS, opts);
    acc = hexRGB(O.accent);
    cvs = document.createElement('canvas');
    cvs.id = 'grain-ripple';
    Object.assign(cvs.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: String(O.zIndex) });
    document.body.prepend(cvs);
    ctx = cvs.getContext('2d');
    build();
    addEventListener('pointermove', onMove); document.addEventListener('pointerleave', onLeave);
    addEventListener('pointerdown', onDown); addEventListener('resize', onResize);
    frame();
  }
  function destroy() {
    if (!cvs) return;
    stop();
    clearTimeout(rt);
    pausedAt = undefined; pausedDuration = 0;
    resumeFrame = resizePending = false;
    waves = []; mouse = null; ms = 0;
    cvs.remove(); cvs = null;
    removeEventListener('pointermove', onMove); document.removeEventListener('pointerleave', onLeave);
    removeEventListener('pointerdown', onDown); removeEventListener('resize', onResize);
  }
  /* ↓ 新增（開始/結束畫面用）：遊戲進行中暫停繪製，省效能給鏡頭偵測 */
  function stop() { cancelAnimationFrame(raf); raf = 0; resumeFrame = false; }
  function start() {
    if (!cvs) return;
    if (pausedAt !== undefined) resumeFrame = true;
    else if (!raf) frame();
  }

  // 凍結當前畫格與漣漪時間，關閉視窗後恢復原本的繪製狀態。
  function setPaused(paused) {
    if (!cvs || paused === (pausedAt !== undefined)) return;
    if (paused) {
      const wasDrawing = !!raf;
      stop();
      resumeFrame = wasDrawing;
      pausedAt = performance.now();
      return;
    }
    pausedDuration += performance.now() - pausedAt;
    pausedAt = undefined;
    if (resumeFrame) {
      if (resizePending) build();
      resizePending = false;
      resumeFrame = false;
      start();
    }
  }
  function set(opts) { Object.assign(O, opts); if (opts.accent) acc = hexRGB(opts.accent); if (opts.ink || opts.density) build(); }

  window.GrainRipple = { init, wave, destroy, set, stop, start, setPaused };
  // 自動啟動；如果之後有呼叫 GrainRipple.init({...}) 會用新設定重來
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { if (!cvs) init(); });
  else init();
})();
