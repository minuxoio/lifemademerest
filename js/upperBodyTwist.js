// =====================================================
// 林中小徑｜休行 · 上半身轉體
// 猴子（玩家）走在茂密森林的小徑上。樹枝從哪一邊伸出來，就往那一邊轉身，
// 停住三秒讓那一段樹枝滑過去。最後走到深山的池塘，看到佛猴在瀑布下休行。
// =====================================================

// ---------- 圖片（換圖只要改這裡） ----------
const ART = {
  // 伸出來的樹枝：畫成「從畫面左邊伸過來」，tip = 尖端在圖上的位置（0～1）
  // 現在用的是森林背景裡那根深色樹枝（從 tunnel.svg 的 path-43 取出來的）
  branches: [{ src: "img/upperBodyTwist/branchDark.png", tip: [0.95, 0.54] }],
  // 葉子：樹叢、樹枝、飄落都會用到
  leaves: [
    "img/upperBodyTwist/leaf01.png",
    "img/upperBodyTwist/leaf02.png",
    "img/upperBodyTwist/leaf03.png",
    "img/upperBodyTwist/leaf04.png",
  ],
  petals: [], // 花瓣（還沒有圖，先用程式畫的）
  birdSit: "img/upperBodyTwist/birdSit.png",
  birdFly: [
    "img/upperBodyTwist/birdFly01.png",
    "img/upperBodyTwist/birdFly02.png",
  ],
  // 玩家猴子的背影：正背面 → 側轉的過渡畫面（js/makeTurnFrames.py 產生，換圖後重跑一次）
  // yaw 正（玩家往右轉）用 backTurnRight.svg 那一組（臉朝右）；yaw 負（往左轉）用 backTurnLeft.svg 那一組（臉朝左）
  // backTurnLeft.svg、backTurnRight.svg 是 js/makeSideSvgs.py 從 img/upperBodyTwist/backSideSrc.svg 產生的（一張原圖、一張左右翻）
  turnToLeft: (i) =>
    `img/upperBodyTwist/turn/turnR${String(i).padStart(2, "0")}.svg`,
  turnToRight: (i) =>
    `img/upperBodyTwist/turn/turnL${String(i).padStart(2, "0")}.svg`,
  turnFrames: 10, // 每一邊的張數（含正背面那張）
  // 結尾：瀑布下的佛猴、池塘裡的睡蓮葉
  buddha: "img/upperBodyTwist/monkeyBuddha.png",
  lilypad: "img/upperBodyTwist/lilypad.png",
  // 整張場景背景（1920×1080）：走路時的森林隧道、結尾的瀑布岩壁
  // 留空 "" 就改回程式畫的版本
  // tunnel.jpg 是 tunnel.svg 先算好的圖（svg 有 30MB，直接讀會很卡）；改了 svg 要重新輸出成 2560×1440 的 jpg
  // 走路的森林改成「背景＋一棵棵往前走的樹」，設定在 FW（img/upperBodyTwist/forest/）
  // waterfall2.webp：12/10 的新瀑布（js/svg_to_webp.py 從 Illustrator 的 svg 算出來）
  sceneWaterfall: "img/upperBodyTwist/waterfall2.webp",
};

// ---------- 參數（可調） ----------
// 一趟分兩半：前半是原本的慢速閃躲（停住 HOLD 秒），後半樹枝左右輪流、越來越快
const N_SLOW = 4; // 前半有幾段（請用偶數，左右才會一樣多）
const RAPID = {
  n: 8, // 後半有幾根樹枝（左右輪流）
  // 固定節奏：每一串隔一樣的秒數，左右輪流（from = to 就是固定拍子；想要越來越快就把 to 調小）
  from: 2.1, // 後半第一根到第二根隔幾秒
  to: 2.1, // 最後兩根隔幾秒
  lead: 2.5, // 進入後半後，第一串至少幾秒後到（隧道版還會再保證它從最遠的地方過來）
};
const N = N_SLOW + RAPID.n; // 一趟總共幾段
const T = 12; // 轉幾度算有轉到（越小越靈敏）
const GAIN = 1.4; // 轉身角度的放大倍率（越大越靈敏）
const HOLD = 3; // 每段樹枝要停住幾秒
const WARN = 1.8; // 看到樹枝到樹枝伸到身邊的秒數
const END_HOLD = 3.5; // 走到瀑布後，畫面至少停留幾秒才跳「休行成功」

// =====================================================
const $ = (s) => document.querySelector(s);
const cv = $("#stage");
let ctx = cv.getContext("2d");
const mainCtx = ctx;
const TAU = Math.PI * 2;
const css = getComputedStyle(document.documentElement);
const C = {};
["bg", "white", "peach", "mint", "butter", "sky", "lilac"].forEach(
  (k) => (C[k] = css.getPropertyValue("--" + k).trim()),
);
const FONT = css.getPropertyValue("--display").trim();
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const depth = (u) => (1 / (1 + 4 * (1 - u)) - 0.2) / 0.8; // 深度 u（0 遠、1 近）→ 畫面比例
// 用固定種子的亂數，讓同一個物件每格長得一樣
const rnd = (seed, i) => {
  const x = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// ---------- 圖片載入 ----------
function loadImg(src) {
  if (!src) return null;
  const im = new Image();
  im.src = src;
  return im;
}
const okImg = (im) => im && im.complete && im.naturalWidth > 0;
// 預先把灰色的圖調亮、加柔光，存成畫布（每格直接畫，比較順）
function bake(im, bright = 1.5, glow = "rgba(242,240,235,.3)", blur = 8) {
  if (!im) return im;
  const go = () => {
    const pad = 20 + blur,
      c = document.createElement("canvas");
    c.width = im.naturalWidth + pad * 2;
    c.height = im.naturalHeight + pad * 2;
    const g = c.getContext("2d");
    g.filter = `brightness(${bright}) grayscale(1) drop-shadow(0 0 ${Math.round(blur * 0.35)}px ${glow}) drop-shadow(0 0 ${blur}px ${glow})`;
    g.drawImage(im, pad, pad);
    im.baked = c;
    im.pad = pad;
  };
  if (im.complete && im.naturalWidth) go();
  else im.addEventListener("load", go);
  return im;
}
function drawImg(im, x, y, w, h) {
  if (im.baked) {
    const k = w / im.naturalWidth,
      p = im.pad * k;
    ctx.drawImage(im.baked, x - p, y - p, w + p * 2, h + p * 2);
  } else ctx.drawImage(im, x, y, w, h);
}
// 把圖轉成柔光顆粒：用原圖的形狀，填上黑白漸層、柔光高光、顆粒，外面一圈淡白光
function softImage(im) {
  if (!im) return im;
  const go = () => {
    const w = im.naturalWidth,
      h = im.naturalHeight;
    const m = document.createElement("canvas");
    m.width = w;
    m.height = h;
    const g = m.getContext("2d");
    g.drawImage(im, 0, 0);
    g.globalCompositeOperation = "source-in";
    const lg = g.createLinearGradient(0, 0, w, h);
    lg.addColorStop(0, "#CFCFCF");
    lg.addColorStop(0.5, "#7A7A7A");
    lg.addColorStop(1, "#2E2E2E");
    g.fillStyle = lg;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "source-atop";
    const rg = g.createRadialGradient(
      w * 0.3,
      h * 0.3,
      0,
      w * 0.3,
      h * 0.3,
      w * 0.5,
    );
    rg.addColorStop(0, "rgba(255,255,255,.4)");
    rg.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = rg;
    g.fillRect(0, 0, w, h);
    grainify(g, w, h, 50);
    const pad = 26,
      o = document.createElement("canvas");
    o.width = w + pad * 2;
    o.height = h + pad * 2;
    const og = o.getContext("2d");
    og.filter = "blur(1px) drop-shadow(0 0 12px rgba(255,255,255,.25))";
    og.drawImage(m, pad, pad);
    im.baked = o;
    im.pad = pad;
  };
  if (im.complete && im.naturalWidth) go();
  else im.addEventListener("load", go);
  return im;
}
function tintBake(im, col) {
  if (!im) return im;
  const go = () => {
    const w = im.naturalWidth,
      h = im.naturalHeight;
    const m = document.createElement("canvas");
    m.width = w;
    m.height = h;
    const g = m.getContext("2d");
    g.filter = "grayscale(1) brightness(2.1) contrast(.75)";
    g.drawImage(im, 0, 0);
    g.filter = "none";
    g.globalCompositeOperation = "multiply";
    g.fillStyle = col;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "destination-in";
    g.drawImage(im, 0, 0);
    const pad = 24,
      o = document.createElement("canvas");
    o.width = w + pad * 2;
    o.height = h + pad * 2;
    const og = o.getContext("2d");
    og.filter = `drop-shadow(0 0 10px ${rgba(col, 0.55)})`;
    og.drawImage(m, pad, pad);
    im.baked = o;
    im.pad = pad;
  };
  if (im.complete && im.naturalWidth) go();
  else im.addEventListener("load", go);
  return im;
}
const loadBranch = (a) => {
  const im = bake(loadImg(a.src), 1.15, "rgba(242,240,235,.22)", 6);
  if (im) im.tip = a.tip || [1, 0.5];
  return im;
};
const IMG = {
  branches: ART.branches.map(loadBranch),
  // 葉子：黑白本體＋馬卡龍色光暈（每張葉子固定一種顏色）
  // 葉子：本身是淡淡的馬卡龍色，外面一點點光暈（每張葉子固定一種顏色）
  leaves: ART.leaves.map((a, i) =>
    tintBake(loadImg(a), ["#BDE5D3", "#F7B8C8", "#D6CBF0", "#F7E5A0"][i % 4]),
  ),
  petals: ART.petals.map((a) => bake(loadImg(a))),
  birdSit: bake(loadImg(ART.birdSit), 1.5),
  birdFly: ART.birdFly.map((a) => bake(loadImg(a), 1.5)),
  buddha: loadImg(ART.buddha),
  lilypad: loadImg(ART.lilypad),
};
const pickFrom = (arr, seed) => {
  const ok = arr.filter(okImg);
  return ok.length ? ok[Math.floor(seed * ok.length) % ok.length] : null;
};

// ---------- 柔光顆粒的樹（黑白漸層＋顆粒＋柔光，開場時先畫好幾種） ----------
const SPR = { trees: [], bushes: [], rocks: [] };
function grainify(g, w, h, amt) {
  const d = g.getImageData(0, 0, w, h),
    px = d.data;
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue;
    const n = (Math.random() - 0.5) * amt;
    px[i] += n;
    px[i + 1] += n;
    px[i + 2] += n;
  }
  g.putImageData(d, 0, 0);
}
// shapes(g) 畫出剪影；之後填黑白漸層、加柔光高光與顆粒，邊緣帶一圈淡淡的白光
function softSprite(w, h, shapes, seed) {
  const m = document.createElement("canvas");
  m.width = w;
  m.height = h;
  const g = m.getContext("2d");
  g.fillStyle = "#fff";
  shapes(g);
  g.globalCompositeOperation = "source-in";
  const lg = g.createLinearGradient(w * 0.2, 0, w * 0.85, h);
  lg.addColorStop(0, "#7E7E7E");
  lg.addColorStop(0.35, "#363636");
  lg.addColorStop(1, "#0A0A0A");
  g.fillStyle = lg;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = "source-atop";
  const hx = w * (0.3 + rnd(seed, 1) * 0.15),
    hy = h * 0.2;
  const rg = g.createRadialGradient(hx, hy, 0, hx, hy, w * 0.45);
  rg.addColorStop(0, "rgba(255,255,255,.32)");
  rg.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = rg;
  g.fillRect(0, 0, w, h);
  grainify(g, w, h, 46);
  // 外面包一層柔邊與淡白光
  const pad = 24,
    o = document.createElement("canvas");
  o.width = w + pad * 2;
  o.height = h + pad * 2;
  const og = o.getContext("2d");
  og.filter = "blur(1px) drop-shadow(0 0 12px rgba(255,255,255,.12))";
  og.drawImage(m, pad, pad);
  o.pad = pad;
  o.w = w;
  o.h = h;
  return o;
}
function buildSprites() {
  for (let i = 0; i < 6; i++) {
    const w = 300,
      h = 460,
      sd = i + 1;
    SPR.trees.push(
      softSprite(
        w,
        h,
        (g) => {
          // 樹幹
          g.beginPath();
          g.moveTo(w * 0.46, h);
          g.lineTo(w * 0.48, h * 0.45);
          g.lineTo(w * 0.52, h * 0.45);
          g.lineTo(w * 0.54, h);
          g.closePath();
          g.fill();
          // 樹冠：幾個上下拉長的橢圓
          const n = 4 + (i % 3);
          for (let k = 0; k < n; k++) {
            const cx = w * (0.5 + (rnd(sd, k) - 0.5) * 0.42),
              cy = h * (0.2 + rnd(sd, k + 9) * 0.3),
              r = w * (0.18 + rnd(sd, k + 3) * 0.12);
            g.beginPath();
            g.ellipse(cx, cy, r, r * 1.25, 0, 0, TAU);
            g.fill();
          }
        },
        sd,
      ),
    );
  }
  for (let i = 0; i < 8; i++) {
    const w = 320,
      h = i < 4 ? 190 : 280,
      sd = i + 20; // 後四種是比較高的樹叢
    SPR.bushes.push(
      softSprite(
        w,
        h,
        (g) => {
          const n = 6;
          for (let k = 0; k < n; k++) {
            const cx = w * (0.15 + (k / (n - 1)) * 0.7),
              r = w * (0.1 + rnd(sd, k) * 0.09),
              up = (1 - Math.abs(k / (n - 1) - 0.5) * 1.6) * h * 0.35;
            g.beginPath();
            g.ellipse(
              cx,
              h - r * 0.8 - up * rnd(sd, k + 5),
              r,
              r * 1.1,
              0,
              0,
              TAU,
            );
            g.fill();
          }
          g.beginPath();
          g.ellipse(w / 2, h, w * 0.42, h * 0.35, 0, Math.PI, TAU);
          g.fill();
        },
        sd,
      ),
    );
  }
  // 結尾的石頭
  for (let i = 0; i < 5; i++) {
    const w = 260,
      h = 190,
      sd = i + 40;
    SPR.rocks.push(
      softSprite(
        w,
        h,
        (g) => {
          g.beginPath();
          for (let k = 0; k < 10; k++) {
            const ang = (k / 10) * TAU,
              rad = 0.42 + rnd(sd, k) * 0.08;
            const px = w / 2 + Math.cos(ang) * w * rad,
              py = h * 0.55 + Math.sin(ang) * h * rad * 0.95;
            k ? g.lineTo(px, py) : g.moveTo(px, py);
          }
          g.closePath();
          g.fill();
        },
        sd,
      ),
    );
  }
}
buildSprites();

