/*!
 * 休行 Breath Cursor — 呼吸馬卡龍光暈游標
 *
 * 用法（放在 </body> 前面）：
 *   <script src="breathCursor.js"></script>
 *
 * 想調整的話，在它前面先寫設定（都可以省略）：
 *   <script>
 *     window.BreathCursorConfig = {
 *       background: 'dark',   // 'dark' 深色底（光暈用 screen 疊加）/ 'light' 淺色底（用 multiply）
 *       size: 130,            // 光暈直徑 px
 *       hoverSize: 210,       // 停在按鈕、連結上時的光暈直徑
 *       breath: 4.8,          // 一次呼吸幾秒（吸 + 吐）
 *       colors: [[247,200,208],[207,198,240],[189,230,211],[246,235,168],[191,224,245]],
 *       colorSpeed: 2.6,      // 每幾秒換到下一個顏色
 *       idleDelay: 0.6,       // 滑鼠停下幾秒後整個游標消失（再移動就出現）
 *       hoverSelector: 'a, button, [role=button], input, select, textarea, label, .bc-hover',
 *     };
 *   </script>
 *
 * 之後也可以用 JS 控制：
 *   BreathCursor.setBackground('light');
 *   BreathCursor.destroy();     // 移除游標、恢復系統游標
 *
 * 只在視窗裡出現（共同規範 gameLayout 用）：
 *   <body data-dialog-breath-cursor>  平常是系統游標
 *   BreathCursor.setSurface(dialog);  打開視窗時，游標移進視窗裡（加上 .bc-surface）
 *   BreathCursor.setSurface();        關閉視窗後收起來，回到系統游標
 */