// ---------- 葉子隧道（像照片裡那種：兩邊和上方都是密密的葉子，中間一個拱形開口） ----------
const HOLE = { w: 0.38, h: 0.66 }; // 拱形開口佔圖的比例
const TUN = { rings: [], wall: null, frame: null };
function leafShape(g, x, y, L, ang) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.beginPath();
  g.moveTo(-L / 2, 0);
  g.bezierCurveTo(-L * 0.2, -L * 0.3, L * 0.25, -L * 0.28, L / 2, 0);
  g.bezierCurveTo(L * 0.25, L * 0.28, -L * 0.2, L * 0.3, -L / 2, 0);
  g.restore();
}
// 用很多片葉子蓋滿一張圖。dist(x,y)：離「開口」多遠（負數 = 在開口裡，不畫）；越靠近開口越亮
function makeLeafy(w, h, dist, count, reach) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  for (let i = 0; i < count; i++) {
    const x = Math.random() * w,
      y = Math.random() * h,
      d = dist(x, y);
    if (d < -8) continue;
    const t = clamp01(d / reach);
    const L = lerp(18, 40, t) * (0.7 + Math.random() * 0.7);
    let v = lerp(128, 20, Math.pow(t, 0.5)) + (Math.random() - 0.5) * 30;
    if (Math.random() < 0.02) v += 55; // 偶爾一片被陽光照到
    v = Math.max(8, Math.min(225, v)) | 0;
    g.fillStyle = `rgb(${v},${v},${v})`;
    leafShape(g, x, y, L, Math.random() * TAU);
    g.fill();
  }
  grainify(g, w, h, 36);
  // 柔一點
  const o = document.createElement("canvas");
  o.width = w;
  o.height = h;
  const og = o.getContext("2d");
  og.filter = "blur(.7px)";
  og.drawImage(c, 0, 0);
  return o;
}
function darkCopy(src, b) {
  const o = document.createElement("canvas");
  o.width = src.width;
  o.height = src.height;
  const og = o.getContext("2d");
  og.filter = `brightness(${b})`;
  og.drawImage(src, 0, 0);
  return o;
}
function buildTunnel() {
  const w = 900,
    h = 600,
    r = (w * HOLE.w) / 2,
    cx = w / 2,
    cy = h - h * HOLE.h + r;
  const arch = (x, y) =>
    y > cy ? Math.abs(x - cx) - r : Math.hypot(x - cx, y - cy) - r;
  for (let i = 0; i < 4; i++) {
    // 先鋪一層深色底，再挖開口，最後蓋上葉子（開口邊緣的葉子會參差地伸進來）
    const base = makeLeafy(w, h, arch, 9000, w * 0.32);
    // 牆腳往下淡出，不會在地上留下一條直線
    const bg = base.getContext("2d");
    bg.globalCompositeOperation = "destination-in";
    const fg = bg.createLinearGradient(0, h * 0.82, 0, h);
    fg.addColorStop(0, "rgba(0,0,0,1)");
    fg.addColorStop(1, "rgba(0,0,0,0)");
    bg.fillStyle = fg;
    bg.fillRect(0, 0, w, h);
    TUN.rings.push([darkCopy(base, 0.3), darkCopy(base, 0.6), base]);
  }
  // 結尾：池塘後面的一整片葉牆、畫面四周的葉框
  TUN.wall = makeLeafy(
    1200,
    360,
    (x, y) => 400 - y * 0.9 + Math.abs(x - 600) * 0.25,
    7000,
    380,
  );
  {
    const wg = TUN.wall.getContext("2d");
    wg.globalCompositeOperation = "destination-in";
    const eg = wg.createLinearGradient(0, 0, 0, 360);
    eg.addColorStop(0, "rgba(0,0,0,0)");
    eg.addColorStop(0.3, "rgba(0,0,0,1)");
    eg.addColorStop(0.8, "rgba(0,0,0,1)");
    eg.addColorStop(1, "rgba(0,0,0,0)");
    wg.fillStyle = eg;
    wg.fillRect(0, 0, 1200, 360);
    const sg = wg.createLinearGradient(0, 0, 1200, 0);
    sg.addColorStop(0, "rgba(0,0,0,0)");
    sg.addColorStop(0.12, "rgba(0,0,0,1)");
    sg.addColorStop(0.88, "rgba(0,0,0,1)");
    sg.addColorStop(1, "rgba(0,0,0,0)");
    wg.fillStyle = sg;
    wg.fillRect(0, 0, 1200, 360);
  }
  const fw = 1200,
    fh = 800;
  const oval = (x, y) =>
    Math.hypot((x - fw / 2) / (fw * 0.46), (y - fh * 0.5) / (fh * 0.5)) * 300 -
    300;
  TUN.frame = makeLeafy(fw, fh, oval, 6500, 260);
}
buildTunnel();

// ---------- 場景背景圖（ART.sceneTunnel / ART.sceneWaterfall） ----------
// 載入後先畫進一張畫布，之後每一格只貼這張畫布，不會每次重算 SVG
const SCENE = { tunnel: null, waterfall: null };
function loadScene(key, src) {
  if (!src) return;
  const im = new Image();
  im.onload = () => {
    const c = document.createElement("canvas");
    c.width = 2560; // 1920×1080 的 4/3 倍，放大一點也不會糊
    c.height = 1440;
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    SCENE[key] = c;
  };
  im.onerror = () =>
    console.warn("[林中小徑] 找不到場景圖：" + src + "，先用程式畫的版本");
  im.src = src;
}
loadScene("waterfall", ART.sceneWaterfall);
// 讓 16:9 的圖蓋滿整個畫面（多出來的部分裁掉），回傳圖在畫面上的位置與大小
function coverRect(zoom = 1, fx = 0.5, fy = 0.5) {
  const k = Math.max(W / 1920, H / 1080) * zoom,
    w = 1920 * k,
    h = 1080 * k;
  return { x: (W - w) * fx, y: (H - h) * fy, w, h };
}
// =====================================================
// 會往前走的森林（全部放在同一個 3D 空間裡）
// 出口、小徑、地上的光影、樹、樹枝都用同一套遠近換算，所以會一起動，不會像貼在後面的背景。
// 出口是放在很遠的地方的一個洞口：一開始很小，越走越近，越接近放大得越快（真的走近的感覺）。
// 為了不暈：走得慢、畫面不晃、樹不搖，停住閃樹枝時再放慢。
// =====================================================
const FW = {
  sky: "img/upperBodyTwist/forest/sky.jpg", // 只有深色底和上方葉子的背景（tunnel.svg 只留 rect-1 和 Layer_2）
  exit: "img/upperBodyTwist/forest/exit.png", // 出口洞口（tunnel.svg 的 path-3、path-44、polygon-4、polygon-5 疊起來）
  exitFloor: [0.495, 0.903], // 出口圖上「地面中間」的位置
  exitHole: 0.317, // 出口開口半寬佔出口圖寬的比例
  horizon: 0.44, // 地平線在畫面高度的哪裡（出口在猴子頭的上方，不會被擋住）
  pathHalf: 0.15, // 小徑在畫面最下面的半寬（佔畫面寬）
  lane: 0.4, // 樹在猴子旁邊時，離畫面中間多遠（佔畫面寬）
  treeH: 1.6, // 樹在猴子旁邊時的高度（畫面高的幾倍）
  zHit: 1.15, // 猴子站的深度：樹枝尖端在這裡掃過肩膀
  zVis: 4.3, // 樹從多遠的地方開始從暗處浮現
  gap: 0.9, // 同一邊兩棵樹的間距
  speed: 1.65, // 走路速度（深度單位／秒）
  holdSpeed: 0.7, // 停住閃藤蔓時，速度剩幾成
  exitFrom: 14, // 出口一開始在多遠
  exitTo: 2.4, // 走完四段樹枝時出口在多遠（之後走到盡頭再一口氣進去）
  perRound: 2.8, // 前半每一段樹枝大約走多遠（拿來估算出口靠近的速度）
  fog: "#8e8e8e", // 遠方的霧色
};
const TREE_ART = [
  { src: "img/upperBodyTwist/forest/treeL1.png", trunk: 0.24 },
  { src: "img/upperBodyTwist/forest/treeL2.png", trunk: 0.17 },
  { src: "img/upperBodyTwist/forest/treeR1.png", trunk: 0.76 },
];
const BRANCH_ROOT = [0.04, 0.34],
  BRANCH_TIP = [0.95, 0.54];
const TREE_SETS = {
  "-1": [
    { i: 0, flip: false },
    { i: 1, flip: false },
    { i: 2, flip: true },
  ],
  1: [
    { i: 2, flip: false },
    { i: 0, flip: true },
    { i: 1, flip: true },
  ],
};
function canvasOf(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
// fadeRoot：樹枝根部（圖的左邊）淡出的比例。隧道版沒有樹幹可以藏根部，所以讓它從牆裡慢慢長出來
function prepSprite(im, maxH, glow, fadeRoot = 0) {
  const go = () => {
    const h = Math.min(maxH, im.naturalHeight),
      w = Math.round((im.naturalWidth * h) / im.naturalHeight),
      pad = glow ? 12 : 0;
    const c = canvasOf(w + pad * 2, h + pad * 2),
      g = c.getContext("2d");
    if (glow) g.filter = `drop-shadow(0 0 5px ${glow})`;
    g.drawImage(im, pad, pad, w, h);
    const f = canvasOf(w + pad * 2, h + pad * 2),
      fg = f.getContext("2d");
    fg.drawImage(im, pad, pad, w, h);
    fg.globalCompositeOperation = "source-in";
    fg.fillStyle = FW.fog;
    fg.fillRect(0, 0, f.width, f.height);
    if (fadeRoot > 0)
      [g, fg].forEach((x) => {
        x.filter = "none";
        x.globalCompositeOperation = "destination-in";
        const lg = x.createLinearGradient(pad, 0, pad + w * fadeRoot, 0);
        lg.addColorStop(0, "rgba(0,0,0,0)");
        lg.addColorStop(1, "rgba(0,0,0,1)");
        x.fillStyle = lg;
        x.fillRect(0, 0, c.width, c.height);
      });
    im.spr = c;
    im.fogSpr = f;
    im.padK = pad / w;
  };
  if (im.complete && im.naturalWidth) go();
  else im.addEventListener("load", go);
  return im;
}
// =====================================================
// 隧道版背景：同一張隧道圖疊好幾段（巢狀），一起慢慢放大（測試頁：tunnelTest.html）
// 前面幾段是挖了洞的樹叢版，最裡面那段在走完時換成原圖，走進去就到盡頭。
// 樹還在（看不到），只用來決定樹枝什麼時候、從哪一邊伸出來，所以遊戲節奏完全不變。
// 圖是 js/make_tunnel_layers.py 從三張 svg 算出來的；on: false 就改回原本的森林
// =====================================================
const TUN2 = {
  on: true,
  layer: "img/upperBodyTwist/tunnel2/layer.webp", // 挖洞的樹叢版
  end: "img/upperBodyTwist/tunnel2/end.webp", // 原圖：最裡面那段，一路慢慢靠近，最後走進去
  vine: "img/upperBodyTwist/tunnel2/vine_long.png", // 要閃的藤蔓（從藤蔓圖切出來的長的那根）
  vineMid: "img/upperBodyTwist/tunnel2/vine_mid.png", // 短一點的那根（藤蔓簾外側會混著用）
  vineBranch: "img/upperBodyTwist/tunnel2/vine_branch.png", // 藤蔓簾掛在這根樹枝上（從隧道牆伸出來）
  // 隧道牆上的裝飾（樹枝、小枝、捲捲的藤；垂下來的藤蔓已經拿掉）：畫得淡淡的，不搶要閃的藤蔓
  decor: "img/upperBodyTwist/tunnel2/decor.webp",
  decorA: 0.45, // 裝飾的濃淡（要閃的藤蔓是全黑＋光暈）
  decorAt: 0.35, // 大約幾成的段沒有裝飾
  vp: [992, 670], // 隧道盡頭在 1920×1080 圖上的位置（畫面上對齊 FW.horizon，猴子頭的上方）
  k: 0.45, // 後一段是前一段的幾倍大（要配合 make_tunnel_layers.py 的洞）
  nextLead: 2.8, // 停完之後幾秒，下一段（另一邊）的藤蔓到肩膀（轉回來、看到提示、再轉過去的時間；鏡頭偵測也會慢一點）
  vineFar: 6, // 藤蔓從多遠的地方開始浮現（原本森林版是 4.3；越大越早看到，但每段等比較久）
  zStar: 4, // 隧道放大的快慢：走 zStar 的距離放大 e 倍（越大越慢、越不暈）
  // 每段的深淺：有的段暗一點、有的亮一點，比較不會像同一張圖一直重複
  dark: 0.35, // 大約幾成的段比較暗
  light: 0.3, // 大約幾成的段比較亮
  // 遠處的霧：越遠越淡，中間不會變成一圈圈對比很強的漩渦
  fog: "#5e5e5c",
  fogA: 0.16, // 每往遠一段疊多少霧
  // 盡頭（原圖）跟著遊戲進度慢慢靠近：
  endId: 18, // 原圖一開始在第幾段（越大一開始越遠，隧道前進也越快）
  endNear: 0.55, // 最後一根藤蔓過去時，原圖已經放大到多少（1 = 滿版）
  endOut: 1.5, // 走出去時放大到多少（再大就是走進盡頭的洞裡）
  // 估算每一段大約會走多遠（用來分配「盡頭靠近」的進度）：前半每段、後半每根
  wSlow: 7.5,
  wRapid: 2.1,
  sMax: 5, // 一段放大到幾倍就拿掉（洞已經比畫面大）
  sMin: 0.004, // 小於這個就不畫
};
// 讀圖，順便做幾張縮小版（畫很小的時候用小張的，不會閃爍、也比較快）
function loadMip(src) {
  const o = { levels: null };
  const im = new Image();
  im.onload = () => {
    const lv = [im];
    let w = im.naturalWidth,
      h = im.naturalHeight,
      prev = im;
    while (w > 300) {
      w = Math.round(w / 2);
      h = Math.round(h / 2);
      const c = canvasOf(w, h),
        g = c.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(prev, 0, 0, w, h);
      lv.push(c);
      prev = c;
    }
    o.levels = lv;
  };
  im.onerror = () => console.warn("[林中小徑] 找不到隧道圖：" + src);
  im.src = src;
  return o;
}
const TZ = TUN2.on
  ? {
      layer: loadMip(TUN2.layer),
      end: loadMip(TUN2.end),
      decor: loadMip(TUN2.decor),
      L: 0,
      endId: TUN2.endId,
      arriveFrom: null,
      lastDone: 0,
      lastTravel: 0,
    }
  : null;
const FIMG = {
  sky: TUN2.on ? null : loadImg(FW.sky),
  exit: TUN2.on ? null : loadImg(FW.exit),
  trees: TREE_ART.map((a) => (TUN2.on ? {} : prepSprite(loadImg(a.src), 1100))),
  branch: TUN2.on
    ? {}
    : prepSprite(loadImg(ART.branches[0].src), 700, "rgba(242,240,235,.22)"),
  vine: TUN2.on
    ? prepSprite(loadImg(TUN2.vine), 900, "rgba(242,240,235,.25)")
    : {},
  vineMid: TUN2.on
    ? prepSprite(loadImg(TUN2.vineMid), 600, "rgba(242,240,235,.25)")
    : {},
  vineBranch: TUN2.on
    ? prepSprite(loadImg(TUN2.vineBranch), 410, "rgba(242,240,235,.25)")
    : {},
};
// 走到盡頭要幾秒（越長越慢、越平靜）；白光在最後 1.6 秒蓋上來
const ARRIVE = TUN2.on ? 3.2 : 2.6; // 最後走進盡頭的秒數
// 預先畫好的小圖：光斑、樹影、從出口灑下來的光
const SPOT = (() => {
  const c = canvasOf(64, 64),
    g = c.getContext("2d"),
    rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, "rgba(255,252,240,1)");
  rg.addColorStop(0.45, "rgba(255,252,240,.5)");
  rg.addColorStop(1, "rgba(255,252,240,0)");
  g.fillStyle = rg;
  g.fillRect(0, 0, 64, 64);
  return c;
})();
// 樹影：上下、左右都是柔邊
const BAND = (() => {
  const c = canvasOf(128, 64),
    g = c.getContext("2d"),
    lg = g.createLinearGradient(0, 0, 0, 64);
  lg.addColorStop(0, "rgba(0,0,0,0)");
  lg.addColorStop(0.5, "rgba(0,0,0,1)");
  lg.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = lg;
  g.fillRect(0, 0, 128, 64);
  g.globalCompositeOperation = "destination-in";
  const hg = g.createLinearGradient(0, 0, 128, 0);
  hg.addColorStop(0, "rgba(0,0,0,0)");
  hg.addColorStop(0.3, "rgba(0,0,0,1)");
  hg.addColorStop(0.7, "rgba(0,0,0,1)");
  hg.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = hg;
  g.fillRect(0, 0, 128, 64);
  return c;
})();
const RAYS = (() => {
  const c = canvasOf(512, 512),
    g = c.getContext("2d");
  [-0.55, -0.2, 0.15, 0.5].forEach((o, i) => {
    const lg = g.createLinearGradient(0, 0, 0, 512);
    lg.addColorStop(0, "rgba(255,252,240,.16)");
    lg.addColorStop(1, "rgba(255,252,240,0)");
    g.fillStyle = lg;
    g.beginPath();
    g.moveTo(256 + o * 40 - 5, 0);
    g.lineTo(256 + o * 40 + 5, 0);
    g.lineTo(256 + o * 300 + 30 + i * 4, 512);
    g.lineTo(256 + o * 300 - 30 - i * 4, 512);
    g.closePath();
    g.fill();
  });
  return c;
})();

// 一趟大約要走多遠（前半每段 perRound，後半照樹枝間隔算），拿來估算出口靠近的速度
const TRIP_DIST = () =>
  FW.perRound * N_SLOW +
  (RAPID.lead + ((RAPID.from + RAPID.to) / 2) * (RAPID.n - 1)) * FW.speed;
const FOREST = {
  trees: [],
  spots: [],
  travel: 0,
  D: FW.exitFrom,
  next: { "-1": 0, 1: 0 },
  pending: [],
  ready: false,
};
let VP = { x: 0, y: 0 },
  FOC = 1;
const proj = (X, Y, z) => ({
  x: VP.x + (X * FOC) / z,
  y: VP.y + (Y * FOC) / z,
});
const laneX = () => (FW.lane * W * FW.zHit) / FOC;
const pathX = () => (FW.pathHalf * W * FW.zHit) / FOC;
// 比出口遠的地方不長樹；隧道版沒有那個出口，藤蔓從 TUN2.vineFar 那麼遠就出現
const treeFar = () =>
  TUN2.on ? TUN2.vineFar : Math.min(FW.zVis, FOREST.D - 0.3);
function forestView() {
  VP = { x: W / 2, y: H * FW.horizon };
  FOC = (H - VP.y) * FW.zHit; // 猴子站的地方剛好是畫面最下緣
}
function newTree(side, z) {
  const set = TREE_SETS[side],
    pick = set[Math.floor(Math.random() * set.length)];
  const t = {
    side,
    z,
    X: side * laneX() * (1 + Math.random() * 0.3),
    art: pick.i,
    flip: pick.flip,
    seed: Math.random(),
    br: null,
  };
  // 這一邊有在等著長藤蔓的一組（目前這一段，或隧道版預先準備的下一段）
  const p = FOREST.pending.find((g) => g.side === side && g.left > 0);
  if (p) {
    t.br = {
      seed: Math.random(),
      hit: false,
      passed: false,
      main: p.left === p.total,
    };
    t.grp = p;
    p.left--;
    if (t.br.main) {
      p.main = t;
      if (p === G.grp) G.mainTree = t;
    }
    p.cluster.push(t);
    if (p.left <= 0) FOREST.pending = FOREST.pending.filter((g) => g !== p);
  }
  return t;
}
// 一段的藤蔓：第一串掃過肩膀時開始停住，後面幾串在停住的三秒裡一串串滑過（最多 3 串，太多會擠）
function makeGroup(side) {
  const n = Math.min(
    3,
    Math.max(2, Math.ceil((HOLD * FW.speed * FW.holdSpeed) / FW.gap)),
  );
  const g = { side, total: n, left: n, cluster: [], main: null };
  FOREST.pending.push(g);
  if (TUN2.on) {
    // 隧道版：整組馬上排好。第一串在最遠處，後面幾串的間距算成「停住的 HOLD 秒剛好一串串滑完」，
    // 最後一串在停滿時掃過肩膀：停住的期間一直看得到藤蔓經過，不會東西過完了還要撐著
    const gap = (HOLD * FW.speed * FW.holdSpeed) / Math.max(1, n - 1),
      far = treeFar();
    for (let i = 0; i < n; i++) FOREST.trees.push(newTree(side, far + i * gap));
  }
  return g;
}
// 隧道版的連續節奏：一開始停住，另一邊的下一段藤蔓就從遠處過來，
// 停完轉回來時它也差不多到了，左、右、左、右接在一起，中間不會空等
function prepNext() {
  if (!TUN2.on || G.nextGrp || G.round >= N_SLOW) return;
  G.nextGrp = makeGroup(G.seq[G.round]);
}
// 後半：每根樹枝在排好的距離長出一棵帶樹枝的樹（左右輪流，間隔越來越短）
function spawnRapid(far) {
  for (const b of G.plan) {
    if (b.tree) continue;
    const z = FW.zHit + (b.T - FOREST.travel);
    if (z > far) break; // 後面的都還更遠
    const t = newTree(b.side, Math.max(z, FW.zHit + 0.2));
    t.br = {
      seed: Math.random(),
      hit: false,
      passed: false,
      main: true,
      born: S.time,
      rapid: b,
    };
    b.tree = t;
    // 同一邊剛浮現、會跟它疊在一起的普通樹讓開
    FOREST.trees = FOREST.trees.filter(
      (o) =>
        o.side !== b.side ||
        o.br ||
        o.z < far - 0.5 ||
        Math.abs(o.z - t.z) > 0.45,
    );
    FOREST.trees.push(t);
    if (t.z > far - 0.1) FOREST.next[b.side] = 0;
  }
}
function newSpot(z) {
  return {
    z,
    X: (Math.random() * 2 - 1) * pathX() * 1.05,
    r: 0.06 + Math.random() * 0.12,
    a: 0.3 + Math.random() * 0.35,
    ph: Math.random() * 6,
  };
}
function initForest() {
  forestView();
  FOREST.trees = [];
  for (const side of [-1, 1]) {
    for (let z = FW.zVis - (side > 0 ? FW.gap / 2 : 0); z > 0.6; z -= FW.gap)
      FOREST.trees.push(newTree(side, z));
    FOREST.next[side] = 0;
  }
  FOREST.spots = Array.from({ length: 40 }, () =>
    newSpot(0.8 + Math.random() * 8),
  );
  FOREST.ready = true;
}
function updateForest(dt) {
  forestView();
  if (!FOREST.ready) initForest();
  const v = FW.speed * S.speed * (REDUCED ? 0.4 : 1) * dt;
  FOREST.travel += v;
  if (TZ) updateTunnelZoom(v, dt);
  // 出口：跟著走路的距離慢慢靠近；走到盡頭時一口氣走進去
  if (G.phase === "arrive" || G.phase === "ending")
    FOREST.D += (0.7 - FOREST.D) * Math.min(1, dt * 1.6);
  else if (G.phase !== "boot" && G.phase !== "calib") {
    // 進度：每走一步都往前一點，但不會跑在遊戲前面（第 k 段還沒過，就停在第 k 段的位置之前）
    const done = G.results.length,
      cap = Math.min(1, (done + (G.phase === "dodge" ? 0.95 : 0.8)) / N);
    FOREST.P = Math.min(cap, (FOREST.P || 0) + v / TRIP_DIST());
    if (done >= N) FOREST.P = Math.min(1, FOREST.P + dt * 0.2);
    FOREST.D = lerp(FW.exitFrom, FW.exitTo, FOREST.P);
  }
  FOREST.trees.forEach((t) => {
    const before = t.z;
    t.z -= v;
    if (t.br && !t.br.passed && before > FW.zHit && t.z <= FW.zHit) {
      t.br.passed = true;
      branchPassed(t);
    }
  });
  FOREST.trees = FOREST.trees.filter(
    (t) => t.z > 0.45 && (TUN2.on || t.z < FOREST.D),
  );
  const far = treeFar();
  if (G.plan) spawnRapid(far);
  if (G.phase !== "arrive" && G.phase !== "ending")
    for (const side of [-1, 1]) {
      FOREST.next[side] += v;
      if (FOREST.next[side] >= FW.gap) {
        FOREST.next[side] -= FW.gap;
        if (far > 1.5) FOREST.trees.push(newTree(side, far));
      }
    }
  FOREST.spots.forEach((s, i) => {
    s.z -= v;
    if (s.z < 0.75 || s.z > FOREST.D)
      FOREST.spots[i] = newSpot(Math.min(FOREST.D, 9) - Math.random() * 0.5);
  });
}
function drawForest() {
  if (TZ) {
    ctx.fillStyle = "#050505";
    ctx.fillRect(0, 0, W, H);
    drawTunnelZoom();
    if (!FOREST.ready) return;
    // 只畫要閃的藤蔓（樹看不到，只用來決定藤蔓什麼時候、從哪一邊過來）
    const far = treeFar();
    FOREST.trees
      .filter((t) => t.br)
      .sort((a, b) => b.z - a.z)
      .forEach((t) => drawTreeVine(t, far));
    return;
  }
  // 天空（深色底＋上方葉子）
  ctx.fillStyle = "#050505";
  ctx.fillRect(0, 0, W, H);
  if (okImg(FIMG.sky)) {
    const r = coverRect(1, 0.5, 0.5);
    ctx.drawImage(FIMG.sky, r.x, r.y, r.w, r.h);
  }
  if (!FOREST.ready) return;
  const D = FOREST.D,
    xp = pathX(),
    tr = FOREST.travel;
  // 地面
  const gy = VP.y;
  const gg = ctx.createLinearGradient(0, gy - H * 0.04, 0, H);
  gg.addColorStop(0, "rgba(13,13,13,0)"); // 地平線柔柔地融進暗處，不會有一條硬邊
  gg.addColorStop(0.18, "rgba(13,13,13,.85)");
  gg.addColorStop(1, "#151515");
  ctx.fillStyle = gg;
  ctx.fillRect(0, gy - H * 0.04, W, H - gy + H * 0.04);
  // 出口（畫在地面上、小徑後面）
  drawExitHole(D);
  // 小徑：從腳下一路通到出口，邊緣的凹凸跟著走路往後退
  const edge = (side, z) =>
    side *
    xp *
    (1 +
      0.12 * Math.sin((z + tr) * 2.3 + side) +
      0.06 * Math.sin((z + tr) * 5.1));
  const pathPoly = (k) => {
    ctx.beginPath();
    const n = 28;
    for (let i = 0; i <= n; i++) {
      const z = 1 / lerp(1 / 0.6, 1 / D, i / n);
      const p = proj(edge(-1, z) * k, 1, z);
      i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
    }
    for (let i = n; i >= 0; i--) {
      const z = 1 / lerp(1 / 0.6, 1 / D, i / n);
      const p = proj(edge(1, z) * k, 1, z);
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
  };
  const fy = proj(0, 1, D).y;
  const pg = ctx.createLinearGradient(0, fy, 0, H);
  pg.addColorStop(0, "#8a8a86");
  pg.addColorStop(Math.min(0.9, 0.12 + 2 / D), "#4a4a48");
  pg.addColorStop(1, "#2f2f2e");
  ctx.fillStyle = pg;
  ctx.globalAlpha = 0.35;
  pathPoly(1.12); // 外面一圈淡的，邊緣看起來比較柔
  ctx.fill();
  ctx.globalAlpha = 1;
  pathPoly(1);
  ctx.fill();
  // 出口的光灑在小徑上
  glowDot(VP.x, fy, ((W * 0.4 * 6) / Math.max(D, 1.2)) * 0.35, C.white, 0.18);
  // 樹影：每一對樹在路上投下一條橫的影子
  FOREST.trees.forEach((t) => {
    if (t.side > 0) return;
    const y0 = proj(0, 1, t.z + 0.3).y,
      y1 = proj(0, 1, t.z).y,
      bw = (xp * 3 * FOC) / t.z; // 影子只落在小徑附近
    ctx.globalAlpha = 0.5 * smooth(treeFar(), treeFar() - 0.8, t.z);
    ctx.drawImage(BAND, VP.x - bw / 2, y0, bw, y1 - y0);
  });
  // 葉縫透下來的陽光斑點
  ctx.globalCompositeOperation = "screen";
  FOREST.spots.forEach((s) => {
    const p = proj(s.X, 1, s.z),
      w = (s.r * FOC) / s.z,
      h = w / s.z,
      flick = 0.8 + Math.sin(S.time * 1.1 + s.ph) * 0.2;
    ctx.globalAlpha = s.a * flick * smooth(9, 7, s.z);
    ctx.drawImage(SPOT, p.x - w, p.y - h, w * 2, h * 2);
  });
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  // 樹：遠的先畫，樹枝畫在樹後面（根部藏進樹幹）
  const far = treeFar();
  FOREST.trees
    .slice()
    .sort((a, b) => b.z - a.z)
    .forEach((t) => {
      if (t.br) drawTreeBranch(t, far);
      drawTree(t, far);
    });
}
// ---------- 隧道版 ----------
// 第 id 段的大小 = k^id × e^L；L 跟著走路的距離增加，所以停住閃樹枝時隧道也跟著慢下來
// 盡頭（原圖）跟著遊戲進度靠近：照「已經過了幾段」算出這時候原圖應該多大，
// 走得太快就放慢、落後就加快一點（最多 0.35～2 倍），隧道不會突然停住或衝出去
function tunnelProgress() {
  const done = G.results.length,
    w = (i) => (i < N_SLOW ? TUN2.wSlow : TUN2.wRapid),
    total = TUN2.wSlow * N_SLOW + TUN2.wRapid * RAPID.n;
  if (done !== TZ.lastDone) {
    TZ.lastDone = done;
    TZ.lastTravel = FOREST.travel;
  }
  let sum = 0;
  for (let i = 0; i < Math.min(done, N); i++) sum += w(i);
  if (done < N) sum += Math.min(w(done) * 0.9, FOREST.travel - TZ.lastTravel); // 這一段走到哪了
  return Math.min(1, sum / total);
}
const endScale = () => Math.pow(TUN2.k, TZ.endId) * Math.exp(TZ.L);
function updateTunnelZoom(v, dt) {
  if (G.phase === "arrive" || G.phase === "ending") {
    // 走出去：從現在的位置慢慢走進盡頭（ARRIVE 秒），白光在最後蓋上來
    if (TZ.arriveFrom == null) TZ.arriveFrom = TZ.L;
    const Lt = Math.log(TUN2.endOut) - TZ.endId * Math.log(TUN2.k);
    TZ.L = lerp(
      TZ.arriveFrom,
      Math.max(Lt, TZ.arriveFrom),
      smooth(0, ARRIVE, G.endT || 0),
    );
    return;
  }
  if (v <= 0) return;
  const s0 = Math.pow(TUN2.k, TZ.endId),
    want = Math.exp(
      lerp(Math.log(s0), Math.log(TUN2.endNear), tunnelProgress()),
    ),
    m = Math.max(
      0.35,
      Math.min(2, Math.exp(1.5 * (Math.log(want) - Math.log(endScale())))),
    );
  TZ.L += (v / TUN2.zStar) * m;
}
function tunnelView() {
  const [vx, vy] = TUN2.vp,
    py = H * FW.horizon;
  const c = Math.max(
    W / 2 / vx,
    W / 2 / (1920 - vx),
    py / vy,
    (H - py) / (1080 - vy),
  );
  return { c, ox: W / 2 - vx * c, oy: py - vy * c };
}
function drawTunnelSeg(mip, s, view, flip) {
  if (!mip.levels) return false;
  const [vx, vy] = TUN2.vp,
    { c, ox, oy } = view;
  const dw = 1920 * s * c,
    dh = 1080 * s * c,
    sx0 = ox + (vx - vx * s) * c,
    sy0 = oy + (vy - vy * s) * c;
  let src = mip.levels[0];
  for (const l of mip.levels) if (l.width >= dw * 1.5) src = l;
  const x0 = Math.max(0, sx0),
    y0 = Math.max(0, sy0),
    x1 = Math.min(W, sx0 + dw),
    y1 = Math.min(H, sy0 + dh);
  if (x1 <= x0 || y1 <= y0) return true;
  if (flip) {
    // 繞隧道盡頭左右翻，整張畫（只有藤蔓會翻）
    ctx.save();
    ctx.translate(2 * (ox + vx * c), 0);
    ctx.scale(-1, 1);
    ctx.drawImage(src, sx0, sy0, dw, dh);
    ctx.restore();
    return true;
  }
  // 只取畫面看得到的那一塊來畫（放大好幾倍時省很多）
  const iw = src.width,
    ih = src.height;
  ctx.drawImage(
    src,
    ((x0 - sx0) / dw) * iw,
    ((y0 - sy0) / dh) * ih,
    ((x1 - x0) / dw) * iw,
    ((y1 - y0) / dh) * ih,
    x0,
    y0,
    x1 - x0,
    y1 - y0,
  );
  return true;
}
const segHash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
function drawTunnelZoom() {
  const view = tunnelView(),
    lk = -Math.log(TUN2.k),
    eL = Math.exp(TZ.L);
  // 由小（遠）到大（近）畫；原圖（endId）後面就沒有了
  const idFar = Math.floor((TZ.L - Math.log(TUN2.sMin)) / lk),
    idNear = Math.ceil((TZ.L - Math.log(TUN2.sMax)) / lk);
  for (let id = idFar; id >= idNear; id--) {
    const s = Math.pow(TUN2.k, id) * eL;
    if (s > TUN2.sMax || s < TUN2.sMin) continue;
    if (id > TZ.endId) continue;
    const mip = id === TZ.endId ? TZ.end : TZ.layer;
    if (!drawTunnelSeg(mip, s, view, false)) continue;
    // 這一段的深淺：同一張圖再疊一次，multiply 變暗、screen 變亮（只影響這一段自己的像素）
    const r = segHash(id);
    let op = null,
      a = 0;
    if (r < TUN2.dark) ((op = "multiply"), (a = 0.6 + (r / TUN2.dark) * 0.4));
    else if (r > 1 - TUN2.light)
      ((op = "screen"),
        (a = 0.3 + ((r - (1 - TUN2.light)) / TUN2.light) * 0.3));
    if (op) {
      ctx.globalCompositeOperation = op;
      ctx.globalAlpha = a;
      drawTunnelSeg(mip, s, view, false);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    }
    // 裝飾：靠近的段才有（遠的會擠成一團），經過身邊時淡掉；每段隨機有沒有、左右翻
    const r2 = segHash(id + 0.5),
      da = TUN2.decorA * smooth(0.25, 0.5, s) * (1 - smooth(1.6, 3, s));
    if (id !== TZ.endId && r2 > TUN2.decorAt && da > 0.01) {
      ctx.globalAlpha = da;
      drawTunnelSeg(TZ.decor, s, view, r2 > 0.7);
      ctx.globalAlpha = 1;
    }
    // 霧：每畫完一段就薄薄蓋一層（近的段會把洞以外的地方蓋掉），所以越遠的段霧越濃
    const fa = TUN2.fogA * (1 - smooth(0.15, 0.7, s));
    if (fa > 0.003) {
      ctx.globalAlpha = fa;
      ctx.fillStyle = TUN2.fog;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }
}
function drawExitHole(D) {
  const im = FIMG.exit;
  if (!okImg(im)) return;
  const base = proj(0, 1, D),
    holeW = pathX() * 2.3, // 開口比小徑寬一點
    w = ((holeW / FW.exitHole) * FOC) / D,
    h = (w * im.naturalHeight) / im.naturalWidth;
  const x = base.x - w * FW.exitFloor[0],
    y = base.y - h * FW.exitFloor[1];
  ctx.drawImage(im, x, y, w, h);
  // 洞口灑下來的光（跟著洞口一起變大）
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = 0.8;
  const rw = w * 2.2;
  ctx.drawImage(RAYS, base.x - rw / 2, y + h * 0.3, rw, rw * 0.9);
  ctx.restore();
}
const fogAt = (z) => Math.pow(smooth(FW.zHit * 1.3, FW.zVis, z), 1.3) * 0.55;
function drawSpr(im, fog, alpha, x, y, w, h, flip) {
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.globalAlpha = alpha;
  ctx.drawImage(im.spr, 0, 0, w, h);
  if (fog > 0.02) {
    ctx.globalAlpha = alpha * fog;
    ctx.drawImage(im.fogSpr, 0, 0, w, h);
  }
  ctx.restore();
}
function drawTree(t, far) {
  const im = FIMG.trees[t.art];
  if (!im.spr) return;
  const a = smooth(far, far - 0.7, t.z); // 從暗處慢慢浮現
  if (a <= 0) return;
  const base = proj(t.X, 1, t.z),
    h = (FW.treeH * H * FW.zHit) / t.z,
    w = (h * im.spr.width) / im.spr.height,
    trunk = TREE_ART[t.art].trunk;
  if (base.x + w < -50 || base.x - w > W + 50) return;
  ctx.save();
  ctx.translate(base.x, base.y);
  drawSpr(im, fogAt(t.z), a, t.flip ? w * trunk : -w * trunk, -h, w, h, t.flip);
  ctx.restore();
}
function branchGeom(t) {
  const sh = monkeyGeom().shoulder(t.side),
    Xt = ((sh.x - VP.x) * FW.zHit) / FOC,
    Yt = ((sh.y - VP.y) * FW.zHit) / FOC;
  const tip = proj(Xt, Yt, t.z),
    root = proj(t.X, Yt, t.z);
  return {
    tip,
    w: Math.abs(tip.x - root.x) / (BRANCH_TIP[0] - BRANCH_ROOT[0]),
  };
}
function drawTreeBranch(t, far) {
  const im = FIMG.branch;
  if (!im.spr) return;
  let a = smooth(far, far - 0.7, t.z);
  if (t.br.born != null) a *= smooth(t.br.born, t.br.born + 0.4, S.time);
  if (a <= 0) return;
  const { tip, w } = branchGeom(t),
    full = w * (1 + im.padK * 2),
    h = (full * im.spr.height) / im.spr.width,
    pad = w * im.padK,
    hc = h - pad * 2;
  ctx.save();
  ctx.translate(tip.x, tip.y);
  ctx.scale(t.side < 0 ? 1 : -1, 1);
  drawSpr(
    im,
    fogAt(t.z) * 0.6,
    a,
    -pad - w * BRANCH_TIP[0],
    -pad - hc * BRANCH_TIP[1],
    full,
    h,
    false,
  );
  ctx.restore();
}
// 要閃的藤蔓：從上面垂下來，最下面幾片葉子剛好掃過那一側的肩膀。
// 先算好它在猴子身邊（zHit）時畫面上的位置，再照遠近縮放到 t.z
// 要閃的藤蔓：一小片「藤蔓簾」，從那一側的隧道牆一路垂到肩膀旁邊（像之前的樹枝從牆伸到肩膀）。
// 全部照真的遠近放大：遠遠就看得出在左邊還是右邊，然後慢慢靠近。
// 最內側那根的莖在肩膀外側一點，內側的葉子剛好掃過肩膀；外側幾根長短不一
const VINE_WALL = 0.44; // 最外側那根在身邊時離畫面中間多遠（佔畫面寬）
const VINE_STRANDS = 3; // 一片簾子有幾根
function drawTreeVine(t, far) {
  const L = FIMG.vine,
    M = FIMG.vineMid;
  if (!L.spr) return;
  let a = smooth(far, far - 1.6, t.z) * smooth(0.5, 0.95, t.z); // 遠處慢慢浮現、過了身邊淡掉
  if (t.br.born != null) a *= smooth(t.br.born, t.br.born + 0.4, S.time);
  if (a <= 0) return;
  const sh = monkeyGeom().shoulder(t.side),
    f = FW.zHit / t.z, // 遠近縮放（在身邊時 = 1）
    bottom = sh.y + H * 0.05, // 最內側那根的下端，比肩膀低一點
    ceil = -H * 0.12, // 所有藤蔓都從畫面上緣再上面一點垂下來（在身邊時）
    full = bottom - ceil;
  const padOf = (im) => (im.padK * im.spr.width) / (1 + 2 * im.padK),
    innerW =
      (full * (L.spr.width - 2 * padOf(L))) / (L.spr.height - 2 * padOf(L)),
    xIn = sh.x + t.side * innerW * 0.45,
    xWall = VP.x + t.side * W * VINE_WALL;
  // 由外往內畫（內側那根在最前面）
  for (let i = VINE_STRANDS - 1; i >= 0; i--) {
    const r = segHash(t.br.seed * 977 + i * 13.1),
      u = VINE_STRANDS > 1 ? i / (VINE_STRANDS - 1) : 0,
      im = i > 0 && M.spr && r > 0.45 ? M : L,
      len = i === 0 ? full : full * (0.5 + r * 0.4),
      xs = lerp(xIn, xWall, u) + (i > 0 ? (r - 0.5) * W * 0.04 : 0);
    const pad = padOf(im),
      sc = (len * f) / (im.spr.height - pad * 2),
      w = im.spr.width * sc,
      hFull = im.spr.height * sc,
      x = VP.x + (xs - VP.x) * f,
      yTop = VP.y + (ceil - VP.y) * f;
    ctx.save();
    ctx.translate(x, yTop);
    if (r > 0.5) ctx.scale(-1, 1);
    drawSpr(im, fogAt(t.z) * 0.6, a, -w / 2, -pad * sc, w, hFull, false);
    ctx.restore();
  }
  // 掛藤蔓的樹枝：粗的一端插進那一側的隧道牆，細的一端伸到最內側那根藤蔓再過去一點。
  // 藤蔓的上端藏在樹枝後面，看起來是從樹枝上垂下來的（在身邊時樹枝在畫面上緣外面）
  const B = FIMG.vineBranch;
  if (B.spr) {
    const pad = padOf(B),
      xTip = xIn - t.side * innerW * 0.5,
      xEnd = VP.x + t.side * W * (VINE_WALL + 0.14),
      bw = Math.abs(xEnd - xTip),
      sc = (bw * f) / (B.spr.width - pad * 2),
      limbY = ceil + H * 0.015, // 主枝的高度
      cx = VP.x + ((xTip + xEnd) / 2 - VP.x) * f,
      cy = VP.y + (limbY - VP.y) * f;
    ctx.save();
    ctx.translate(cx, cy);
    if (t.side < 0) ctx.scale(-1, 1); // 圖上粗的一端在右邊；左邊的簾子翻過來
    // 主枝大約在圖高 42% 的地方
    drawSpr(
      B,
      fogAt(t.z) * 0.6,
      a,
      (-B.spr.width * sc) / 2,
      -(pad + (B.spr.height - pad * 2) * 0.42) * sc,
      B.spr.width * sc,
      B.spr.height * sc,
      false,
    );
    ctx.restore();
  }
}
// 畫一張柔光樹：腳底中心在 (x, y)，高度 hh
function drawSprite(sp, x, y, hh, flip, alpha) {
  const k = hh / sp.h,
    w = sp.w * k,
    p = sp.pad * k;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(sp, -w / 2 - p, -hh - p, w + p * 2, hh + p * 2);
  ctx.restore();
}

// ---------- 版面 ----------
let W,
  H,
  HZ,
  U,
  MH,
  trailCanvas = null;
// 解析度上限：畫面本來就是柔焦＋顆粒，1.5 倍看不出差別，但每格要畫的像素少很多
const DPR = () => Math.min(devicePixelRatio || 1, 1.5);
function resize() {
  const dpr = DPR();
  W = innerWidth;
  H = innerHeight;
  cv.width = W * dpr;
  cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  HZ = H * 0.42; // 地平線（隧道盡頭）
  U = Math.min(H * 0.55, W * 0.45); // 景物的基本尺寸
  MH = Math.min(H * 0.44, 400); // 猴子背影的高度
  buildTrail();
}
addEventListener("resize", resize);

// 小徑：會慢慢左右彎
const curveX = (f) => 0; // 小徑直直的，不轉彎
const groundY = (f) => lerp(HZ, H * 1.02, f);
const trailHalf = (f) => lerp(6, W * 0.17, f); // 小徑寬度
const holeHalf = (f) => lerp(8, W * 0.34, f); // 葉子隧道開口的半寬（越小樹叢越貼近小徑）
const holeTall = (f) => ((holeHalf(f) * 2 * HOLE.h) / HOLE.w) * 0.6; // 開口在畫面上的高度（比例壓扁一點）
const RATE = 0.085; // 往前走的速度（隧道、樹枝都用這個；越小越慢越平靜）
resize();
const trailCx = (f) => W / 2 + curveX(f);

// ---------- 狀態 ----------
const S = {
  yaw: 0,
  raw: 0,
  tracked: false,
  time: 0,
  flip: -1, // 偵測到的轉身方向要不要反過來（遊戲中按 Shift+F 可以切換）
  cur: null,
  base: null,
  travel: 0,
  speed: 0,
  walkPh: 0,
  flinch: 0,
};
const G = {
  phase: "boot",
  t: 0,
  round: 0,
  seq: [],
  results: [],
  dir: 1,
  side: "左",
  clean: true,
  holdT: 0,
  calm: 0,
  samples: [],
  main: null,
  segs: [],
  segTimer: 0,
  endT: 0,
  lastHit: -9,
};
let fx = [],
  pops = [],
  falling = [];

// ---------- 鏡頭與人體偵測（畫面上不顯示鏡頭） ----------
const video = $("#video");
let landmarker = null,
  lastVT = -1;
const MP_VER = "0.10.14";
const MP_URLS = [
  `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}`,
  `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/+esm`,
  `https://unpkg.com/@mediapipe/tasks-vision@${MP_VER}/vision_bundle.mjs`,
];
const MP_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/wasm`;
const MP_MODEL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

async function loadVision() {
  let lastErr;
  for (const url of MP_URLS) {
    try {
      const m = await import(url);
      const lib = m.PoseLandmarker ? m : m.default;
      if (lib && lib.PoseLandmarker) return lib;
    } catch (e) {
      lastErr = e;
      console.warn("載入失敗：", url, e);
    }
  }
  throw lastErr || new Error("找不到 PoseLandmarker");
}
function showError(msg, e) {
  console.error(e);
  $("#status").hidden = true;
  const err = $("#err");
  err.hidden = false;
  err.textContent = msg + (e ? `（${e.name || ""} ${e.message || e}）` : "");
  $("#retry").hidden = false;
}
let stream = null;
async function startCamera() {
  $("#err").hidden = true;
  $("#retry").hidden = true;
  $("#status").hidden = false;
  if (!stream) {
    $("#statusText").textContent = "開啟鏡頭中…";
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
      return showError(
        "目前的開啟方式不能用鏡頭。請在 VS Code 對 upperBodyTwist.html 按右鍵 →「Open with Live Server」，並用 Chrome 開啟。",
      );
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
        audio: false,
      });
      video.srcObject = stream;
      await video.play();
    } catch (e) {
      stream = null;
      const why =
        e.name === "NotAllowedError"
          ? "鏡頭權限被拒絕了，請點網址列左邊的圖示，把「攝影機」改成允許，再重新整理。"
          : e.name === "NotFoundError"
            ? "找不到鏡頭，請確認電腦有鏡頭或外接鏡頭有插好。"
            : e.name === "NotReadableError"
              ? "鏡頭正在被別的程式使用（例如 Zoom、Teams、另一個分頁），請先關掉再試。"
              : "鏡頭沒有開成功。";
      return showError(why, e);
    }
  }
  if (!landmarker && !poseWorker) {
    $("#statusText").textContent = "載入人體偵測…（第一次會比較久）";
    // 先試背景執行緒；不支援（例如直接用檔案開啟）才退回在主畫面上偵測
    if (await startWorker()) return begin();
    try {
      const { PoseLandmarker, FilesetResolver } = await loadVision();
      const fs = await FilesetResolver.forVisionTasks(MP_WASM);
      const opts = (d) => ({
        baseOptions: { modelAssetPath: MP_MODEL, delegate: d },
        runningMode: "VIDEO",
        numPoses: 1,
      });
      try {
        landmarker = await PoseLandmarker.createFromOptions(fs, opts("GPU"));
      } catch {
        landmarker = await PoseLandmarker.createFromOptions(fs, opts("CPU"));
      }
    } catch (e) {
      return showError(
        "鏡頭已經開了，但人體偵測載入失敗。請確認電腦有連網、沒有被學校網路擋住 cdn.jsdelivr.net 和 storage.googleapis.com。",
        e,
      );
    }
  }
  begin();
}
// ---- 背景執行緒的人體偵測 ----
let poseWorker = null,
  workerBusy = false;
function startWorker() {
  return new Promise((resolve) => {
    let w;
    try {
      w = new Worker("js/upperBodyTwistWorker.js");
    } catch (e) {
      return resolve(false);
    }
    const fail = () => {
      clearTimeout(timer);
      try {
        w.terminate();
      } catch (e) {}
      resolve(false);
    };
    const timer = setTimeout(fail, 30000);
    w.onerror = fail;
    w.onmessage = (e) => {
      const m = e.data;
      if (m.type === "ready") {
        clearTimeout(timer);
        poseWorker = w;
        w.onerror = null;
        w.onmessage = (ev) => {
          workerBusy = false;
          if (ev.data.type === "result" && !gamePaused)
            applyPose(ev.data.lm, ev.data.wl);
        };
        resolve(true);
      } else if (m.type === "error") {
        console.warn("[林中小徑] 背景偵測載入失敗，改在主畫面偵測：", m.msg);
        fail();
      }
    };
    w.postMessage({
      type: "init",
      urls: [
        `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/vision_bundle.cjs`,
        `https://unpkg.com/@mediapipe/tasks-vision@${MP_VER}/vision_bundle.cjs`,
      ],
      wasm: MP_WASM,
      model: MP_MODEL,
    });
  });
}
// 人體偵測一秒做 15～20 次就夠了（角度在 update 裡每格平滑跟上，畫面還是順的）
let lastDetect = 0;
function detect(now) {
  if (!stream || video.readyState < 2 || video.currentTime === lastVT) return;
  if (poseWorker) {
    if (workerBusy || now - lastDetect < 50) return;
    lastDetect = now;
    lastVT = video.currentTime;
    workerBusy = true;
    createImageBitmap(video).then(
      (bm) =>
        poseWorker
          ? poseWorker.postMessage(
              { type: "frame", bitmap: bm, t: performance.now() },
              [bm],
            )
          : bm.close(),
      () => (workerBusy = false),
    );
    return;
  }
  if (!landmarker) return;
  if (now - lastDetect < 66) return;
  lastDetect = now;
  lastVT = video.currentTime;
  const res = landmarker.detectForVideo(video, now);
  applyPose(
    res.landmarks && res.landmarks[0],
    res.worldLandmarks && res.worldLandmarks[0],
  );
}
function applyPose(lm, wl) {
  if (
    !lm ||
    !wl ||
    (lm[11].visibility ?? 1) < 0.5 ||
    (lm[12].visibility ?? 1) < 0.5
  ) {
    S.tracked = false;
    return;
  }
  S.tracked = true;
  const w2d = Math.hypot((lm[11].x - lm[12].x) * 4, (lm[11].y - lm[12].y) * 3);
  const dx = wl[11].x - wl[12].x,
    dz = wl[11].z - wl[12].z;
  const yW = (Math.atan2(dz, Math.abs(dx)) * 180) / Math.PI; // 正值 = 往自己左邊轉
  S.cur = { w2d, yW };
  if (S.base) {
    const ratio = w2d / S.base.w2d;
    const mag2D =
      ratio >= 0.99
        ? 0
        : (Math.acos(Math.min(1, ratio / 0.99)) * 180) / Math.PI;
    const dW = yW - S.base.yW;
    S.raw = Math.max(
      -80,
      Math.min(
        80,
        Math.sign(dW) * (0.55 * Math.abs(dW) + 0.45 * mag2D) * S.flip * GAIN,
      ),
    );
  }
}
// 開發用：Shift+D 顯示角度、Shift+F 左右反轉、Shift+E 直接看結尾
addEventListener("keydown", (e) => {
  if (e.key === "D") {
    const d = $("#debug-panel");
    d.hidden = !d.hidden;
  }
  if (e.key === "F") S.flip *= -1;
  if (e.key === "E") {
    $("#intro").hidden = true;
    G.results = Array(N).fill(true);
    finish();
    G.endT = 1.4;
  }
});