(() => {
  if (window.BreathCursor) return;
  if (matchMedia('(pointer: coarse)').matches) return;          // 觸控裝置不啟用

  const C = Object.assign({
    background: 'dark',
    size: 130,
    hoverSize: 210,
    breath: 4.8,
    colors: [[247,200,208],[207,198,240],[189,230,211],[246,235,168],[191,224,245]],
    colorSpeed: 2.6,
    idleDelay: 0.6,
    hoverSelector: 'a, button, [role=button], input, select, textarea, label, .bc-hover',
  }, window.BreathCursorConfig || {});

  /* ---------- 樣式 ---------- */
  const style = document.createElement('style');
  style.textContent = `
    html.bc-on, html.bc-on * { cursor: none !important; }
    .bc { position: fixed; left: 0; top: 0; pointer-events: none; z-index: 2147483647; will-change: transform; transition: opacity .3s; }
    .bc.out { opacity: 0; }
    .bc-halo { width: var(--bc-size); height: var(--bc-size); margin: calc(var(--bc-size) / -2) 0 0 calc(var(--bc-size) / -2); border-radius: 50%;
      background: radial-gradient(circle, rgb(var(--bc-rgb) / .72) 0%, rgb(var(--bc-rgb) / .28) 20%, rgb(var(--bc-rgb) / .07) 42%, transparent 66%);
      mix-blend-mode: var(--bc-blend, screen); filter: blur(4px);
      transition: width .5s cubic-bezier(.2,.8,.2,1), height .5s cubic-bezier(.2,.8,.2,1), margin .5s cubic-bezier(.2,.8,.2,1), opacity .3s; }
    .bc-halo::after { content: ""; position: absolute; inset: 38%; border-radius: 50%; background: radial-gradient(circle, rgb(var(--bc-rgb) / .75), transparent 70%); filter: blur(6px); }
    .bc-halo.down { opacity: .6; }
    .bc.idle { opacity: 0 !important; }
    .bc-core { width: 0; height: 0; mix-blend-mode: difference; color: #fff; }
    .bc-core svg { position: absolute; left: 0; top: 0; width: 30px; height: 30px; overflow: visible;
      transform: translate(-50%, -50%) rotate(var(--r, 0deg)) scale(var(--s, 1));
      transition: transform .6s cubic-bezier(.2,.8,.2,1); }
    .bc-core svg * { vector-effect: non-scaling-stroke; }
    .bc-core .ln { fill: none; stroke: currentColor; stroke-width: 1; }
    .bc-core .fl { fill: currentColor; }
    .bc-core .side { opacity: 0; transition: opacity .5s cubic-bezier(.2,.8,.2,1); }
    .bc-core .inner { transform-box: fill-box; transform-origin: center; }
    .bc-core.hover svg { --r: 45deg; --s: 1.2; }
    .bc-core.hover .side { opacity: 1; }
    .bc-core.down svg { --s: .78; }
  `;
  document.head.appendChild(style);

  /* ---------- 元素 ---------- */
  const make = (cls, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; document.body.appendChild(d); return d; };
  const halo = make('bc bc-halo out');
  const core = make('bc bc-core out', `
    <svg viewBox="0 0 30 30">
      <circle class="ln" cx="15" cy="15" r="12"/>
      <circle class="ln inner" cx="15" cy="15" r="5"/>
      <circle class="fl" cx="15" cy="3" r="1.3"/><circle class="fl" cx="15" cy="27" r="1.3"/>
      <circle class="fl side" cx="3" cy="15" r="1.3"/><circle class="fl side" cx="27" cy="15" r="1.3"/>
    </svg>`);
  const inner = core.querySelector('.inner');
  // body 有 data-dialog-breath-cursor：平常不顯示，等 setSurface(視窗) 才出現
  const dialogMode = !!(document.body && document.body.hasAttribute('data-dialog-breath-cursor'));
  let surface = null, active = !dialogMode;
  if (active) document.documentElement.classList.add('bc-on');
  function setSurface(el) {
    if (surface) surface.classList.remove('bc-surface');
    surface = el || null;
    if (surface) {
      surface.classList.add('bc-surface');
      surface.append(halo, core);          // 視窗在最上層，游標要放進視窗裡才看得到
    } else document.body.append(halo, core);
    active = !dialogMode || !!surface;
    document.documentElement.classList.toggle('bc-on', active);
  }

  function setBackground(bg) {
    C.background = bg;
    document.documentElement.style.setProperty('--bc-blend', bg === 'light' ? 'multiply' : 'screen');
  }
  setBackground(C.background);

  /* ---------- 滑鼠 ---------- */
  const m = { x: -999, y: -999 };
  let shown = false, hover = false, down = false, lastMove = -Infinity;
  const onMove = e => {
    // 座標真的有變才算移動（瀏覽器在畫面變動時可能補發原地的 pointermove）
    if (e.clientX !== m.x || e.clientY !== m.y) lastMove = performance.now();
    m.x = e.clientX; m.y = e.clientY; shown = true;
    hover = !!(e.target.closest && e.target.closest(C.hoverSelector));
  };
  const onDown = () => down = true, onUp = () => down = false, onLeave = () => shown = false;
  addEventListener('pointermove', onMove);
  addEventListener('pointerdown', onDown);
  addEventListener('pointerup', onUp);
  document.addEventListener('mouseleave', onLeave);

  /* ---------- 每一格：光暈和中心記號同步移動、一起呼吸 ---------- */
  let raf = 0;
  const t0 = performance.now();
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const t = Math.max(0, now - t0) / 1000;   // 第一格的時間戳可能比 t0 早一點

    // 顏色：在馬卡龍色之間慢慢流動
    const P = C.colors, f = (t / C.colorSpeed) % P.length, i = Math.floor(f), k = f - i;
    const e = k * k * (3 - 2 * k), a = P[i], b = P[(i + 1) % P.length];
    halo.style.setProperty('--bc-rgb', a.map((v, j) => Math.round(v + (b[j] - v) * e)).join(' '));
    halo.style.setProperty('--bc-size', (hover ? C.hoverSize : C.size) + 'px');

    // 呼吸：0＝吐完、1＝吸滿；內圈和光暈用同一個節奏
    const br = (1 - Math.cos(t / C.breath * Math.PI * 2)) / 2;
    inner.style.transform = `scale(${0.45 + 1.1 * br})`;
    const pos = `translate(${m.x}px, ${m.y}px)`;
    halo.style.transform = `${pos} scale(${0.93 + 0.14 * br})`;
    core.style.transform = pos;

    const idle = now - lastMove > C.idleDelay * 1000;
    for (const n of [halo, core]) {
      n.classList.toggle('idle', idle);
      n.classList.toggle('hover', hover);
      n.classList.toggle('down', down);
      n.classList.toggle('out', !shown || !active);
    }
  }
  raf = requestAnimationFrame(frame);

  window.BreathCursor = {
    config: C,
    setBackground,
    setSurface,
    destroy() {
      cancelAnimationFrame(raf);
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerdown', onDown);
      removeEventListener('pointerup', onUp);
      document.removeEventListener('mouseleave', onLeave);
      halo.remove(); core.remove(); style.remove();
      document.documentElement.classList.remove('bc-on');
      delete window.BreathCursor;
    },
  };
})();