// ---------- 遊戲流程 ----------
// 左右輪流（第一段隨機從左或右開始），閃避才有固定的節奏
function makeSeq(n) {
  const first = Math.random() < 0.5 ? -1 : 1;
  return Array.from({ length: n }, (_, i) => (i % 2 ? -first : first));
}
function begin() {
  $("#intro").hidden = true;
  $("#end").hidden = true;
  G.completed = false;
  G.seq = makeSeq(N_SLOW);
  G.plan = null;
  G.rapidI = 0;
  G.results = [];
  G.round = 0;
  G.samples = [];
  G.mainTree = null;
  G.cluster = [];
  G.grp = null;
  G.nextGrp = null;
  FOREST.pending = [];
  FOREST.P = 0;
  FOREST.D = FW.exitFrom;
  if (TZ) {
    TZ.L = 0;
    TZ.endId = TUN2.endId;
    TZ.arriveFrom = null;
    TZ.lastDone = 0;
    TZ.lastTravel = FOREST.travel;
  }
  S.yaw = 0;
  S.travel = 0;
  renderDots();
  if (!S.base) setPhase("calib");
  else setPhase("walk");
}
function setPhase(p) {
  G.phase = p;
  G.t = 0;
  if (p === "walk") G.walkFor = 0.2; // 固定的間隔，節奏比較穩
}
function finishCalib() {
  const a = G.samples.filter(Boolean);
  if (a.length < 5) {
    G.t = 0;
    G.samples = [];
    return;
  }
  const med = (arr) => arr.slice().sort((x, y) => x - y)[arr.length >> 1];
  S.base = { w2d: med(a.map((s) => s.w2d)), yW: med(a.map((s) => s.yW)) };
  setPhase("walk");
}
function startBranch() {
  G.dir = G.seq[G.round];
  G.side = G.dir < 0 ? "左" : "右";
  G.clean = true;
  G.holdT = 0;
  G.calm = 0;
  // 這一段的藤蔓：上一段停住時已經預先準備好（隧道版），不然現在才開始長
  const grp =
    G.nextGrp && G.nextGrp.side === G.dir ? G.nextGrp : makeGroup(G.dir);
  G.nextGrp = null;
  G.grp = grp;
  G.cluster = grp.cluster;
  G.mainTree = grp.main;
  G.round++;
  renderDots();
  setPhase("warn");
  // 轉回來比較慢、第一串已經先過去了：直接進入停住（照現在的角度判斷有沒有被刮到）
  if (G.mainTree && G.mainTree.br.passed) {
    setPhase("dodge");
    if (!correct()) hit(G.mainTree);
  }
}
// 後半：把 RAPID.n 根樹枝排好（左右輪流），之後由 spawnRapid 一根根長出來
function startRapid() {
  const spd = FW.speed * (REDUCED ? 0.4 : 1);
  let side = -(G.seq[N_SLOW - 1] || 1),
    // 第一根要從最遠的地方慢慢過來，不要在半路突然冒出來
    T = FOREST.travel + Math.max(RAPID.lead * spd, treeFar() - FW.zHit + 0.2);
  G.plan = [];
  for (let i = 0; i < RAPID.n; i++) {
    G.plan.push({ side, T, tree: null });
    T += lerp(RAPID.from, RAPID.to, RAPID.n > 1 ? i / (RAPID.n - 1) : 0) * spd;
    side = -side;
  }
  G.rapidI = 0;
  G.dir = G.plan[0].side;
  G.side = G.dir < 0 ? "左" : "右";
  G.round++;
  renderDots();
  setPhase("rapid");
}
// 後半：樹枝掃過肩膀的那一刻有沒有轉對邊，就是這一根的結果；接著換下一根
function rapidPassed(t) {
  const ok = correct();
  if (ok) {
    const sh = monkeyGeom().shoulder(G.dir);
    pop(sh.x, sh.y - 50, "穿過", "mint");
  } else hit(t);
  G.results.push(ok);
  G.rapidI++;
  if (G.rapidI < G.plan.length) {
    G.dir = G.plan[G.rapidI].side;
    G.side = G.dir < 0 ? "左" : "右";
    G.round++;
    G.t = 0;
  } else {
    G.plan = null;
    setPhase("clear");
  }
  renderDots();
}
const correct = () => S.yaw * G.dir > T; // flip = -1 之後：yaw 負 = 玩家往左轉，正 = 往右轉；G.dir -1 = 左邊的樹枝

// 某一棵樹的樹枝尖端剛好掃到肩膀的深度
function branchPassed(t) {
  if (t.br.rapid) {
    if (G.phase === "rapid") rapidPassed(t);
    return;
  }
  if (t.grp !== G.grp) return; // 預先準備的下一段（另一邊）：輪到它時才算
  if (G.phase === "warn" && t === G.mainTree) {
    setPhase("dodge");
    if (!correct()) hit(t);
  } else if (G.phase === "dodge" && !correct()) hit(t);
}
function hit(t) {
  t.br.hit = true;
  G.clean = false;
  S.flinch = 1;
  const sh = monkeyGeom().shoulder(G.dir);
  leafBurst(sh.x, sh.y, 8);
  if (S.time - G.lastHit > 1.2) {
    pop(sh.x, sh.y - 40, "沙沙～");
    G.lastHit = S.time;
  }
}
function finish() {
  FOREST.pending = [];
  setPhase("arrive");
  G.endT = 0;
  const n = G.results.filter(Boolean).length;
  $("#endScore").innerHTML = n + "<small> / " + N + "</small>";
  $("#endBadge").textContent =
    n === N ? "片葉不沾身" : n >= N * 0.6 ? "穿林而過" : "林中初行";
  $("#endLine").textContent =
    `穿過 ${N} 段藤蔓，其中 ${n} 段完全沒被刮到：前面停住伸展了 ${N_SLOW * HOLD} 秒，後面左右換邊 ${RAPID.n} 次。佛猴在瀑布下休行，你也跟著牠，慢慢深呼吸三次。`;
}

const PLAY = ["calib", "walk", "warn", "dodge", "clear", "rapid"];
// 共同規範的底部進度列：這一段樹枝停住了幾秒、穿過了幾段
function update(dt) {
  const play = PLAY.includes(G.phase);
  G.lost = play && G.phase !== "calib" && !S.tracked;
  $("#track").classList.toggle("on", S.tracked);
  if (!G.lost && play) {
    G.t += dt;
    switch (G.phase) {
      case "calib":
        G.samples.push(S.cur);
        if (G.t >= 2.4) finishCalib();
        break;
      case "walk":
        if (G.t >= G.walkFor) {
          if (G.round >= N) finish();
          else if (G.round >= N_SLOW) startRapid();
          else startBranch();
        }
        break;
      case "warn":
        // 等樹枝跟著樹走到肩膀旁邊（在 updateForest → branchPassed 裡切到 dodge）
        break;
      case "dodge":
        if (correct()) G.holdT += dt;
        // 停到某個時間點，另一邊的下一段開始從遠處過來：算好讓它在停完後 TUN2.nextLead 秒到肩膀
        if (TUN2.on) {
          const rest = (HOLD - G.holdT) * FW.speed * FW.holdSpeed,
            after = TUN2.nextLead * FW.speed;
          if (rest + after <= treeFar() - FW.zHit) prepNext();
        }
        // 停住的這段時間，後面幾棵樹的樹枝一棵棵從身邊滑過；全部滑過、也停滿三秒才算完成
        if (
          (G.holdT >= HOLD && G.cluster.every((t) => t.br.passed)) ||
          G.t > 10
        ) {
          G.results.push(G.clean);
          renderDots();
          if (G.clean) {
            const sh = monkeyGeom().shoulder(G.dir);
            pop(sh.x, sh.y - 50, "輕輕穿過", "mint");
          }
          setPhase("clear");
        }
        break;
      case "clear":
        G.calm = Math.abs(S.yaw) < T * 0.6 ? G.calm + dt : 0;
        if ((G.calm > 0.3 && G.t > 0.3) || G.t > 3) setPhase("walk");
        break;
    }
  }
  if (G.phase === "arrive" || G.phase === "ending") {
    G.endT += dt;
    if (G.phase === "arrive" && G.endT > ARRIVE) {
      G.phase = "ending";
    }
    // 瀑布畫面在 endT = ARRIVE + 1.4 秒時完全出現，再停留 END_HOLD 秒才進「休行成功」
    if (
      G.phase === "ending" &&
      G.endT > ARRIVE + 1.4 + END_HOLD &&
      !G.completed
    ) {
      G.completed = true;
      if (window.XiuxingFrame) XiuxingFrame.complete();
      else $("#end").hidden = false;
      stopAfterEnd();
    }
  }
  // 走路速度：停住閃樹枝時放慢
  const target =
    G.lost || G.phase === "boot" || G.phase === "calib"
      ? 0
      : G.phase === "dodge"
        ? FW.holdSpeed // 停住閃樹枝時走慢一點，樹枝慢慢滑過
        : G.phase === "ending"
          ? 0
          : 1;
  S.speed += (target - S.speed) * Math.min(1, dt * 2);
  if (!REDUCED) {
    S.travel += S.speed * dt;
    S.walkPh += S.speed * dt * 5.5;
  }
  S.flinch = Math.max(0, S.flinch - dt * 2.5);
  if (S.tracked) S.yaw += (S.raw - S.yaw) * Math.min(1, dt * 7); // 每格慢慢跟上偵測到的角度
  updateForest(dt);
  updatePlants(dt);
  updateFalling(dt);
  updateFx(dt);
  updateCue();
}

// ---------- 森林：兩側的樹和樹叢 ----------
const plants = [];
for (let i = 0; i < 90; i++) plants.push(newPlant(i / 90)); // 兩側滿滿的樹叢，像深山
function newPlant(u) {
  const r = Math.random();
  return {
    u,
    side: Math.random() < 0.5 ? -1 : 1,
    lane: 0.18 + Math.pow(Math.random(), 1.2) * 1.5, // 小徑兩邊留空，路才看得到
    type: "bush",
    hf: 0.8 + Math.random() * 0.9,
    seed: Math.random(),
  };
}
function updatePlants(dt) {
  plants.forEach((p, i) => {
    p.u += 0.085 * S.speed * dt;
    if (p.u > 1.08) plants[i] = newPlant(0);
  });
}
// 空中飄落的葉子和花瓣
function updateFalling(dt) {
  const want = G.phase === "ending" || G.phase === "arrive" ? 14 : 10;
  if (!REDUCED && falling.length < want && Math.random() < dt * 6) {
    const leafy = Math.random() < 0.7;
    falling.push({
      x: Math.random() * W,
      y: -30,
      vy: 22 + Math.random() * 30,
      vx: -10 + Math.random() * 20,
      r: leafy ? 9 + Math.random() * 7 : 3 + Math.random() * 3,
      rot: Math.random() * TAU,
      vr: -1 + Math.random() * 2,
      ph: Math.random() * TAU,
      img: leafy
        ? pickFrom(IMG.leaves, Math.random())
        : pickFrom(IMG.petals, Math.random()),
      leafy,
    });
  }
  falling.forEach((p) => {
    p.ph += dt;
    p.x += (p.vx + Math.sin(p.ph * 1.3) * 16) * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
  });
  falling = falling.filter((p) => p.y < H + 40);
}

// ---------- 鳥 ----------
const birds = [];
const perch = { state: "gone", x: 0, y: 0, vx: 0, vy: 0, t: 0 };
function updateBirds(dt) {
  if (perch.state === "fly") {
    perch.t += dt;
    perch.x += perch.vx * dt;
    perch.y += perch.vy * dt;
    if (perch.y < -100) perch.state = "gone";
  }
  if (perch.state === "sit" && G.round >= 1 && G.phase === "warn") {
    perch.state = "fly";
    perch.vx = -W * 0.2;
    perch.vy = -H * 0.25;
    perch.t = 0;
  }
  if (
    !REDUCED &&
    G.phase !== "boot" &&
    Math.random() < dt / 8 &&
    birds.length < 2
  ) {
    const dir = Math.random() < 0.5 ? -1 : 1;
    birds.push({
      x: dir < 0 ? W + 80 : -80,
      y: H * (0.06 + Math.random() * 0.16),
      dir,
      sp: W * (0.07 + Math.random() * 0.05),
      s: 0.45 + Math.random() * 0.4,
      ph: Math.random() * 10,
    });
  }
  birds.forEach((b) => {
    b.x += b.dir * b.sp * dt;
    b.ph += dt;
  });
  for (let i = birds.length - 1; i >= 0; i--)
    if (birds[i].x < -150 || birds[i].x > W + 150) birds.splice(i, 1);
}

// ---------- 提示文字 ----------
const cue = $("#cue"),
  sub = $("#sub");
let lastCue = "";
function updateCue() {
  let a = "",
    b = "";
  if (G.lost) {
    a = "看不到你的肩膀";
    b = "往後坐一點，讓雙肩都進到鏡頭裡";
  } else
    switch (G.phase) {
      case "calib":
        a = "坐正，肩膀放鬆";
        b = `看著前方的小徑，保持不動 ${Math.max(1, Math.ceil(2.4 - G.t))}`;
        break;
      case "walk":
        a = "";
        b = "";
        break;
      case "warn":
        a = `${G.side}邊有藤蔓垂下來`;
        b = `準備往${G.side}轉身`;
        break;
      case "dodge":
        if (correct()) {
          a = `停住　${Math.max(1, Math.ceil(HOLD - G.holdT))}`;
          b = "讓這一段藤蔓從身邊滑過";
        } else {
          a = `往${G.side}轉身！`;
          b = "轉的時候慢慢吐氣";
        }
        break;
      case "rapid":
        if (G.rapidI === 0 && G.t < 2.6) {
          a = "接下來藤蔓會左右輪流";
          b = "一根接一根，越來越快";
        } else {
          a = `往${G.side}轉`;
          b = correct() ? "很好，下一串在另一邊" : "跟著藤蔓左右換邊";
        }
        break;
      case "clear":
        a = "慢慢轉回來";
        b = "吸氣，繼續往前走";
        break;
      case "arrive":
        a = "前面好像有什麼...";
        b = "";
        break;
      case "ending":
        a = G.endT > ARRIVE + 0.8 ? "佛猴正在瀑布下休行" : "";
        b = G.endT > ARRIVE + 0.8 ? "跟著牠，慢慢深呼吸" : "";
        break;
    }
  const key = a + "|" + b;
  if (key !== lastCue) {
    cue.textContent = a;
    sub.textContent = b;
    lastCue = key;
  }
  const d = $("#debug-panel");
  if (!d.hidden)
    d.textContent = `yaw ${S.yaw.toFixed(1)}°\nraw ${S.raw.toFixed(1)}°\ntracked ${S.tracked}\nflip ${S.flip}  (Shift+F 反轉)\nShift+E 看結尾`;
}
function renderDots() {
  const el = $("#dots");
  el.innerHTML = "";
  for (let i = 0; i < N; i++) {
    const d = document.createElement("i");
    if (i < G.results.length) d.className = G.results[i] ? "ok" : "miss";
    else if (i === G.round - 1 && PLAY.includes(G.phase)) d.className = "now";
    el.appendChild(d);
  }
}

// ---------- 特效 ----------
function leafBurst(x, y, n) {
  if (REDUCED) n = Math.ceil(n / 3);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6,
      v = 80 + Math.random() * 180;
    fx.push({
      x,
      y,
      vx: Math.cos(a) * v + G.dir * 50,
      vy: Math.sin(a) * v,
      r: 6 + Math.random() * 6,
      rot: Math.random() * TAU,
      vr: -4 + Math.random() * 8,
      life: 1,
      img: pickFrom(IMG.leaves, Math.random()),
    });
  }
}
function pop(x, y, text, glow = "white") {
  pops.push({ x, y, text, col: C[glow] || C.white, life: 1 });
}
function updateFx(dt) {
  fx.forEach((p) => {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 150 * dt;
    p.rot += p.vr * dt;
    p.life -= dt * 0.7;
  });
  fx = fx.filter((p) => p.life > 0);
  pops.forEach((p) => {
    p.y -= 24 * dt;
    p.life -= dt * 0.7;
  });
  pops = pops.filter((p) => p.life > 0);
}

// ---------- 繪圖工具 ----------
function glowDot(x, y, r, col, a) {
  if (r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a));
  g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}
// 小白花：五片圓花瓣，中心一點淡淡的粉色光
function flower(x, y, r, a = 1, col = C.peach) {
  if (r < 0.8) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha *= a;
  glowDot(0, 0, r * 2.6, col, 0.35);
  ctx.fillStyle = col;
  for (let i = 0; i < 5; i++) {
    ctx.rotate(TAU / 5);
    ctx.beginPath();
    ctx.ellipse(r * 0.55, 0, r * 0.52, r * 0.36, 0, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = rgba("#FFFFFF", 0.9);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.2, 0, TAU);
  ctx.fill();
  ctx.restore();
}
const FLOWER_COLS = () => [C.peach, C.lilac, C.butter, C.mint];
function leafAt(im, x, y, w, rot, a = 1) {
  if (!im) return;
  const h = (w * im.naturalHeight) / im.naturalWidth;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha *= a;
  drawImg(im, -w / 2, -h / 2, w, h);
  ctx.restore();
}
// 一團圓潤的葉叢（深灰色填色＋細白線）
function foliage(x, y, r, a, shade = "#1A1F22") {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = shade;
  ctx.globalAlpha = a;
  ctx.fill();
  ctx.globalAlpha = 1;
}

// ---------- 繪圖：森林與小徑 ----------
function drawSky() {
  // 背景一片黑，只有隧道盡頭的光，越走越亮
  ctx.fillStyle = "#050505";
  ctx.fillRect(0, 0, W, H);
  const target =
    G.phase === "arrive" ? 1 + smooth(0, 2.6, G.endT) : G.round / N;
  S.light = (S.light || 0) + (target - (S.light || 0)) * 0.01; // 慢慢變亮，不會像開燈
  const prog = S.light;
  const ly = HZ - 30;
  glowDot(
    W / 2,
    ly,
    Math.max(W, H) * (0.16 + prog * 0.1),
    C.white,
    0.04 + prog * 0.05,
  );
}
function drawFarWall() {}
// 小徑：柔邊、漸層、顆粒，開場與視窗大小改變時先畫好
function buildTrail() {
  const dpr = DPR();
  const c = document.createElement("canvas");
  c.width = W * dpr;
  c.height = H * dpr;
  const g = c.getContext("2d");
  g.scale(dpr, dpr);
  // 地面：深灰草地
  const gg = g.createLinearGradient(0, HZ, 0, H);
  gg.addColorStop(0, "#080808");
  gg.addColorStop(0.3, "#121212");
  gg.addColorStop(1, "#161616");
  g.fillStyle = gg;
  g.fillRect(0, HZ, W, H - HZ);
  // 小徑：清楚的邊，越遠越亮（被盡頭的光照到）
  const edge = (side, f) =>
    W / 2 + side * (trailHalf(f) + Math.sin(f * 23 + side) * f * 5);
  g.beginPath();
  for (let i = 0; i <= 40; i++) {
    const f = i / 40;
    g.lineTo(edge(-1, f), groundY(f));
  }
  for (let i = 40; i >= 0; i--) {
    const f = i / 40;
    g.lineTo(edge(1, f), groundY(f));
  }
  g.closePath();
  const pg = g.createLinearGradient(0, HZ, 0, H);
  pg.addColorStop(0, "#A8A8A8");
  pg.addColorStop(0.2, "#5E5E5E");
  pg.addColorStop(1, "#353535");
  g.save();
  g.filter = `blur(${1.5}px)`;
  g.fillStyle = pg;
  g.fill();
  g.restore();
  grainify(g, c.width, c.height, 30);
  trailCanvas = c;
}
function drawGround() {
  if (trailCanvas) ctx.drawImage(trailCanvas, 0, 0, W, H);
  // 小徑上柔柔的小石子，跟著腳步往你移動
  for (let i = 0; i < 26; i++) {
    const u = (i * 0.0731 + S.travel * RATE) % 1,
      f = depth(u);
    const x = trailCx(f) + (rnd(5, i) - 0.5) * trailHalf(f) * 1.4,
      y = groundY(f);
    glowDot(x, y, lerp(1, 12, f) * (0.6 + rnd(9, i)), C.white, 0.05 + 0.1 * f);
  }
}
const NR = 28;
// 隧道盡頭：不再無限縮小成一個點，而是一個安靜、明亮的出口（像照片裡透出去的草地）
const EXIT_U = 0.3;
function drawExit() {
  const f = depth(EXIT_U),
    hx = holeHalf(f),
    hh = holeTall(f),
    y = groundY(f);
  const r = hx,
    cy = y - hh + r;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(W / 2 - r, y);
  ctx.lineTo(W / 2 - r, cy);
  ctx.arc(W / 2, cy, r, Math.PI, TAU);
  ctx.lineTo(W / 2 + r, y);
  ctx.closePath();
  ctx.clip();
  const lg = ctx.createLinearGradient(0, y - hh, 0, y);
  const b = 0.75 + (S.light || 0) * 0.25;
  lg.addColorStop(0, `rgba(215,215,210,${b})`);
  lg.addColorStop(0.65, `rgba(170,170,165,${b})`);
  lg.addColorStop(1, `rgba(130,130,125,${b})`);
  ctx.fillStyle = lg;
  ctx.fillRect(W / 2 - r, y - hh, r * 2, hh);
  // 出口外面遠遠的一排樹叢剪影
  ctx.fillStyle = "rgba(95,95,95,.75)";
  for (let k = 0; k < 7; k++) {
    const bx = W / 2 - r + (k / 6) * r * 2,
      br = r * (0.28 + rnd(77, k) * 0.18);
    ctx.beginPath();
    ctx.ellipse(bx, y - hh * 0.18, br, br * 0.8, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  glowDot(W / 2, cy, r * 3, C.white, 0.08 + (S.light || 0) * 0.08);
}
function drawTunnel() {
  drawExit();
  const list = [];
  for (let i = 0; i < NR; i++)
    list.push({ i, u: (i / NR + S.travel * RATE) % 1 });
  list
    .sort((a, b) => a.u - b.u)
    .forEach(({ i, u }) => {
      if (u < EXIT_U) return;
      const f = depth(u);
      const sw = (holeHalf(f) * 2) / HOLE.w,
        hh = holeTall(f),
        sh = hh / HOLE.h,
        y = groundY(f);
      const spr = TUN.rings[i % TUN.rings.length][2];
      // 遠的淡、近的清楚，連續變化；最靠近的幾圈慢慢淡出，不會突然閃過
      ctx.save();
      ctx.globalAlpha =
        smooth(EXIT_U, EXIT_U + 0.12, u) *
        lerp(0.45, 1, Math.pow(f, 0.6)) *
        smooth(0, 1, (1 - u) / 0.25);
      ctx.translate(W / 2, y);
      if (i % 2) ctx.scale(-1, 1);
      ctx.drawImage(spr, -sw / 2, -sh, sw, sh);
      ctx.restore();
      // 隧道牆上點綴幾朵淡淡馬卡龍色的花、幾片葉子
      if (f > 0.25 && u < 0.85) {
        const hx = holeHalf(f);
        if (i % 4 === 0)
          flower(
            W / 2 - hx * 1.05,
            y - hh * 0.35,
            hx * 0.025,
            1,
            FLOWER_COLS()[i % 4],
          );
        if (i % 5 === 1)
          flower(
            W / 2 + hx * 1.04,
            y - hh * 0.2,
            hx * 0.022,
            1,
            FLOWER_COLS()[(i + 1) % 4],
          );
        if (i % 6 === 2)
          leafAt(
            pickFrom(IMG.leaves, rnd(i, 3)),
            W / 2 + hx * 0.9,
            y - hh * 0.85,
            hx * 0.09,
            2.2 + Math.sin(S.time + i) * 0.1,
            0.95,
          );
      }
    });
}
function plantPos(p) {
  const f = depth(p.u);
  const x =
    trailCx(f) + p.side * (trailHalf(f) + p.lane * lerp(18, W * 0.55, f));
  return { f, x, y: groundY(f), s: lerp(0.05, 1.35, f) };
}
// 依遠近決定顏色：越遠越淡（像山裡的霧），越近越深，只用色塊不描邊
function tone(f, k = 0) {
  const far = [62, 62, 62],
    near = [16, 16, 16];
  const t = Math.pow(f, 0.6),
    v = (k - 0.5) * 10;
  const c = far.map((x, i) => Math.round(lerp(x, near[i], t) + v));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
function drawPlant(p) {
  const { f, x, y, s } = plantPos(p);
  const a = clamp01(p.u / 0.08);
  const sz = U * s * p.hf;
  if (x < -sz || x > W + sz) return;
  ctx.save();
  ctx.globalAlpha = a;
  // 只有少數比較近的植物帶葉子或花，畫面才不會雜
  const deco = f > 0.35 && p.seed < 0.3;
  // 越遠越融進霧裡（透明度低），越近越清楚
  const haze = lerp(0.05, 1, Math.pow(f, 0.7)); // 越遠越融進黑暗
  if (p.type === "tree") {
    const th = sz * 1.45;
    drawSprite(
      SPR.trees[Math.floor(p.seed * SPR.trees.length)],
      x,
      y,
      th,
      p.side > 0,
      a * haze,
    );
    if (deco) {
      const cy = y - th * 0.7;
      for (let k = 0; k < 2; k++) {
        const ang = p.seed * 9 + k * 2.2;
        leafAt(
          pickFrom(IMG.leaves, rnd(p.seed, k + 20)),
          x + Math.cos(ang) * th * 0.2,
          cy + Math.sin(ang) * th * 0.16,
          th * 0.11,
          ang + Math.sin(S.time * 1.2 + k) * 0.1,
          0.9,
        );
      }
      if (p.seed < 0.12) flower(x - th * 0.08, cy + th * 0.1, th * 0.02);
    }
  } else if (p.type === "bush") {
    const bh = sz * 0.6;
    drawSprite(
      SPR.bushes[Math.floor(p.seed * SPR.bushes.length)],
      x,
      y,
      bh,
      p.side < 0,
      a * haze,
    );
    if (deco) {
      leafAt(
        pickFrom(IMG.leaves, rnd(p.seed, 30)),
        x + bh * 0.5,
        y - bh * 0.8,
        bh * 0.45,
        0.5 + Math.sin(S.time + p.seed * 5) * 0.1,
        0.9,
      );
      if (p.seed < 0.18) {
        flower(x - bh * 0.3, y - bh * 0.75, bh * 0.05);
        flower(x + bh * 0.1, y - bh * 0.5, bh * 0.04);
      }
    }
  } else {
    // 草葉：細細幾筆，顏色跟樹一樣依遠近
    ctx.strokeStyle = tone(f * 0.7, 0.8);
    ctx.lineWidth = lerp(0.6, 2.4, f);
    ctx.lineCap = "round";
    for (let k = 0; k < 5; k++) {
      const ang = -Math.PI / 2 + (k - 2) * 0.3,
        len = sz * (0.22 + rnd(p.seed, k) * 0.15);
      const sway = Math.sin(S.time * 1.3 + k + p.seed * 9) * 0.06;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(
        x + Math.cos(ang + sway) * len * 0.6,
        y + Math.sin(ang) * len * 0.6,
        x + Math.cos(ang + sway + p.side * 0.3) * len,
        y + Math.sin(ang + 0.2) * len,
      );
      ctx.stroke();
    }
  }
  ctx.restore();
}

// 提示：猴子頭上一道往轉身方向的弧形光箭頭
function drawHint() {
  if (!["warn", "dodge", "rapid"].includes(G.phase)) return;
  const g = monkeyGeom(),
    d = G.dir;
  const alpha = G.phase === "warn" ? smooth(0.3, 1, G.t) : correct() ? 0.35 : 1;
  // 繞著猴子的箭頭：胸口高度的一圈橢圓（從背後看，下半圈在猴子背的前面、靠近鏡頭）。
  // 動作是「那一側的肩膀往後轉」= 那一側往鏡頭這邊轉過來，
  // 所以箭頭從猴子身後出發，繞過要轉的那一側，轉到背的前面，箭頭停在前面
  const cx = g.cx,
    cy = g.headY + g.R * 1.35,
    rx = g.R * 1.6,
    ry = rx * 0.3;
  // 角度 θ：0 = 右、π/2 = 前面（靠近鏡頭，畫面下方）、π = 左、大於 π = 身後
  const th0 = d < 0 ? Math.PI + 0.8 : -0.8,
    th1 = d < 0 ? Math.PI / 2 - 0.25 : Math.PI / 2 + 0.25,
    pt = (th) => ({ x: cx + Math.cos(th) * rx, y: cy + Math.sin(th) * ry });
  const pulse = alpha * (0.75 + Math.sin(S.time * 5) * 0.25);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = C.white;
  ctx.shadowColor = C.white;
  ctx.shadowBlur = 12;
  ctx.lineWidth = Math.max(3, g.R * 0.05);
  const steps = 40;
  for (let i = 0; i < steps; i++) {
    const a = lerp(th0, th1, i / steps),
      b = lerp(th0, th1, (i + 1) / steps),
      p0 = pt(a),
      p1 = pt(b);
    // 繞到背後那一小段淡一點，看起來是繞過去
    ctx.globalAlpha =
      pulse *
      (Math.sin((a + b) / 2) < 0 ? 0.55 : 1) *
      smooth(0, 0.15, i / steps);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
  }
  // 箭頭（沿著橢圓的切線方向）
  const e = pt(th1),
    e0 = pt(th1 - (th1 - th0) * 0.03),
    ang = Math.atan2(e.y - e0.y, e.x - e0.x),
    ah = Math.max(14, g.R * 0.22);
  ctx.globalAlpha = pulse * 0.8;
  ctx.fillStyle = C.white;
  ctx.beginPath();
  ctx.moveTo(e.x + Math.cos(ang) * ah * 0.6, e.y + Math.sin(ang) * ah * 0.6);
  ctx.lineTo(e.x + Math.cos(ang + 2.5) * ah, e.y + Math.sin(ang + 2.5) * ah);
  ctx.lineTo(e.x + Math.cos(ang - 2.5) * ah, e.y + Math.sin(ang - 2.5) * ah);
  ctx.closePath();
  ctx.fill();
  // 一顆光點沿著箭頭跑，看得出往哪個方向繞
  const u = (S.time * 0.8) % 1,
    m = pt(lerp(th0, th1, u));
  ctx.globalAlpha = alpha * Math.sin(Math.PI * u);
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(m.x, m.y, Math.max(4, g.R * 0.06), 0, TAU);
  ctx.fill();
  ctx.restore();
  // 停住的進度圈（在被樹枝擦過的那一側肩膀）
  if (G.phase === "dodge") {
    const sh = g.shoulder(d);
    ctx.save();
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.strokeStyle = rgba(C.white, 0.2);
    ctx.beginPath();
    ctx.arc(sh.x, sh.y, 34, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = C.mint;
    ctx.shadowColor = C.mint;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(
      sh.x,
      sh.y,
      34,
      -Math.PI / 2,
      -Math.PI / 2 + TAU * Math.min(1, G.holdT / HOLD),
    );
    ctx.stroke();
    ctx.restore();
  }
}

// ---------- 繪圖：猴子背影（玩家） ----------
// 轉身的過渡畫面：img/upperBodyTwist/turn/ 裡每一張都是同一個畫框（兩腳中間、圖的下緣對齊），
// 依轉身角度一格一格換，相鄰兩張只差一點點，不會整片閃
const TURN_BOX = { x: -235, y: -590, w: 470, h: 610 }; // 跟 js/makeTurnFrames.py 的 BOX 一樣
const BACK_H = 553.64; // back.svg 的高度，拿來換算大小
const TURN_FULL = 28; // 轉幾度時完全換成側轉的圖
const BAKE_K = 1.15; // 先畫成畫布時的放大倍率（夠大就不會糊）
// 先把每張 SVG 畫成畫布：加一點對比、外圈一道細白邊，猴子才會從背景跳出來
function bakeMonkey(im) {
  const go = () => {
    const w = Math.ceil(TURN_BOX.w * BAKE_K),
      h = Math.ceil(TURN_BOX.h * BAKE_K);
    const m = document.createElement("canvas");
    m.width = w;
    m.height = h;
    const g = m.getContext("2d");
    g.filter = "contrast(1.3) brightness(.92)";
    g.drawImage(im, 0, 0, w, h);
    const o = document.createElement("canvas");
    o.width = w;
    o.height = h;
    const og = o.getContext("2d");
    og.filter =
      "drop-shadow(0 0 1.2px rgba(242,240,235,.85)) drop-shadow(0 0 9px rgba(242,240,235,.28))";
    og.drawImage(m, 0, 0);
    im.sprite = o;
  };
  if (im.complete && im.naturalWidth) go();
  else im.addEventListener("load", go);
  return im;
}
const TURN = {
  toLeft: Array.from({ length: ART.turnFrames }, (_, i) =>
    bakeMonkey(loadImg(ART.turnToLeft(i))),
  ),
  toRight: Array.from({ length: ART.turnFrames }, (_, i) =>
    bakeMonkey(loadImg(ART.turnToRight(i))),
  ),
};
const framesReady = () => !!(TURN.toLeft[0] && TURN.toLeft[0].sprite);
// -1 = 完全往左轉（臉朝左），0 = 背面，1 = 完全往右轉（臉朝右）
function monkeyTurn() {
  const t = Math.max(-1, Math.min(1, S.yaw / TURN_FULL));
  return Math.sign(t) * smooth(0.12, 1, Math.abs(t));
}
function drawMonkeySprites(g) {
  const { mh, cx, base } = g,
    t = monkeyTurn(),
    set = t > 0 ? TURN.toLeft : TURN.toRight,
    f = Math.abs(t) * (set.length - 1),
    i0 = Math.floor(f),
    i1 = Math.min(set.length - 1, i0 + 1),
    w = f - i0,
    k = mh / BACK_H;
  const put = (im, a) => {
    const sp = im && im.sprite;
    if (!sp) return false;
    ctx.globalAlpha = a;
    ctx.drawImage(
      sp,
      cx + TURN_BOX.x * k,
      base + TURN_BOX.y * k,
      TURN_BOX.w * k,
      TURN_BOX.h * k,
    );
    return true;
  };
  ctx.save();
  // 背後一團淡淡的暗影，把猴子和亮的小徑分開
  glowDot(cx, base - mh * 0.45, mh * 0.75, "#000000", 0.4);
  if (!put(set[i0], 1)) put(TURN.toLeft[0], 1);
  if (w > 0.02 && i1 !== i0) put(set[i1], w); // 下一張只差一點點，疊上去讓換格更順
  ctx.restore();
}
// 回傳頭、肩膀的位置；yaw 讓整個上半身跟著玩家一起轉
function monkeyGeom(scale = 1) {
  const mh = MH * scale,
    a = (Math.max(-70, Math.min(70, S.yaw)) * Math.PI) / 180;
  const bob = Math.abs(Math.sin(S.walkPh)) * mh * 0.012 * S.speed,
    shake = S.flinch * Math.sin(S.time * 50) * 6;
  const cx = W / 2 + shake,
    base = H + mh * 0.02 - bob;
  let R = mh * 0.2;
  const bw = mh * 0.95 * (0.68 + 0.32 * Math.cos(a));
  let headX = cx - Math.sin(a) * R * 0.35,
    headY = base - mh * 0.55;
  let shY = base - mh * 0.34,
    shX = cx - Math.sin(a) * mh * 0.04,
    shW = bw * 0.42;
  if (framesReady()) {
    // 有圖時：頭、肩膀對到 SVG 上的位置（以 back.svg 的座標為準）
    const k = mh / BACK_H,
      t = monkeyTurn();
    headX = cx + t * 11 * k; // 側轉圖的頭只偏離兩腳中間 11（backTurnLeft.svg、backTurnRight.svg）
    headY = base - mh + 145 * k;
    R = 117 * k;
    shY = base - mh + 255 * k;
    shX = cx + t * 5 * k;
    shW = 58 * k * (1 - Math.abs(t) * 0.15);
  }
  return {
    a,
    mh,
    cx,
    base,
    R,
    bw,
    headX,
    headY,
    shY,
    shoulder: (d) => ({
      x: shX + d * shW,
      y: shY + mh * 0.03 + d * Math.sin(a) * mh * 0.025,
    }),
  };
}
function drawMonkeyBack(scale = 1, alpha = 1) {
  const g = monkeyGeom(scale),
    { a, mh, cx, base, R, bw, headX, headY, shY } = g;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (framesReady()) {
    drawMonkeySprites(g);
    ctx.restore();
    return;
  }
  const s = Math.sin(a),
    sx = cx - s * mh * 0.04;
  // 後背光暈，讓背影從深色背景裡浮出來
  // 身體（肩膀到畫面下緣）
  ctx.beginPath();
  ctx.moveTo(sx - bw * 0.5, base + 10);
  ctx.bezierCurveTo(
    sx - bw * 0.54,
    shY + mh * 0.14,
    sx - bw * 0.48,
    shY + mh * 0.01 - s * mh * 0.02,
    sx - bw * 0.2,
    shY - mh * 0.02,
  );
  ctx.quadraticCurveTo(sx, shY - mh * 0.05, sx + bw * 0.2, shY - mh * 0.02);
  ctx.bezierCurveTo(
    sx + bw * 0.48,
    shY + mh * 0.01 + s * mh * 0.02,
    sx + bw * 0.54,
    shY + mh * 0.14,
    sx + bw * 0.5,
    base + 10,
  );
  ctx.closePath();
  const bg = ctx.createLinearGradient(sx - bw / 2, 0, sx + bw / 2, 0);
  bg.addColorStop(0, s > 0 ? "#8E8E8E" : "#B4B4B4");
  bg.addColorStop(0.5, "#A9A9A9");
  bg.addColorStop(1, s > 0 ? "#B4B4B4" : "#8E8E8E");
  ctx.fillStyle = bg;
  ctx.fill();
  // 背脊的毛線條
  ctx.strokeStyle = rgba("#FFFFFF", 0.35);
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(sx + s * mh * 0.05, shY + mh * 0.05);
  ctx.quadraticCurveTo(
    sx + s * mh * 0.08,
    shY + mh * 0.2,
    sx + s * mh * 0.06,
    base,
  );
  ctx.stroke();
  // 頭：耳朵依轉身方向前後遮擋
  const ears = [-1, 1].map((side) => {
    const phi = (side * Math.PI) / 2 + a;
    return {
      x: headX + Math.sin(phi) * R * 1.02,
      y: headY + R * 0.05,
      front: Math.cos(phi) > 0,
      side,
    };
  });
  const drawEar = (e) => {
    ctx.beginPath();
    ctx.arc(e.x, e.y, R * 0.34, 0, TAU);
    ctx.fillStyle = "#A2A2A2";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(e.x, e.y, R * 0.18, 0, TAU);
    ctx.fillStyle = "#C8C8C8";
    ctx.fill();
  };
  ears.filter((e) => !e.front).forEach(drawEar);
  ctx.beginPath();
  ctx.arc(headX, headY, R, 0, TAU);
  const hg = ctx.createRadialGradient(
    headX + s * R * 0.3,
    headY - R * 0.3,
    R * 0.2,
    headX,
    headY,
    R,
  );
  hg.addColorStop(0, "#B8B8B8");
  hg.addColorStop(1, "#949494");
  ctx.fillStyle = hg;
  ctx.fill();
  // 轉頭時從側邊露出一點白色的臉
  if (Math.abs(s) > 0.15) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(headX, headY, R - 1, 0, TAU);
    ctx.clip();
    const fx0 = headX - Math.sign(s) * R * (2 - Math.abs(s) * 0.95);
    ctx.beginPath();
    ctx.ellipse(fx0, headY + R * 0.1, R * 0.8, R * 0.85, 0, 0, TAU);
    ctx.fillStyle = "#F4F2EE";
    ctx.fill();
    ctx.restore();
  }
  // 頭頂的一撮毛
  ctx.strokeStyle = rgba("#FFFFFF", 0.5);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(headX + s * R * 0.3 - R * 0.1, headY - R * 0.92);
  ctx.quadraticCurveTo(
    headX + s * R * 0.3,
    headY - R * 1.15,
    headX + s * R * 0.3 + R * 0.14,
    headY - R * 0.95,
  );
  ctx.stroke();
  ears.filter((e) => e.front).forEach(drawEar);
  ctx.restore();
}

// ---------- 繪圖：上方的樹冠、前景葉子 ----------
const canopy = Array.from({ length: 22 }, (_, i) => ({
  x: i / 21,
  r: 60 + Math.random() * 70,
  y: -20 + Math.random() * 50,
  seed: Math.random(),
}));
function drawCanopy() {
  canopy.forEach((c, i) =>
    foliage(c.x * W, c.y, c.r, 1, i % 2 ? "#0C0F11" : "#111518"),
  );
  // 垂下來的藤和葉子
  canopy.forEach((c, i) => {
    if (i % 3) return;
    const x = c.x * W + 20,
      len = 60 + c.seed * 90,
      sw = Math.sin(S.time * 0.9 + i) * 6;
    ctx.strokeStyle = rgba(C.white, 0.25);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, c.y + c.r * 0.6);
    ctx.quadraticCurveTo(
      x + sw,
      c.y + c.r * 0.6 + len * 0.5,
      x + sw * 1.5,
      c.y + c.r * 0.6 + len,
    );
    ctx.stroke();
    leafAt(
      pickFrom(IMG.leaves, c.seed),
      x + sw * 1.5,
      c.y + c.r * 0.6 + len + 10,
      34,
      Math.PI + sw * 0.05,
      0.8,
    );
  });
  canopy.forEach((c, i) => {
    if (i % 2 === 0)
      leafAt(
        pickFrom(IMG.leaves, rnd(c.seed, 2)),
        c.x * W,
        c.y + c.r * 0.7,
        48,
        Math.PI * 0.8 + Math.sin(S.time + i) * 0.08,
        0.9,
      );
  });
}
function drawForeground() {
  // 左右下角的大葉子，像穿過樹叢往前看
  [-1, 1].forEach((side) => {
    const bx = side < 0 ? 0 : W;
    for (let k = 0; k < 4; k++) {
      const im = pickFrom(IMG.leaves, rnd(side + 3, k));
      const x = bx - side * (30 + k * 55),
        y = H - 40 - k * 70;
      leafAt(
        im,
        x,
        y,
        170 - k * 18,
        (side < 0 ? 0.6 : -0.6) +
          side * k * 0.25 +
          Math.sin(S.time * 0.8 + k) * 0.05,
        0.95,
      );
    }
    foliage(bx, H + 20, 150, 1, "#0B0E10");
    flower(bx - side * 120, H - 150, 9);
    flower(bx - side * 60, H - 230, 7);
  });
}
function drawFalling() {
  falling.forEach((p) => {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.img) {
      ctx.scale(Math.cos(p.ph * 1.6), 1);
      ctx.globalAlpha = 0.7;
      const w = p.r * 4;
      drawImg(
        p.img,
        -w / 2,
        ((-w / 2) * p.img.naturalHeight) / p.img.naturalWidth,
        w,
        (w * p.img.naturalHeight) / p.img.naturalWidth,
      );
    } else {
      glowDot(0, 0, p.r * 2.5, C.peach, 0.25);
      ctx.fillStyle = rgba(C.white, 0.8);
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r, p.r * 0.6, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  });
}
function drawFx() {
  fx.forEach((p) => {
    if (!p.img) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = Math.max(0, p.life);
    const w = p.r * 5,
      h = (w * p.img.naturalHeight) / p.img.naturalWidth;
    drawImg(p.img, -w / 2, -h / 2, w, h);
    ctx.restore();
  });
  pops.forEach((p) => {
    ctx.save();
    ctx.globalAlpha = Math.min(1, p.life * 1.6);
    ctx.font = `700 ${26 + (1 - p.life) * 6}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.shadowColor = p.col;
    ctx.shadowBlur = 16;
    ctx.fillStyle = C.white;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  });
}
function drawBird(x, y, size, dir, flying, ph, alpha = 1) {
  const frames = IMG.birdFly.filter(okImg);
  const im = flying
    ? frames[Math.floor(ph / 0.14) % (frames.length || 1)]
    : IMG.birdSit;
  if (!okImg(im)) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y + (flying ? Math.sin(ph * 9) * size * 0.05 : 0));
  if (dir > 0) ctx.scale(-1, 1);
  const w = (size * im.naturalWidth) / im.naturalHeight;
  drawImg(im, -w / 2, flying ? -size / 2 : -size, w, size);
  ctx.restore();
}
function drawBirds() {
  birds.forEach((b) => drawBird(b.x, b.y, 54 * b.s, b.dir, true, b.ph, 0.85));
  if (perch.state === "sit") {
    perch.x = W * 0.78;
    perch.y = 118;
    drawBird(perch.x, perch.y + (S.time % 5 < 0.3 ? 3 : 0), 56, -1, false, 0);
  } else if (perch.state === "fly")
    drawBird(perch.x, perch.y, 60, -1, true, perch.t);
}

// ---------- 結尾：深山裡的池塘 ----------
const motes = [];
function drawRealm(alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "#060606";
  ctx.fillRect(0, 0, W, H);
  const img = SCENE.waterfall; // 有瀑布場景圖時，岩壁和瀑布用圖，池塘、佛猴照舊用程式畫
  const sr = img ? coverRect(1, 0.5, 0.35) : null;
  // 圖裡的瀑布在橫向 44.7% 的位置，落到圖高 83% 左右的地方
  let cx = img ? sr.x + sr.w * 0.447 : W / 2;
  const poolY = img ? sr.y + sr.h * 0.83 : H * 0.62,
    cliffTop = H * 0.1;
  // 瀑布下那顆石頭（以 waterfall.svg 1920×1080 的座標量的）：頂面中間、底下的地面
  const P = (x, y) => ({
    x: sr.x + (sr.w * x) / 1920,
    y: sr.y + (sr.h * y) / 1080,
  });
  const rockTop = img ? P(868, 828) : null,
    rockBase = img ? P(867, 940) : null;
  glowDot(cx, H * 0.4, Math.max(W, H) * 0.45, C.white, 0.07);
  if (img) ctx.drawImage(img, sr.x, sr.y, sr.w, sr.h);
  // 池塘後面一整片密密的葉牆
  if (!img && TUN.wall) {
    const ww = W * 1.1,
      wh = (ww * 360) / 1200;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(TUN.wall, (W - ww) / 2, poolY - wh * 0.9, ww, wh);
    ctx.restore();
  }
  // 中間的岩壁：柔光顆粒的石頭疊起來，水從石縫裡流出
  // 石頭從上到下一層層疊，最下面一層剛好停在池塘的後緣
  const unit = Math.min(W, H);
  const rows = [
    { y: 0.0, xs: [-0.16, -0.06, 0.06, 0.17], r: 0.085 },
    { y: 0.32, xs: [-0.2, -0.09, 0.1, 0.21], r: 0.1 },
    { y: 0.64, xs: [-0.25, -0.12, 0.13, 0.26], r: 0.11 },
    { y: 0.92, xs: [-0.32, -0.19, 0.2, 0.33], r: 0.12 },
  ];
  const top = cliffTop + H * 0.06,
    bottom = poolY - H * 0.02;
  const front = []; // 最下面一排之後再畫（要泡在水裡）
  if (!img)
    rows.forEach((row, ri) =>
      row.xs.forEach((rx, k) => {
        const x = cx + rx * W * 0.85,
          r = row.r * unit,
          foot = lerp(top, bottom, row.y) + r * 0.3;
        if (ri === rows.length - 1) {
          front.push({ x, r, k, ri });
          return;
        }
        drawSprite(
          SPR.rocks[(ri + k) % SPR.rocks.length],
          x,
          foot,
          r * 1.7,
          (ri + k) % 2,
          alpha,
        );
        if ((ri + k) % 3 === 0)
          leafAt(
            pickFrom(IMG.leaves, rnd(ri * 4 + k, 7)),
            x + r * 0.5,
            foot - r * 1.2,
            r * 0.45,
            rnd(ri, k) * 3,
            0.9,
          );
      }),
    );
  // 瀑布（有場景圖時只留落水的漣漪，水柱用圖裡的）
  const fallTop = cliffTop + H * 0.06,
    fw = Math.min(W * 0.06, 70);
  if (!img) {
    const wg = ctx.createLinearGradient(0, fallTop, 0, poolY);
    wg.addColorStop(0, rgba(C.white, 0.7));
    wg.addColorStop(1, rgba(C.white, 0.35));
    ctx.beginPath();
    ctx.moveTo(cx - fw * 0.35, fallTop);
    ctx.lineTo(cx + fw * 0.35, fallTop);
    ctx.lineTo(cx + fw * 0.6, poolY + 4);
    ctx.lineTo(cx - fw * 0.6, poolY + 4);
    ctx.closePath();
    ctx.fillStyle = wg;
    ctx.fill();
    ctx.lineCap = "round";
    for (let i = 0; i < 10; i++) {
      const x = cx - fw * 0.4 + (i / 9) * fw * 0.8,
        len = poolY - fallTop,
        off = (S.time * 110 + i * 53) % len;
      ctx.strokeStyle = rgba(C.white, 0.6);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, fallTop + off);
      ctx.lineTo(x, Math.min(poolY, fallTop + off + 36));
      ctx.stroke();
    }
    // 瀑布的源頭蓋一塊石頭，水從石頭底下流出來
    drawSprite(
      SPR.rocks[2],
      cx,
      fallTop + unit * 0.05,
      unit * 0.16,
      false,
      alpha,
    );
    glowDot(cx, fallTop + unit * 0.05, fw * 1.6, C.white, 0.18);
  }
  // 有場景圖時不畫池塘：只在石頭底下的地面上畫瀑布落水的漣漪（只畫前半圈，像繞著石頭擴散）
  if (img) {
    const rw = sr.w * 0.1;
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      const p = (S.time * 0.35 + i / 3) % 1;
      ctx.beginPath();
      ctx.ellipse(
        rockBase.x,
        rockBase.y - sr.h * 0.006,
        rw * (0.95 + p * 0.9),
        rw * (0.12 + p * 0.1),
        0,
        0.04,
        Math.PI - 0.04,
      );
      ctx.strokeStyle = rgba(C.white, 0.55 * Math.sin(Math.PI * p));
      ctx.stroke();
    }
  }
  if (!img) {
    // 池塘
    ctx.beginPath();
    ctx.ellipse(cx, poolY + H * 0.09, W * 0.4, H * 0.11, 0, 0, TAU);
    const pg = ctx.createLinearGradient(
      0,
      poolY - H * 0.06,
      0,
      poolY + H * 0.16,
    );
    pg.addColorStop(0, "#303030");
    pg.addColorStop(1, "#141414");
    ctx.fillStyle = pg;
    ctx.fill();
    glowDot(cx, poolY + H * 0.03, W * 0.2, C.mint, 0.08);
    // 瀑布落下的水花漣漪
    for (let i = 0; i < 3; i++) {
      const p = (S.time * 0.45 + i / 3) % 1;
      ctx.beginPath();
      ctx.ellipse(
        cx,
        poolY + 6,
        fw * (0.7 + p * 3),
        fw * (0.15 + p * 0.6),
        0,
        0,
        TAU,
      );
      ctx.strokeStyle = rgba(C.white, 0.45 * (1 - p));
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    // 水面反光
    for (let i = 0; i < 12; i++) {
      const x = cx + (rnd(21, i) - 0.5) * W * 0.6,
        y = poolY + H * (0.03 + rnd(22, i) * 0.13),
        w = 20 + rnd(23, i) * 50;
      ctx.strokeStyle = rgba(C.white, 0.1 + Math.sin(S.time * 1.5 + i) * 0.05);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x - w / 2, y);
      ctx.lineTo(x + w / 2, y);
      ctx.stroke();
    }
    // 最下面一排石頭：腳泡在池塘裡，底部有水面的陰影和漣漪
    front.forEach(({ x, r, k, ri }) => {
      const foot = poolY + H * 0.03;
      drawSprite(
        SPR.rocks[(ri + k) % SPR.rocks.length],
        x,
        foot,
        r * 1.6,
        (ri + k) % 2,
        alpha,
      );
      ctx.save();
      ctx.globalAlpha = alpha;
      const sg = ctx.createRadialGradient(
        x,
        foot - r * 0.05,
        0,
        x,
        foot - r * 0.05,
        r,
      );
      sg.addColorStop(0, "rgba(18,18,18,.55)");
      sg.addColorStop(1, "rgba(18,18,18,0)");
      ctx.save();
      ctx.translate(x, foot - r * 0.05);
      ctx.scale(1, 0.16);
      ctx.translate(-x, -(foot - r * 0.05));
      ctx.beginPath();
      ctx.arc(x, foot - r * 0.05, r, 0, TAU);
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.ellipse(
        x,
        foot - r * 0.08,
        r * 1.05,
        r * 0.14,
        0,
        Math.PI * 1.05,
        Math.PI * 1.95,
      );
      ctx.strokeStyle = rgba(C.white, 0.22);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    });
    // 睡蓮葉
    if (okImg(IMG.lilypad)) {
      [
        [-0.27, 0.08, 0.075],
        [0.24, 0.1, 0.065],
        [-0.14, 0.13, 0.05],
        [0.31, 0.04, 0.045],
        [0.1, 0.14, 0.055],
      ].forEach(([lx, ly, ls], i) => {
        const w = W * ls,
          h = w * 0.55;
        ctx.save();
        ctx.translate(
          cx + lx * W,
          poolY + H * 0.04 + ly * H + Math.sin(S.time * 0.8 + i) * 2,
        );
        ctx.rotate(Math.sin(S.time * 0.3 + i) * 0.05);
        ctx.globalAlpha = alpha * 0.85;
        ctx.drawImage(IMG.lilypad, -w / 2, -h / 2, w, h);
        ctx.restore();
      });
    }
  } // 池塘（沒有場景圖時）結束
  // 佛猴：坐在瀑布下的石頭上，有光
  const appear = smooth(ARRIVE - 1.4, ARRIVE + 0.6, G.endT);
  const bh = img ? sr.h * 0.15 : Math.min(H * 0.17, 150),
    foot = img ? rockTop.y + sr.h * 0.008 : poolY + H * 0.05;
  if (img) cx = rockTop.x;
  if (!img) {
    ctx.beginPath();
    ctx.ellipse(cx, foot + 4, bh * 0.55, bh * 0.14, 0, 0, TAU);
    ctx.fillStyle = "#3A3A3A";
    ctx.fill();
  }
  const br = Math.sin(S.time * 1.1);
  glowDot(
    cx,
    foot - bh * 0.55,
    bh * (1.3 + br * 0.08),
    C.butter,
    (0.35 + br * 0.1) * appear,
  );
  ctx.save();
  ctx.strokeStyle = rgba(C.butter, 0.4 * appear);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(cx, foot - bh * 0.6, bh * (0.62 + br * 0.03), 0, TAU);
  ctx.stroke();
  ctx.restore();
  if (!REDUCED && Math.random() < 0.2)
    motes.push({
      x: cx + (Math.random() - 0.5) * bh,
      y: foot,
      vy: 15 + Math.random() * 20,
      life: 1,
      r: 1.5 + Math.random() * 2,
    });
  motes.forEach((m) => {
    m.y -= m.vy / 60;
    m.life -= 1 / 220;
    glowDot(
      m.x + Math.sin(m.y * 0.04) * 3,
      m.y,
      m.r * 4,
      C.butter,
      0.7 * m.life * appear,
    );
  });
  for (let i = motes.length - 1; i >= 0; i--)
    if (motes[i].life <= 0) motes.splice(i, 1);
  if (okImg(IMG.buddha)) {
    const w = (bh * IMG.buddha.naturalWidth) / IMG.buddha.naturalHeight;
    ctx.save();
    ctx.globalAlpha = alpha * appear;
    ctx.translate(cx, foot);
    ctx.scale(1 + br * 0.012, 1 + br * 0.02);
    ctx.shadowColor = rgba(C.butter, 0.5);
    ctx.shadowBlur = 24;
    ctx.drawImage(IMG.buddha, -w / 2, -bh, w, bh);
    ctx.restore();
  }
  // 畫面四周的葉框，像從樹叢裡看出去；框上點綴馬卡龍色的花（場景圖已經有葉子剪影，就不疊）
  if (!img && TUN.frame) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(TUN.frame, -W * 0.04, -H * 0.04, W * 1.08, H * 1.08);
    ctx.restore();
  }
  [
    [0.08, 0.3],
    [0.93, 0.22],
    [0.05, 0.7],
    [0.95, 0.62],
    [0.2, 0.08],
    [0.8, 0.1],
  ].forEach(([fx0, fy0], i) =>
    flower(W * fx0, H * fy0, 9, alpha, FLOWER_COLS()[i % 4]),
  );
  ctx.restore();
}

function render() {
  const inEnding = G.phase === "ending";
  if (!inEnding) {
    drawForest(); // 往前走的森林（樹枝長在樹上）
  }
  if (inEnding) drawRealm(smooth(ARRIVE, ARRIVE + 1.4, G.endT));
  drawFalling();
  if (!inEnding) {
    // 結尾的瀑布畫面不放主角
    drawMonkeyBack();
    drawHint();
    drawFx();
  }
  // 走到小徑盡頭：一片白光再淡出到池塘
  if (G.phase === "arrive" || (inEnding && G.endT < ARRIVE + 1.4)) {
    const f =
      G.phase === "arrive"
        ? smooth(ARRIVE - 1.2, ARRIVE, G.endT)
        : 1 - smooth(ARRIVE, ARRIVE + 1.4, G.endT);
    ctx.fillStyle = rgba(C.white, f * 0.92);
    ctx.fillRect(0, 0, W, H);
  }
}

// 「休行成功」出現後：畫面停在最後一格，關掉鏡頭和人體偵測。
// 之後什麼都不會自己動，要等玩家按「結束休行」或「查看圖鑑」
let frozen = false;
function stopAfterEnd() {
  setTimeout(() => {
    frozen = true;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
    try {
      landmarker && landmarker.close();
    } catch (e) {}
    landmarker = null;
    if (poseWorker) poseWorker.postMessage({ type: "close" });
    poseWorker = null;
    FOREST.trees = []; // 放掉用不到的東西
  }, 1200); // 等結束畫面的變暗轉場走完
}

let last = performance.now();
function loop(now) {
  if (frozen) return;
  if (gamePaused) {
    last = now;
    requestAnimationFrame(loop);
    return;
  } // 暫停時畫面停住
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  S.time += dt;
  detect(now);
  update(dt);
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

$("#retry").addEventListener("click", startCamera);
$("#again").addEventListener("click", () => location.reload()); // 鏡頭已經關了，重新整理最乾淨
renderDots();
// 有共用開始畫面時，等按「開始休行」才開鏡頭（XiuxingFrame 的 onStart 會呼叫 startCamera）
if (!window.XiuxingFrame) startCamera();

// ---------- 暫停（共用頂部列的暫停鈕／Esc） ----------
let gamePaused = false;
function pauseGame() {
  gamePaused = true;
}
function resumeGame() {
  gamePaused = false;
}
