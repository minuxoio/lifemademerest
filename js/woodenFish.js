"use strict";

/* ============================================================
   設定區（想調整手感、節奏、關卡，改這裡）
   ============================================================ */
const fishSrc = "img/woodenFish.svg"; // 木魚圖檔（你畫的 SVG）
const padColor = ""; // 木魚墊子的顏色：null = 維持原本的灰黑；要換色就填色碼，例如 "#C6D8EA"（淡藍）、"#ECC8D6"（粉）
const zoneDrawScale = 0.592; // 木魚外圍那圈的大小。判定範圍 = zoneScale x bodyRK = 1.6 x 0.37，剛好跟這圈一樣大（改的話兩個要一起改）

const bpm = 75; // 歌曲速度（越小越慢，越好敲）
const countdownSec = 3; // 開始前倒數秒數
const approachSec = 2.4; // 節拍方塊從上面掉到木魚身上要幾秒（越大掉得越慢）
const winPerfect = 0.2; // Perfect 的時間誤差（秒）
const winGreat = 0.32; // 敲得不錯的時間誤差（秒）
const winGood = 0.55; // 勉強算敲中的時間誤差（秒），超過就 miss
const zoneScale = 1.6; // 判定範圍：木魚寬度 x 這個數字 = 半徑（越大越好敲中）
const nearScale = 1.7; // 在判定範圍外幾倍以內，算「差一點！」
const fishHeightRatio = 0.42; // 木魚高度 = 螢幕高度 x 這個數字
const tipExtend = 0.8; // 把指尖往前延伸一點當作筆尖（0 = 只用指尖）
const hitCooldownMs = 180; // 兩次敲擊最短間隔（毫秒）
const glowFullStreak = 6; // 連續敲準幾下，背景發光到最亮
const meritReward = 100; // 完成後的功德獎勵（要和彈窗的文字一致）

/* 畫面上的文字 */
const levelNames = ["", "第一關", "第二關", "第三關"];
const introDesc =
  "整天打字滑手機，手指好緊繃。這關跟著節奏敲木魚，順便累積功德。";
const CAPS = [
  "拿起手邊的筆或筷子",
  "跟著節奏對準畫面中的木魚敲下去",
  "敲中就功德 +1！",
]; // 前導動畫三幕的字幕
const SCENE_SEC = [3.4, 3.8, 4.2]; // 前導動畫三幕各幾秒

/* 關卡與節拍
   x = 要敲、. = 不用敲；一個字串 = 一小節（8 格八分音符）
   rest 的 events：at 是這一小節的第幾成（0~1），text 是畫面下方的指示，
   fish 是木魚要跑去哪（c 中間、l 左邊、r 右邊） */
const sections = [
  { type: "rest", bars: 1, events: [{ at: 0, text: "跟著節奏敲" }] },
  {
    type: "play",
    level: 1,
    side: "c",
    pattern: [
      "x...x...",
      "x...x...",
      "x...x...",
      "x...x...",
      "x...x...",
      "x...x...",
    ],
  },
  {
    type: "rest",
    bars: 1,
    events: [
      { at: 0, text: "第一關完成", cheer: true },
      { at: 0.5, text: "木魚跑到左邊了", fish: "l" },
    ],
  },
  {
    type: "play",
    level: 2,
    side: "l", // 第二關：偶爾加一下快的，節奏開始有變化
    pattern: ["x...x...", "x...x.x.", "x.......", "x.x.x..."],
  },
  { type: "rest", bars: 1, events: [{ at: 0.05, text: "換右邊", fish: "r" }] },
  {
    type: "play",
    level: 2,
    side: "r",
    pattern: ["x...x...", "x.x.x...", "x.......", "x...x.x."],
  },
  {
    type: "rest",
    bars: 1,
    events: [
      { at: 0, text: "第二關完成", cheer: true },
      { at: 0.5, text: "木魚會左右換邊", fish: "l" },
    ],
  },
  // 第三關：節奏變快（大部分是每隔一拍就要敲），而且換邊更頻繁
  {
    type: "play",
    level: 3,
    side: "l",
    pattern: ["x.x.x.x.", "x.x.x.x.", "x.x...x."],
  },
  { type: "rest", bars: 1, events: [{ at: 0.05, text: "換右邊", fish: "r" }] },
  {
    type: "play",
    level: 3,
    side: "r",
    pattern: ["x.x.xx..", "x.x.x.x.", "x...x.x."],
  },
  { type: "rest", bars: 1, events: [{ at: 0.05, text: "換左邊", fish: "l" }] },
  {
    type: "play",
    level: 3,
    side: "l",
    pattern: ["x.x.x.x.", "x.x.xx..", "x.x.x..."],
  },
  { type: "rest", bars: 1, events: [{ at: 0.05, text: "換右邊", fish: "r" }] },
  {
    type: "play",
    level: 3,
    side: "r",
    pattern: ["x.x.x.x.", "x.x.x.x.", "x.x.x.x."],
  },
  {
    type: "rest",
    bars: 1,
    events: [{ at: 0, text: "第三關完成", cheer: true, end: true }],
  },
];

/* 手部偵測（需要網路，第一次載入模型要幾秒） */
const mpVersion = "0.10.14";
const mpUrl = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${mpVersion}`;
const handModelUrl =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

/* ============================================================
   基本工具
   ============================================================ */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (x) => x * x * (3 - 2 * x);
const show = (id) => $(id).classList.remove("hidden"),
  hide = (id) => $(id).classList.add("hidden");
const anyOverlay = () => !!document.querySelector(".overlay:not(.hidden)");

const cv = $("stage"),
  g = cv.getContext("2d");
const video = $("cam");

/* 馬卡龍色從 woodenFish.css 的變數讀，這樣只要改 CSS 一個地方 */
function hexRgb(h) {
  h = h.trim().replace("#", "");
  if (h.length === 3)
    h = h
      .split("")
      .map((c) => c + c)
      .join("");
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
let pal = {};
(function loadPalette() {
  const css = getComputedStyle(document.documentElement);
  const get = (n, d) => hexRgb(css.getPropertyValue(n) || d);
  pal = {
    a: get("--cream", "#ede0b4"),
    b: get("--pink", "#ecc8d6"),
    c: get("--lav", "#cfc6e6"),
    d: get("--mint", "#c3e3df"),
  };
})();

/* 設定（存在瀏覽器，下次開啟還在） */
const setting = {
  sens: 8,
  latency: 90,
  showTip: true,
  grip: "auto",
  alone: false,
};
const storeKey = "xiuxing:woodenFishSettings";
(function loadSettings() {
  try {
    const o = JSON.parse(localStorage.getItem(storeKey) || "{}");
    if (o.sens >= 1 && o.sens <= 10) setting.sens = o.sens;
    if (o.latency >= 0 && o.latency <= 250) setting.latency = o.latency;
    if (typeof o.showTip === "boolean") setting.showTip = o.showTip;
    if (["auto", "finger", "pen"].includes(o.grip)) setting.grip = o.grip;
    if (typeof o.alone === "boolean") setting.alone = o.alone;
  } catch (e) {
    /* 讀不到就用預設值 */
  }
})();
function saveSettings() {
  try {
    localStorage.setItem(storeKey, JSON.stringify(setting));
  } catch (e) {
    /* 忽略 */
  }
}

/* 音量（和吹蠟燭共用同一個記錄） */
let vol = 0.7;
try {
  const v = parseFloat(localStorage.getItem("xiuxing-vol"));
  if (!isNaN(v)) vol = clamp(v, 0, 1);
} catch (e) {
  /* 忽略 */
}
let master = null;

/* 畫面上方的提示（不管在哪個畫面都看得到） */
let sysT = 0;
function sys(t, ms) {
  const el = $("sysmsg");
  clearTimeout(sysT);
  if (!t) {
    el.classList.remove("show");
    return;
  }
  el.textContent = t;
  el.classList.add("show");
  if (ms) sysT = setTimeout(() => el.classList.remove("show"), ms);
}

/* ============================================================
   木魚圖、遊戲畫布尺寸
   ============================================================ */
let W = 0,
  H = 0,
  dpr = 1;
const fish = {
  ok: false,
  ar: 950 / 709,
  w: 300,
  h: 265,
  cache: null,
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  nx: 0.5,
  ny: 0.58,
  k: 16,
  scale: 1,
  hitT: -9,
  flash: 0,
  phase: 0,
};
const fishImg = new Image();
const bmpCache = new Map();
/* 把 SVG 先畫成一張圖存起來，之後每一格都直接貼這張，不用重新算 SVG */
function fishBitmap(w, h) {
  if (!fish.ok) return null;
  const d = Math.min(window.devicePixelRatio || 1, 2);
  const cw = Math.max(2, Math.round(w * d)),
    ch = Math.max(2, Math.round(h * d));
  const key = cw + "x" + ch;
  let c = bmpCache.get(key);
  if (!c) {
    c = document.createElement("canvas");
    c.width = cw;
    c.height = ch;
    c.getContext("2d").drawImage(fishImg, 0, 0, cw, ch);
    bmpCache.set(key, c);
    if (bmpCache.size > 8) bmpCache.delete(bmpCache.keys().next().value);
  }
  return c;
}
fishImg.onload = () => {
  fish.ok = true;
  fish.ar = (fishImg.naturalWidth || 950) / (fishImg.naturalHeight || 709);
  bmpCache.clear();
  W = 0; // 讓遊戲畫布下一格重新量尺寸
};
fishImg.onerror = () => {
  sys(
    "找不到木魚圖片：" +
      fishSrc +
      "。請確認 img 資料夾跟 woodenFish.html 放在同一層，檔名是 woodenFish.svg。",
    0,
  );
};
/* 墊子換色：墊子是 SVG 裡的 path-2（荷葉）和 path-18（木魚前面的小扇形）這兩層。有填 padColor 才會把它染色（保留原本的明暗） */
const wedgeSoft = 9; // 小扇形邊緣的柔化程度（數字越大越融入荷葉）
async function loadFishSvg() {
  if (!padColor) {
    fishImg.src = fishSrc;
    return;
  }
  try {
    const txt = await (await fetch(fishSrc)).text();
    const c = hexRgb(padColor).map((v) => (v / 255).toFixed(3)),
      k = 2.4 / 3;
    const filter =
      '<filter id="padTint" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="' +
      [
        c[0],
        c[0],
        c[0],
        0,
        0,
        c[1],
        c[1],
        c[1],
        0,
        0,
        c[2],
        c[2],
        c[2],
        0,
        0,
        0,
        0,
        0,
        1,
        0,
      ]
        .map((v, i) => (i % 5 < 3 && i < 15 ? (v * k).toFixed(3) : v))
        .join(" ") +
      '"/></filter>' +
      // 小扇形：染色後再模糊一點，邊緣和角角才會和荷葉融在一起
      '<filter id="padSoft" x="-15%" y="-40%" width="130%" height="180%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="' +
      [
        c[0],
        c[0],
        c[0],
        0,
        0,
        c[1],
        c[1],
        c[1],
        0,
        0,
        c[2],
        c[2],
        c[2],
        0,
        0,
        0,
        0,
        0,
        1,
        0,
      ]
        .map((v, i) => (i % 5 < 3 && i < 15 ? (v * k).toFixed(3) : v))
        .join(" ") +
      '"/><feGaussianBlur stdDeviation="' +
      wedgeSoft +
      '"/></filter>';
    const out = txt
      .replace(/(<svg[^>]*>)/, "$1<defs>" + filter + "</defs>")
      .replace('<g id="path-2"', '<g filter="url(#padTint)" id="path-2"')
      .replace('<g id="path-18"', '<g filter="url(#padSoft)" id="path-18"');
    fishImg.src = URL.createObjectURL(
      new Blob([out], { type: "image/svg+xml" }),
    );
  } catch (e) {
    fishImg.src = fishSrc;
  }
}
loadFishSvg();

function resizeStage() {
  const r = cv.getBoundingClientRect(),
    w = Math.round(r.width),
    h = Math.round(r.height);
  if (w < 2 || h < 2) return false;
  const d = Math.min(window.devicePixelRatio || 1, 2);
  if (w === W && h === H && d === dpr) return true;
  W = w;
  H = h;
  dpr = d;
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  fish.w = Math.min(W * 0.42, H * fishHeightRatio * fish.ar);
  fish.h = fish.w / fish.ar;
  fish.cache = fishBitmap(fish.w, fish.h);
  prevLuma = null;
  return true;
}
const bodyR = () => fish.h * fish.scale * bodyRK; // 木魚身體大概的半徑（圖片裡還有荷葉和小蓮花，所以比圖片小）
const bodyRK = 0.37; // 身體半徑 = 圖片高度 x 這個數字
const bodyDY = 0.155; // 木魚身體的中心比整張圖的中心高多少（圖片高度的比例）
const zoneR = () => bodyR() * zoneScale;
const edgePx = () => clamp(W * 0.036, 16, 80);

/* 木魚位置：用螢幕比例記，視窗縮放也不會跑掉 */
function sidePos(side) {
  if (side === "l") return { x: 0.26, y: 0.58 };
  if (side === "r") return { x: 0.74, y: 0.58 };
  return { x: 0.5, y: 0.58 };
}
function setFishTarget(side) {
  const p = sidePos(side);
  fish.nx = p.x;
  fish.ny = p.y;
  fish.k = 16;
}

/* ============================================================
   顆粒質感（節奏條裡的細顆粒）
   ============================================================ */
let grainPat = null;
(function buildGrain() {
  const n = 256,
    c = document.createElement("canvas");
  c.width = c.height = n;
  const x = c.getContext("2d"),
    im = x.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const v = Math.random() < 0.5 ? 0 : 255;
    im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v;
    im.data[i * 4 + 3] = Math.random() * 120;
  }
  x.putImageData(im, 0, 0);
  grainPat = g.createPattern(c, "repeat");
})();

/* ============================================================
   音效（全部用 Web Audio 合成，不需要音檔）
   ============================================================ */
let actx = null,
  busMusic = null,
  busSfx = null,
  noiseBuf = null;
function initAudio() {
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    actx = new AC();
    const comp = actx.createDynamicsCompressor();
    master = actx.createGain();
    master.gain.value = vol * 1.2;
    busMusic = actx.createGain();
    busMusic.gain.value = 0.55;
    busSfx = actx.createGain();
    busSfx.gain.value = 1;
    busMusic.connect(master);
    busSfx.connect(master);
    master.connect(comp);
    comp.connect(actx.destination);
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 0.5, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (actx.state === "suspended") actx.resume();
}
function env(gn, t, peak, attack, decay) {
  gn.gain.setValueAtTime(0.0001, t);
  gn.gain.exponentialRampToValueAtTime(peak, t + attack);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}
function noiseHit(t, type, freq, q, peak, decay, bus) {
  const src = actx.createBufferSource();
  src.buffer = noiseBuf;
  const f = actx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const gn = actx.createGain();
  env(gn, t, peak, 0.002, decay);
  src.connect(f);
  f.connect(gn);
  gn.connect(bus || busMusic);
  src.start(t, Math.random() * 0.2);
  src.stop(t + decay + 0.05);
}

/* 木魚「叩」 */
function knock(t, pm = 1, vol = 1) {
  // 空心木頭的「叩」：幾個固定音高的共鳴（不滑音，所以不會電子感）＋ 很短的木頭碰撞聲
  const f0 = 700 * pm * (1 + (Math.random() - 0.5) * 0.02); // 每次有一點點不同，比較像真的
  [
    [1, 0.9, 0.16],
    [1.58, 0.42, 0.1],
    [2.4, 0.25, 0.06],
    [3.7, 0.1, 0.035],
  ].forEach(([m, v, d]) => {
    const o = actx.createOscillator(),
      gn = actx.createGain();
    o.type = "sine";
    o.frequency.value = f0 * m;
    env(gn, t, v * vol, 0.0015, d);
    o.connect(gn);
    gn.connect(busSfx);
    o.start(t);
    o.stop(t + d + 0.08);
  });
  // 木頭的悶悶身體聲
  const ob = actx.createOscillator(),
    gb = actx.createGain();
  ob.type = "sine";
  ob.frequency.setValueAtTime(f0 * 0.42, t);
  ob.frequency.exponentialRampToValueAtTime(f0 * 0.36, t + 0.05);
  env(gb, t, 0.5 * vol, 0.002, 0.07);
  ob.connect(gb);
  gb.connect(busSfx);
  ob.start(t);
  ob.stop(t + 0.12);
  // 槌子碰到木頭的那一下（低通過的雜訊，不尖）
  noiseHit(t, "lowpass", 2400, 0.7, 0.35 * vol, 0.018, busSfx);
  noiseHit(t, "bandpass", 1300 * pm, 1.4, 0.2 * vol, 0.03, busSfx);
}
function bell(freq, vol = 0.16, dur = 2) {
  const t = actx.currentTime;
  [
    [1, 1],
    [2.0, 0.45],
    [2.76, 0.3],
    [5.4, 0.12],
  ].forEach(([m, v]) => {
    const o = actx.createOscillator(),
      gn = actx.createGain();
    o.type = "sine";
    o.frequency.value = freq * m;
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(vol * v, t + 0.01);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur / Math.sqrt(m));
    o.connect(gn);
    gn.connect(busSfx);
    o.start(t);
    o.stop(t + dur + 0.1);
  });
}
function tick() {
  const t = actx.currentTime,
    o = actx.createOscillator(),
    gn = actx.createGain();
  o.type = "sine";
  o.frequency.value = 880;
  env(gn, t, 0.12, 0.003, 0.12);
  o.connect(gn);
  gn.connect(busSfx);
  o.start(t);
  o.stop(t + 0.2);
}

/* 音樂：柔和的鋪底＋貝斯＋輕輕的五聲音階，速度不慢，但很安靜 */
function kick(t) {
  const o = actx.createOscillator(),
    gn = actx.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(130, t);
  o.frequency.exponentialRampToValueAtTime(44, t + 0.14);
  env(gn, t, 0.5, 0.004, 0.22);
  o.connect(gn);
  gn.connect(busMusic);
  o.start(t);
  o.stop(t + 0.3);
}
function bass(t, f, dur) {
  const o = actx.createOscillator(),
    lp = actx.createBiquadFilter(),
    gn = actx.createGain();
  o.type = "triangle";
  o.frequency.value = f;
  lp.type = "lowpass";
  lp.frequency.value = 420;
  env(gn, t, 0.4, 0.015, dur);
  o.connect(lp);
  lp.connect(gn);
  gn.connect(busMusic);
  o.start(t);
  o.stop(t + dur + 0.1);
}
function pluck(t, f, v) {
  const o = actx.createOscillator(),
    o2 = actx.createOscillator(),
    gn = actx.createGain();
  o.type = "triangle";
  o.frequency.value = f;
  o2.type = "sine";
  o2.frequency.value = f * 2;
  env(gn, t, v, 0.006, 0.4);
  o.connect(gn);
  o2.connect(gn);
  gn.connect(busMusic);
  o.start(t);
  o2.start(t);
  o.stop(t + 0.55);
  o2.stop(t + 0.55);
}
function pad(t, freqs, dur, vol) {
  freqs.forEach((f) =>
    [-5, 5].forEach((det) => {
      const o = actx.createOscillator(),
        gn = actx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      o.detune.value = det;
      gn.gain.setValueAtTime(0.0001, t);
      gn.gain.linearRampToValueAtTime(vol, t + dur * 0.4);
      gn.gain.linearRampToValueAtTime(0.0001, t + dur * 1.15);
      o.connect(gn);
      gn.connect(busMusic);
      o.start(t);
      o.stop(t + dur * 1.2);
    }),
  );
}
const chords = [
  // Am F C G
  { root: 110, pad: [220, 261.63, 329.63] },
  { root: 87.31, pad: [174.61, 220, 261.63] },
  { root: 130.81, pad: [261.63, 329.63, 392] },
  { root: 98, pad: [196, 246.94, 293.66] },
];
const scale = [440, 523.25, 587.33, 659.25, 783.99, 880]; // A 小調五聲音階
const melody = [
  // -1 = 休息
  [0, -1, 2, -1, 3, -1, 2, -1],
  [4, -1, 3, -1, 2, -1, 0, -1],
  [2, -1, 3, -1, 4, -1, 5, -1],
  [3, -1, 2, -1, 0, -1, 2, 3],
];

/* ============================================================
   時間軸：把 sections 展開成「每個節拍的時間」和「每個事件的時間」
   ============================================================ */
const barDur = (60 / bpm) * 4; // 一小節幾秒（4 拍）
const eighth = barDur / 8;
let tl = null;
function buildTimeline() {
  const bars = [],
    notes = [],
    events = [];
  let bar = 0;
  sections.forEach((sec) => {
    const start = bar;
    const count = sec.type === "play" ? sec.pattern.length : sec.bars;
    for (let i = 0; i < count; i++) {
      bars.push({ type: sec.type, level: sec.level || 0 });
      if (sec.type === "play") {
        const pat = sec.pattern[i];
        for (let s = 0; s < 8; s++) {
          if (pat[s] === "x")
            notes.push({
              t: (bar * 8 + s) * eighth,
              level: sec.level,
              side: sec.side,
              done: false,
            });
        }
      }
      bar++;
    }
    if (sec.events)
      sec.events.forEach((ev) =>
        events.push({ ...ev, t: (start + ev.at) * barDur }),
      );
  });
  events.sort((a, b) => a.t - b.t);
  const spans = {};
  bars.forEach((b, i) => {
    if (!b.level) return;
    const s = spans[b.level] || (spans[b.level] = [i * barDur, i * barDur]);
    s[1] = (i + 1) * barDur;
  });
  tl = { bars, notes, events, spans, totalBars: bar, total: bar * barDur };
}

function playSlot(slot, t) {
  const bar = Math.floor(slot / 8),
    s = slot % 8;
  const info = tl.bars[bar];
  if (!info) return;
  const chord = chords[bar % 4];
  if (bar === tl.totalBars - 1) {
    // 最後一小節：一個長長的和弦
    if (s === 0) {
      pad(t, chord.pad, barDur * 1.6, 0.05);
      bass(t, chord.root, barDur);
      bell(440, 0.18, 3.2);
      bell(659.25, 0.1, 3.2);
    }
    return;
  }
  if (s === 0) pad(t, chord.pad, barDur, 0.034);
  if (bar > 0 && (s === 0 || s === 4)) {
    kick(t);
    bass(t, chord.root, eighth * 3);
  }
  noiseHit(t, "highpass", 7500, 0.7, s % 2 ? 0.03 : 0.05, 0.04, busMusic);
  const m = melody[bar % 4][s];
  if (m >= 0 && bar > 0) pluck(t, scale[m], info.type === "play" ? 0.055 : 0.1);
}

let songStart = 0,
  nextSlot = 0,
  schedTimer = null;
function scheduler() {
  const ahead = actx.currentTime + 0.25,
    total = tl.totalBars * 8;
  while (nextSlot < total) {
    const t = songStart + nextSlot * eighth;
    if (t > ahead) break;
    playSlot(nextSlot, t);
    nextSlot++;
  }
}
const stopMusic = () => {
  clearInterval(schedTimer);
  schedTimer = null;
};
const songTime = () => (actx ? actx.currentTime - songStart : 0);

/* ============================================================
   鏡頭與手部偵測
   ============================================================ */
let inputMode = "pointer"; // hand（手部偵測）| motion（動作偵測，備用）| pointer（滑鼠、觸控）
let camOn = false,
  handLm = null,
  lastVideoTime = -1,
  lastHandSeen = 0;

function camErrorMessage(e) {
  if (
    !navigator.mediaDevices ||
    !navigator.mediaDevices.getUserMedia ||
    !window.isSecureContext
  ) {
    return "目前的網址不能使用鏡頭。請用 VS Code 的 Live Server（http://127.0.0.1:5500）開啟，不要直接雙擊 html 檔。可以改用滑鼠或觸控玩。";
  }
  switch (e && e.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "鏡頭權限被擋住了。請點網址列左邊的鎖頭，把鏡頭改成「允許」，再重新整理。可以改用滑鼠或觸控玩。";
    case "NotFoundError":
    case "OverconstrainedError":
      return "找不到可用的鏡頭。可以改用滑鼠或觸控玩。";
    case "NotReadableError":
    case "AbortError":
      return "鏡頭正在被其他程式使用（Zoom、Teams 或另一個分頁），請先關掉再試。可以改用滑鼠或觸控玩。";
    default:
      return (
        "無法開啟鏡頭（" +
        ((e && e.name) || "未知錯誤") +
        "）。可以改用滑鼠或觸控玩。"
      );
  }
}
async function startCamera() {
  if (video.srcObject) return;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: "user",
        width: { ideal: 640 },
        height: { ideal: 480 },
      },
      audio: false,
    });
  } catch (e1) {
    if (
      e1 &&
      (e1.name === "OverconstrainedError" || e1.name === "NotFoundError")
    ) {
      stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
    } else throw e1;
  }
  video.srcObject = stream;
  await video.play();
}
async function loadHands() {
  if (handLm) return;
  const mod = await import(mpUrl + "/+esm");
  const fileset = await mod.FilesetResolver.forVisionTasks(mpUrl + "/wasm");
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: handModelUrl, delegate },
    runningMode: "VIDEO",
    numHands: 2,
    minHandDetectionConfidence: 0.4,
    minHandPresenceConfidence: 0.4,
    minTrackingConfidence: 0.4,
  });
  try {
    handLm = await mod.HandLandmarker.createFromOptions(fileset, opts("GPU"));
  } catch (e) {
    handLm = await mod.HandLandmarker.createFromOptions(fileset, opts("CPU"));
  }
}
function stopCamera() {
  const s = video.srcObject;
  if (s) s.getTracks().forEach((t) => t.stop());
  video.srcObject = null;
  camOn = false;
}

/* ---- 敲擊偵測：筆尖「往下揮、然後停住」= 敲一下 ----
   每隻手各自追蹤。筆尖位置 = 食指尖再往前延伸一點（拿筆時筆尖在指尖前面）。 */
const trackers = new Map();
const strikeSpeed = () => H * clamp(0.85 - 0.08 * setting.sens, 0.1, 0.8); // 揮下去至少多快（像素/秒）
const minTravel = () => H * 0.01; // 至少揮下去多遠

function segDist(ax, ay, bx, by, px, py) {
  const dx = bx - ax,
    dy = by - ay,
    L = dx * dx + dy * dy;
  const t = L ? clamp(((px - ax) * dx + (py - ay) * dy) / L, 0, 1) : 0;
  return Math.hypot(ax + dx * t - px, ay + dy * t - py);
}
function updateTracker(key, x, y, tMs) {
  // 最簡單的規則：筆尖「進到圈圈裡」或「在圈圈裡往下動一下」就算敲一下（中間隔一小段時間，避免連算好幾下）
  let tr = trackers.get(key);
  if (!tr || tMs - tr.seen > 400) {
    tr = {
      x,
      y,
      sx: x,
      sy: y,
      py: y,
      vy: 0,
      state: "idle",
      inside: false,
      coolUntil: 0,
      seen: tMs,
      lastT: tMs,
    };
    trackers.set(key, tr);
    return null;
  }
  const dt = Math.max(0.008, (tMs - tr.lastT) / 1000);
  tr.lastT = tMs;
  tr.seen = tMs;
  const ox = tr.sx,
    oy = tr.sy;
  tr.sx += (x - tr.sx) * 0.8;
  tr.sy += (y - tr.sy) * 0.8;
  const vy = (tr.sy - tr.py) / dt;
  tr.py = tr.sy;
  tr.vy = tr.vy * 0.4 + vy * 0.6;
  tr.x = tr.sx;
  tr.y = tr.sy;
  const d = segDist(ox, oy, tr.sx, tr.sy, fish.x, fish.y);
  const inside = d <= zoneR();
  const goingDown = tr.vy > H * 0.2; // 只要有一點往下就好
  let strike = null;
  if (inside && tMs >= tr.coolUntil && (!tr.inside || goingDown)) {
    strike = { minD: d };
    tr.coolUntil = tMs + 350;
  }
  tr.inside = inside;
  tr.state = inside ? "down" : "idle";
  return strike;
}

/* ---- 偵測筆、筷子這類棒狀物 ----
   手部偵測只知道手在哪裡，不知道手上拿了什麼。所以多做兩件事：
   1) 手握著東西時：在「手指前方」找有在動的點，離手掌最遠的那個點就是棒子的尖端。
   2) 畫面裡看不到手（只露出一根棒子）時：改成偵測木魚範圍內有沒有東西在動。
   座標都用「左右鏡像後、0~1」的畫面座標。 */
/* 一次只追一個點：食指的指尖，或是筆的尖端，擇一。
   倒數 3、2、1 的時候先看你的手勢：食指伸直 = 用手指；握著東西 = 用筆。決定之後整局都只追那一個點，
   不會再在指尖和筆尖之間跳來跳去。（也可以在「感應設定」手動指定） */
let gripLocked = false;
let grip = "finger"; // 這一局鎖定的偵測方式：finger | pen
let gripSamples = []; // 倒數時收集的手勢數值
function gripRatio(lm) {
  // 食指伸多直：指尖到手腕的距離 ÷ 手掌長度。伸直約 1.9 以上，握拳或握筆約 1.0~1.5
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  return d(lm[8], lm[0]) / Math.max(0.01, d(lm[9], lm[0]));
}
function lockGrip() {
  if (setting.grip !== "auto") grip = setting.grip;
  else if (gripSamples.length >= 4) {
    const a = gripSamples.slice().sort((x, y) => x - y),
      med = a[a.length >> 1];
    grip = med >= 1.7 ? "finger" : "pen";
  } else grip = "finger"; // 倒數時沒看到手，就先用手指
  penPos.has = false;
  penSeen = 0;
  sys(
    grip === "pen" ? "偵測到：拿著筆，追蹤筆尖" : "偵測到：伸出食指，追蹤指尖",
    1800,
  );
}
let penSeen = 0;

function grabLuma() {
  // 把目前的鏡頭畫面縮小成灰階格子（已左右鏡像）
  sg.save();
  sg.translate(GW, 0);
  sg.scale(-1, 1);
  sg.drawImage(video, 0, 0, GW, GH);
  sg.restore();
  const d = sg.getImageData(0, 0, GW, GH).data,
    n = GW * GH,
    cur = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4)
    cur[i] = (d[p] * 77 + d[p + 1] * 150 + d[p + 2] * 29) >> 8;
  return cur;
}
/* 筆尖：不再用畫面變化去猜（背景、身體一動就會亂跳），改成用手的骨架算。
   握著筆的時候，筆通常是從拳頭朝「手腕 → 手掌」的方向伸出去，所以筆尖 = 手掌中心往前延伸 penLen 倍手掌長度，
   再做平滑。這樣筆尖會穩穩地跟著手動，不會亂晃。覺得筆尖位置太近或太遠，就調 penLen。 */
const penLen = 1.7;
const penPos = { x: 0, y: 0, has: false };
function updatePenTip(lm, tMs) {
  const C = { x: 1 - lm[9].x, y: lm[9].y },
    Wr = { x: 1 - lm[0].x, y: lm[0].y };
  const vx = C.x - Wr.x,
    vy = C.y - Wr.y;
  const tx = C.x + vx * penLen,
    ty = C.y + vy * penLen;
  const k = penPos.has && tMs - penSeen < 400 ? 0.45 : 1; // 平滑：越小越穩、越大越跟手
  penPos.x = penPos.has && k < 1 ? penPos.x + (tx - penPos.x) * k : tx;
  penPos.y = penPos.has && k < 1 ? penPos.y + (ty - penPos.y) * k : ty;
  penPos.has = true;
  penSeen = tMs;
  return { x: penPos.x, y: penPos.y };
}

function handStep(tMs) {
  if (inputMode !== "hand" || !handLm || video.readyState < 2) return;
  if (video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;
  let res;
  try {
    res = handLm.detectForVideo(video, tMs);
  } catch (e) {
    return;
  }
  const lms = (res && res.landmarks) || [];
  const names = (res && (res.handednesses || res.handedness)) || [];
  if (lms.length) lastHandSeen = tMs;

  if (!lms.length) {
    // 看不到手
    if (setting.alone && tMs - lastHandSeen > 350)
      motionCore(tMs, false); // 預設關閉：背景有東西在動會被當成敲
    else prevLuma = null;
    return;
  }
  if (state === "count" && gripSamples.length < 60)
    gripSamples.push(gripRatio(lms[0]));
  const usePen = grip === "pen";
  const cur = null;
  // 只追一隻手（畫面裡最前面、最大的那隻），避免兩隻手造成亂跳
  let idx = 0,
    big = -1;
  lms.forEach((lm, i) => {
    const sz = Math.hypot(lm[0].x - lm[9].x, lm[0].y - lm[9].y);
    if (sz > big) {
      big = sz;
      idx = i;
    }
  });
  const lm = lms[idx];
  const key =
    (names[idx] && names[idx][0] && names[idx][0].categoryName) || "h";
  let sx, sy;
  if (usePen) {
    const p = updatePenTip(lm, tMs);
    sx = clamp(p.x, -0.15, 1.15) * W;
    sy = clamp(p.y, -0.15, 1.15) * H;
  } else {
    const tip = lm[8],
      mcp = lm[5];
    const nx = clamp(tip.x + (tip.x - mcp.x) * tipExtend, -0.15, 1.15);
    const ny = clamp(tip.y + (tip.y - mcp.y) * tipExtend, -0.15, 1.15);
    sx = (1 - nx) * W;
    sy = ny * H; // 左右鏡像，像照鏡子
  }
  const strike = updateTracker(key, sx, sy, tMs);
  if (strike) {
    const r = zoneR();
    onStrike(
      strike.minD <= r,
      strike.minD <= r * nearScale,
      setting.latency / 1000,
      { x: sx, y: sy },
    );
  }
  prevLuma = cur;
}

/* ---- 備用：手部偵測載入失敗時，改用「判定範圍裡有東西在動」 ---- */
const sc = document.createElement("canvas");
const sg = sc.getContext("2d", { willReadFrequently: true });
const GW = 64,
  GH = 48;
sc.width = GW;
sc.height = GH;
let prevLuma = null,
  motionArmed = true,
  motionCoolUntil = 0;
const motionTip = { has: false, x: 0, y: 0, seen: 0 };
function setupGrid() {
  prevLuma = null;
}
const motionThreshold = () => Math.max(3, Math.round(20 - setting.sens * 1.7));

function motionStep(tMs) {
  if (inputMode !== "motion" || video.readyState < 2) return;
  if (video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;
  motionCore(tMs, true);
}
function motionCore(tMs, showDot) {
  // 木魚範圍內「有東西在動」就算敲（手、筆、筷子都可以）
  const cur = grabLuma(),
    n = GW * GH;
  if (prevLuma) {
    const cw = W / GW,
      ch = H / GH,
      r = zoneR() * 1.1;
    let cnt = 0,
      sx = 0,
      sy = 0,
      all = 0;
    for (let i = 0; i < n; i++) {
      if (Math.abs(cur[i] - prevLuma[i]) <= 28) continue;
      all++;
      const x = ((i % GW) + 0.5) * cw,
        y = (((i / GW) | 0) + 0.5) * ch;
      if (Math.hypot(x - fish.x, y - fish.y) <= r) {
        cnt++;
        sx += x;
        sy += y;
      }
    }
    if (all > n * 0.3) cnt = 0; // 整個畫面都在變（曝光跳動）就忽略
    if (cnt > 0) {
      motionTip.has = true;
      motionTip.x = sx / cnt;
      motionTip.y = sy / cnt;
      motionTip.seen = tMs;
    }
    const thr = motionThreshold();
    if (!motionArmed && cnt <= thr * 0.3) motionArmed = true;
    if (motionArmed && cnt >= thr && tMs >= motionCoolUntil) {
      motionArmed = false;
      motionCoolUntil = tMs + hitCooldownMs;
      onStrike(true, true, setting.latency / 1000);
    }
  }
  prevLuma = cur;
}

/* ============================================================
   小特效：漣漪、顆粒、飄出來的字
   ============================================================ */
class Fx {
  constructor() {
    this.rings = [];
    this.grains = [];
  }
  clear() {
    this.rings.length = 0;
    this.grains.length = 0;
  }
  ring(x, y, r) {
    this.rings.push({ x, y, r, life: 1 });
  }
  burst(x, y, n, k = 1) {
    const cols = [[255, 255, 255], pal.a, pal.b, pal.c, pal.d];
    for (let i = 0; i < n && this.grains.length < 500; i++) {
      const a = Math.random() * 6.2832,
        sp = (80 + Math.random() * 280) * k;
      this.grains.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 60 * k,
        life: 1,
        dec: 1.2 + Math.random(),
        s: (1.5 + Math.random() * 2.5) * Math.max(0.7, k),
        c: cols[(Math.random() * cols.length) | 0],
      });
    }
  }
  step(dt, grow) {
    const drag = Math.exp(-2 * dt);
    for (let i = this.grains.length - 1; i >= 0; i--) {
      const p = this.grains[i];
      p.life -= p.dec * dt;
      if (p.life <= 0) {
        this.grains.splice(i, 1);
        continue;
      }
      p.vx *= drag;
      p.vy = p.vy * drag + 140 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const o = this.rings[i];
      o.life -= dt * 1.8;
      o.r += dt * grow;
      if (o.life <= 0) this.rings.splice(i, 1);
    }
  }
  draw(c) {
    for (const o of this.rings) {
      c.strokeStyle = `rgba(255,255,255,${o.life * 0.5})`;
      c.lineWidth = 1.5 * o.life + 0.5;
      c.beginPath();
      c.arc(o.x, o.y, o.r, 0, 6.2832);
      c.stroke();
    }
    for (const p of this.grains) {
      c.fillStyle = rgba(p.c, Math.min(1, p.life * 1.3));
      c.fillRect(p.x, p.y, p.s, p.s);
    }
  }
}

/* Perfect / +1 / 差一點！/ miss：用 HTML 文字，字體才會跟其他地方一樣 */
function popup(layer, text, kind, x, y) {
  const el = document.createElement("div");
  el.className = "popup popup" + kind[0].toUpperCase() + kind.slice(1);
  el.textContent = text;
  el.style.left = x + "px";
  el.style.top = y + "px";
  layer.appendChild(el);
  el.addEventListener("animationend", () => el.remove());
  while (layer.children.length > 14) layer.firstChild.remove();
}

/* ============================================================
   繪圖零件：光暈、木魚、棒子
   ============================================================ */
const grainDots = (() => {
  // 光暈的顆粒（位置固定，只算一次）
  const arr = [];
  let seed = 12345;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1300; i++) {
    const rad = 0.3 + 0.7 * Math.sqrt(rnd());
    arr.push({
      ang: rnd() * 6.2832,
      rad,
      th: rnd() * 0.75,
      s: 0.8 + rnd() * rnd() * 2.6,
      a: (0.35 + 0.6 * rnd()) * (1.15 - rad * 0.6),
      ph: rnd() * 6.28,
      sp: 0.6 + rnd() * 1.2,
      c: (rnd() * 5) | 0,
    });
  }
  return arr;
})();
function drawGlowAt(c, w, h, cx, cy, R, ts, gl, o = {}) {
  if (gl < 0.01) return;
  c.save();
  c.globalCompositeOperation = "lighter";
  if (o.full) {
    c.fillStyle = rgba(pal.a, 0.09 * gl);
    c.fillRect(0, 0, w, h);
  } // 整個畫面微微泛光

  const r1 = R * (1.0 + 0.6 * gl); // 顆粒散開的範圍（不用霧狀漸層，只留顆粒）
  // 顆粒光暈：越亮，出現的顆粒越多，慢慢轉動、一閃一閃（沒有線條）
  const cols = [pal.a, pal.b, pal.c, pal.d, [255, 255, 255]];
  for (const d of grainDots) {
    const k = clamp((gl - d.th) / 0.25, 0, 1);
    if (k <= 0) continue;
    const ang = d.ang + ts * 0.00002 * (1.4 - d.rad);
    const rr = r1 * d.rad;
    const tw = 0.55 + 0.45 * Math.sin(ts * 0.0016 * d.sp + d.ph);
    c.fillStyle = rgba(cols[d.c], d.a * k * tw);
    c.fillRect(
      cx + Math.cos(ang) * rr - d.s / 2,
      cy + Math.sin(ang) * rr * 0.92 - d.s / 2,
      d.s,
      d.s,
    );
  }
  if (o.motes) {
    // 往上飄的光點
    for (const m of motes) {
      c.fillStyle = rgba(
        m.c,
        (0.35 + 0.35 * Math.sin(m.ph)) * Math.min(1, gl * 1.3),
      );
      c.fillRect(m.x, m.y, m.s, m.s);
    }
  }
  c.restore();
}

/* 木魚：敲到時壓扁一下（照你做的 mov 動畫：高度約 -7%、寬度約 +2%，0.2 秒內回彈） */
function drawFishSprite(c, bmp, x, y, w, h, o) {
  const k = performance.now() / 1000 - (o.hitT === undefined ? -9 : o.hitT);
  const pulse = k >= 0 && k < 0.22 ? Math.sin((Math.PI * k) / 0.22) : 0;
  const bob = Math.sin((o.phase || 0) * 1.6) * h * 0.012;
  c.save();
  c.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
  c.translate(x, y + h / 2 + bob - h * 0.017 * pulse);
  c.scale(1 + 0.02 * pulse, 1 - 0.07 * pulse);
  const ga = o.glow || 0;

  if (bmp) c.drawImage(bmp, -w / 2, -h, w, h);
  else {
    // 圖還沒載入時的暫代
    const gr = c.createRadialGradient(0, -h * 0.6, 4, 0, -h * 0.5, w * 0.5);
    gr.addColorStop(0, "#ccc");
    gr.addColorStop(1, "#555");
    c.fillStyle = gr;
    c.beginPath();
    c.ellipse(0, -h * 0.5, w * 0.45, h * 0.45, 0, 0, 6.2832);
    c.fill();
  }
  c.restore();
}

/* 前導動畫裡的那支棒子（筆、筷子） */
function drawStick(c, tipX, tipY, fw, fh, alpha) {
  const hx = tipX + fw * 0.2,
    hy = tipY - fh * 0.3;
  const gr = c.createLinearGradient(hx, hy, tipX, tipY);
  gr.addColorStop(0, "rgba(110,110,110,.95)");
  gr.addColorStop(1, "rgba(255,255,255,.98)");
  c.save();
  c.globalAlpha = alpha;
  c.strokeStyle = gr;
  c.lineWidth = Math.max(7, fh * 0.045);
  c.lineCap = "round";
  c.shadowColor = "rgba(255,255,255,.35)";
  c.shadowBlur = 14;
  c.beginPath();
  c.moveTo(hx, hy);
  c.lineTo(tipX, tipY);
  c.stroke();
  c.restore();
}

/* ============================================================
   前導動畫（三幕）：1 拿起筆 → 2 對準木魚敲下去 → 3 敲中就功德 +1，光慢慢亮起來。
   前導畫面和「說明／導覽」都用這個
   ============================================================ */
const handImg = new Image();
handImg.src = "img/handPen.svg";
const HAND = {
  tipX: 42,
  tipY: 61,
  wristX: 575,
  wristY: 400,
  w: 611.5,
  h: 612.33,
}; // 手的圖：筆尖和手腕在圖裡的位置

class FishIntro {
  constructor(canvas, capEl) {
    this.cv = canvas;
    this.c = canvas.getContext("2d");
    this.cap = capEl;
    this.fx = new Fx();
    this.W = 0;
    this.H = 0;
    this.dpr = 1;
    this.reset();
  }
  reset() {
    this.scene = -1;
    this.t0 = performance.now() / 1000;
    this.prevTp = 0;
    this.glow = 0;
    this.hitT = -9;
    this.flash = 0;
    this.lastK = -1;
    this.fx.clear();
  }
  resize() {
    const r = this.cv.getBoundingClientRect(),
      w = Math.round(r.width),
      h = Math.round(r.height);
    if (w < 2 || h < 2) return false;
    const d = Math.min(window.devicePixelRatio || 1, 2);
    if (w === this.W && h === this.H && d === this.dpr) return true;
    this.W = w;
    this.H = h;
    this.dpr = d;
    this.cv.width = Math.round(w * d);
    this.cv.height = Math.round(h * d);
    return true;
  }
  caption(i) {
    const el = this.cap;
    el.classList.add("out");
    setTimeout(() => {
      el.textContent = CAPS[i];
      el.classList.remove("out");
    }, 300);
  }
  frame(now, dt) {
    if (!this.resize()) return;
    const c = this.c,
      W = this.W,
      H = this.H;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = 1;
    c.clearRect(0, 0, W, H);

    const total = SCENE_SEC[0] + SCENE_SEC[1] + SCENE_SEC[2],
      tp = (now - this.t0) % total;
    const s1 = SCENE_SEC[0],
      s2 = s1 + SCENE_SEC[1];
    const sc = tp < s1 ? 0 : tp < s2 ? 1 : 2;
    if (tp < this.prevTp) {
      this.fx.clear();
      this.glow = 0;
      this.lastK = -1;
      this.scene = -1;
    } // 重頭開始
    this.prevTp = tp;
    if (sc !== this.scene) {
      this.scene = sc;
      this.caption(sc);
    }

    const fw = Math.min(W * 0.62, H * 0.56 * fish.ar),
      fh = fw / fish.ar,
      cx = W / 2;
    const bc = { x: cx, y: H * 0.64 },
      br = fh * bodyRK; // 木魚身體的中心和半徑
    const T = { x: cx, y: bc.y - br * 1.08 }; // 珠子落下的位置
    const r = Math.max(6, br * 0.12),
      y0 = H * 0.05,
      FALL = 1.7;
    // 珠子落到圈圈的時間：第一幕 2 顆（只有漣漪）、第三幕 3 顆（有人敲，木魚叩一下）
    const LAND = [
      [2.2, 0],
      [3.2, 0],
      [s2 + 1.7, 1],
      [s2 + 2.7, 1],
      [s2 + 3.7, 1],
    ];
    // 第一幕、第三幕有木魚；第二幕只有手
    const fa =
      tp < s1
        ? 1
        : tp < s2
          ? 1 - ss(clamp((tp - s1) / 0.4, 0, 1))
          : ss(clamp((tp - s2) / 0.5, 0, 1));

    LAND.forEach(([L, hit], k) => {
      if (k > this.lastK && tp >= L) {
        // 珠子落到圈圈
        this.lastK = k;
        this.fx.ring(T.x, T.y, br * 0.22);
        if (hit) {
          this.hitT = performance.now() / 1000;
          this.flash = 0.9;
          this.fx.ring(bc.x, bc.y, br * 1.05);
          this.fx.burst(bc.x, bc.y - br * 0.1, 9, 0.7);
          popup(
            this.cv.parentNode,
            "+1",
            "hit",
            this.cv.offsetLeft + bc.x + br * 1.15,
            this.cv.offsetTop + bc.y - br * 0.35,
          );
        }
      }
    });
    this.flash *= Math.exp(-dt * 6);
    this.glow = sc === 2 ? ss(clamp((tp - s2) / 3.6, 0, 1)) * 0.9 : 0;
    this.fx.step(dt, W * 0.2);

    if (fa > 0.01) {
      c.save();
      c.globalAlpha = fa;
      drawGlowAt(c, W, H, bc.x, bc.y, fh * 0.8, now * 1000, this.glow, {});
      drawFishSprite(c, fishBitmap(fw, fh), cx, bc.y + fh * bodyDY, fw, fh, {
        hitT: this.hitT,
        phase: now,
        glow: Math.max(this.flash, this.glow * 0.6),
      });
      c.strokeStyle = "rgba(255,255,255,.55)";
      c.lineWidth = 1.6; // 圈圈
      c.beginPath();
      c.ellipse(T.x, T.y, r * 1.55, r * 1.55 * 0.42, 0, 0, 6.2832);
      c.stroke();
      c.strokeStyle = "rgba(255,255,255,.18)";
      c.lineWidth = 1;
      c.beginPath();
      c.ellipse(T.x, T.y, r * 2.4, r * 2.4 * 0.42, 0, 0, 6.2832);
      c.stroke();
      LAND.forEach(([L]) => {
        // 珠子
        const d = L - tp;
        if (d > FALL || d < 0) return;
        const y = T.y - (d / FALL) * (T.y - y0),
          a = clamp((FALL - d) / 0.35, 0, 1) * fa;
        c.globalAlpha = a;
        c.globalCompositeOperation = "lighter";
        drawBead(c, T.x, y, r, false);
        c.globalCompositeOperation = "source-over";
      });
      c.restore();
      this.fx.draw(c);
    }

    // 第二幕：只有拿筆的手，示範「往下敲」的動作（手不翻轉，以手腕為軸，筆尖往下揮）
    const handA =
      sc === 1
        ? ss(clamp((tp - s1 - 0.2) / 0.4, 0, 1)) *
          (1 - ss(clamp((tp - (s2 - 0.4)) / 0.4, 0, 1)))
        : 0;
    if (handA > 0.01 && handImg.complete && handImg.naturalWidth) {
      const k = (Math.min(W, H) * 0.47) / 551.5;
      const P = { x: W * 0.76, y: H * 0.54 }; // 手腕的位置（旋轉的中心）
      const tipRel = {
        x: (HAND.tipX - HAND.wristX) * k,
        y: (HAND.tipY - HAND.wristY) * k,
      };
      const PERIOD = 1.2,
        u = ((tp - s1) % PERIOD) / PERIOD;
      const up = 0.12,
        down = -0.62; // 筆尖舉起來 / 敲下去 的角度
      const f =
        u < 0.4
          ? 0
          : u < 0.58
            ? Math.pow((u - 0.4) / 0.18, 2)
            : u < 0.68
              ? 1
              : 1 - ss((u - 0.68) / 0.32);
      const th = lerp(up, down, f);
      const rot = (a, p) => ({
        x: p.x * Math.cos(a) - p.y * Math.sin(a),
        y: p.x * Math.sin(a) + p.y * Math.cos(a),
      });
      c.save();
      c.globalAlpha = handA;
      const R = Math.hypot(tipRel.x, tipRel.y); // 筆尖走的弧線（虛線）
      const a0 = Math.atan2(tipRel.y, tipRel.x);
      c.strokeStyle = "rgba(255,255,255,.28)";
      c.lineWidth = 1.3;
      c.setLineDash([2, 9]);
      c.lineCap = "round";
      c.beginPath();
      c.arc(P.x, P.y, R, a0 + down, a0 + up);
      c.stroke();
      c.setLineDash([]);
      c.translate(P.x, P.y);
      c.rotate(th);
      c.scale(k, k);
      c.drawImage(handImg, -HAND.wristX, -HAND.wristY, HAND.w, HAND.h);
      c.restore();
      if (u >= 0.58 && u < 1) {
        // 敲到的那一下：筆尖旁邊散開兩圈漣漪
        const tip = rot(down, tipRel),
          q = (u - 0.58) / 0.42;
        c.save();
        for (let i = 0; i < 2; i++) {
          const qq = clamp(q * 1.2 - i * 0.2, 0, 1);
          c.strokeStyle = `rgba(255,255,255,${0.6 * (1 - qq) * handA})`;
          c.lineWidth = 1.5;
          c.beginPath();
          c.ellipse(
            P.x + tip.x,
            P.y + tip.y,
            8 + qq * 40,
            (8 + qq * 40) * 0.42,
            0,
            0,
            6.2832,
          );
          c.stroke();
        }
        c.restore();
      }
    }

    {
      // 四周柔柔淡出，看不到方框的邊
      const m = Math.min(W, H) / 2,
        vg = c.createRadialGradient(W / 2, H / 2, m * 0.5, W / 2, H / 2, m);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(0,0,0,1)");
      c.globalCompositeOperation = "destination-out";
      c.fillStyle = vg;
      c.fillRect(0, 0, W, H);
      c.globalCompositeOperation = "source-over";
    }
    if (sc === 2) {
      // 結尾慢慢淡出，下一輪才不會突然跳掉
      const fade = ss(clamp((tp - (total - 0.5)) / 0.5, 0, 1));
      if (fade > 0) {
        c.globalCompositeOperation = "destination-out";
        c.globalAlpha = fade;
        c.fillStyle = "#000";
        c.fillRect(0, 0, W, H);
        c.globalAlpha = 1;
        c.globalCompositeOperation = "source-over";
      }
    }
  }
}
const intro = new FishIntro($("introCanvas"), $("introCaption"));
const guide = new FishIntro($("guideCanvas"), $("guideCaption"));

/* ============================================================
   遊戲畫面的繪圖
   ============================================================ */
function roundRect(x, y, w, h, r) {
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r);
  else g.rect(x, y, w, h);
}

/* 節拍：像水滴一樣，圓珠從上面掉下來，落在木魚頭頂上方的圈圈裡，這時候就敲。
   珠子不會蓋到木魚的臉；木魚在左邊、中間還是右邊，珠子就從那一邊掉下來，眼睛只要看著木魚就好 */
function laneTop() {
  return Math.max(H * 0.15, 104);
}
function targetOf(side) {
  // 珠子落下的位置：木魚頭頂上方一點
  const p = sidePos(side),
    br = bodyR();
  return { x: p.x * W, y: p.y * H - br * 1.08 };
}
/* 珠子：霧霧的、邊緣羽化的光珠（沒有硬邊、沒有反光點，不像塑膠） */
function drawBead(c, x, y, r, missed) {
  const hl = c.createRadialGradient(x, y, r * 0.4, x, y, r * 2.8); // 外圍光暈
  hl.addColorStop(0, missed ? "rgba(200,200,200,.16)" : rgba(pal.b, 0.34));
  hl.addColorStop(1, rgba(pal.b, 0));
  const keep = c.globalCompositeOperation;
  c.globalCompositeOperation = "lighter";
  c.fillStyle = hl;
  c.beginPath();
  c.arc(x, y, r * 2.8, 0, 6.2832);
  c.fill();
  c.globalCompositeOperation = "source-over"; // 珠身用一般疊法，才不會亮到變成燈泡
  const R = r * 1.18;
  const pg = c.createRadialGradient(x, y, 0, x, y, R); // 珠身：中心亮、邊緣慢慢融掉
  if (missed) {
    pg.addColorStop(0, "rgba(215,215,215,.7)");
    pg.addColorStop(0.6, "rgba(160,160,160,.45)");
    pg.addColorStop(1, "rgba(120,120,120,0)");
  } else {
    pg.addColorStop(0, "rgba(246,236,228,.92)");
    pg.addColorStop(0.4, rgba(pal.b, 0.85));
    pg.addColorStop(0.72, rgba(pal.c, 0.5));
    pg.addColorStop(1, rgba(pal.c, 0));
  }
  c.fillStyle = pg;
  c.beginPath();
  c.arc(x, y, R, 0, 6.2832);
  c.fill();
  // 珠子表面的細顆粒（位置跟著珠子，看起來像霧面）
  let sd = (((x * 7 + y * 13) | 0) % 997) + 1;
  c.fillStyle = missed ? "rgba(255,255,255,.18)" : "rgba(255,255,255,.4)";
  for (let i = 0; i < 9; i++) {
    sd = (sd * 16807) % 2147483647;
    const a = (sd % 628) / 100;
    sd = (sd * 16807) % 2147483647;
    const d = Math.sqrt((sd % 1000) / 1000) * R * 0.78;
    c.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.2, 1.2);
  }
  c.globalCompositeOperation = keep;
}
function drawFall(t) {
  const br = bodyR(),
    r = Math.max(10, br * 0.12),
    y0 = laneTop();
  const lanes = {};
  const fishSide = fish.nx < 0.4 ? "l" : fish.nx > 0.6 ? "r" : "c";
  lanes[fishSide] = 0.35;
  for (const n of tl.notes) {
    const dt = n.t - t;
    if (dt > approachSec) break;
    if (dt < -0.4 || n.done) continue;
    const k = n.side || "c";
    lanes[k] = Math.max(
      lanes[k] || 0,
      0.35 + 0.65 * clamp(1 - Math.max(dt, 0) / approachSec, 0, 1),
    );
  }
  g.save();
  for (const side in lanes) {
    // 一條很細的線 + 落點的圈圈（像水面的漣漪）
    const T = targetOf(side),
      a = lanes[side];
    const bg = g.createLinearGradient(0, y0, 0, T.y);
    bg.addColorStop(0, "rgba(255,255,255,0)");
    bg.addColorStop(1, `rgba(255,255,255,${0.22 * a})`);
    g.strokeStyle = bg;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(T.x, y0);
    g.lineTo(T.x, T.y - r * 1.6);
    g.stroke();
    const fl = side === fishSide ? clamp(fish.flash, 0, 1) : 0;
    g.shadowColor = rgba(pal.a, 0.9 * fl);
    g.shadowBlur = r * 2.4 * fl;
    for (let k = 0; k < 2; k++) {
      g.strokeStyle = `rgba(255,255,255,${(k ? 0.16 : 0.3 + 0.4 * a) + 0.3 * fl})`;
      g.lineWidth = k ? 1 : 1.8;
      g.beginPath();
      g.ellipse(
        T.x,
        T.y,
        r * (1.55 + k * 0.85),
        r * (1.55 + k * 0.85) * 0.42,
        0,
        0,
        6.2832,
      );
      g.stroke();
    }
    g.shadowBlur = 0;
  }
  g.globalCompositeOperation = "lighter";
  for (const n of tl.notes) {
    // 圓珠
    const dt = n.t - t;
    if (dt > approachSec) break;
    if (dt < -0.3) continue;
    if (n.done && dt < 0.15) continue; // 敲中的珠子消失
    const T = targetOf(n.side || "c"),
      x = T.x;
    const y = T.y - (dt / approachSec) * (T.y - y0);
    const missed = n.done && dt < 0;
    const alpha =
      clamp((approachSec - dt) / 0.4, 0, 1) *
      (dt < 0 ? clamp(1 + dt / 0.3, 0, 1) : 1);
    g.globalAlpha = alpha;
    const tr = g.createLinearGradient(x, y - r * 6, x, y); // 尾巴
    tr.addColorStop(0, "rgba(255,255,255,0)");
    tr.addColorStop(1, missed ? "rgba(200,200,200,.18)" : rgba(pal.c, 0.4));
    g.fillStyle = tr;
    g.fillRect(x - r * 0.28, y - r * 6, r * 0.56, r * 6);
    drawBead(g, x, y, r, missed);
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = 1;
  }
  g.restore();
}

function drawTips(tMs) {
  if (!setting.showTip || (state !== "count" && state !== "play")) return;
  const dots = [];
  if (inputMode === "hand")
    trackers.forEach((tr) => {
      if (tMs - tr.seen < 250) dots.push([tr.x, tr.y, tr.state === "down"]);
    });
  if (
    (inputMode === "motion" || inputMode === "hand") &&
    motionTip.has &&
    tMs - motionTip.seen < 250
  )
    dots.push([motionTip.x, motionTip.y, false]);
  g.save();
  g.globalCompositeOperation = "lighter";
  for (const [x, y, down] of dots) {
    const r = down ? 34 : 24;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, "rgba(255,255,255,.85)");
    gr.addColorStop(0.35, rgba(pal.a, 0.35));
    gr.addColorStop(1, rgba(pal.a, 0));
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, r, 0, 6.2832);
    g.fill();
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(x, y, 3.5, 0, 6.2832);
    g.fill();
  }
  g.restore();
}

/* 判定範圍：平常幾乎看不到，筆靠近木魚時才慢慢浮現 */
function drawZone(tMs) {
  if (state !== "count" && state !== "play") return;
  let prox = 0;
  const r = zoneR();
  trackers.forEach((tr) => {
    if (tMs - tr.seen < 250)
      prox = Math.max(
        prox,
        clamp(1 - (Math.hypot(tr.x - fish.x, tr.y - fish.y) - r) / r, 0, 1),
      );
  });
  if (motionTip.has && tMs - motionTip.seen < 250) prox = 1;
  g.save();
  g.strokeStyle = `rgba(255,255,255,${0.09 + 0.3 * prox + 0.3 * fish.flash})`;
  g.lineWidth = 1.2;
  g.setLineDash([2, 9]);
  g.lineCap = "round";
  g.beginPath();
  g.arc(fish.x, fish.y, fish.h * fish.scale * zoneDrawScale, 0, 6.2832);
  g.stroke();
  g.restore();
}

function draw(ts) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.globalCompositeOperation = "source-over";
  g.globalAlpha = 1;
  g.fillStyle = "#000";
  g.fillRect(0, 0, W, H);
  drawGlowAt(g, W, H, fish.x, fish.y, fish.h * fish.scale * 0.8, ts, glow, {
    motes: true,
  });
  drawFishSprite(
    g,
    fish.cache,
    fish.x,
    fish.y + fish.h * fish.scale * bodyDY,
    fish.w * fish.scale,
    fish.h * fish.scale,
    {
      alpha: state === "count" ? 0.4 : 1,
      hitT: fish.hitT,
      phase: fish.phase,
      glow: Math.max(fish.flash, glow * 0.6),
    },
  );
  drawZone(ts);
  gfx.draw(g);
  if (state === "play" || state === "count") drawFall(songTime());
  drawTips(ts);
}

/* ============================================================
   遊戲狀態
   ============================================================ */
let scr = "intro"; // intro（前導）| game（遊戲）
let state = "intro"; // intro | count | play | result
let merit = 0,
  streak = 0,
  combo = 0,
  glow = 0,
  finishAt = 0,
  evIdx = 0,
  lastCount = -1,
  curLevel = 1;
const stats = { perfect: 0, great: 0, good: 0, miss: 0, maxCombo: 0 };
const gfx = new Fx(),
  motes = [];
let toastTxt = "";

function toast(t) {
  // 畫面下方的提示文字：已經整個拿掉，不顯示任何字
  return;
  if (t === toastTxt) return;
  toastTxt = t;
  const el = $("toast");
  if (!t) {
    el.classList.remove("show");
    return;
  }
  el.classList.remove("show");
  void el.offsetWidth;
  el.textContent = t;
  el.classList.add("show");
}
function setHeader(n, d) {
  let a = $("levelName");
  const b = $("levelDesc");
  if (!a && b) {
    a = document.createElement("span");
    a.id = "levelName";
    b.parentNode.insertBefore(a, b);
  }
  if (a) a.textContent = n;
  if (b) b.textContent = d;
}
function setProg() {
  const total = tl.notes.length || 1;
  $("progressFill").style.width = Math.min(100, (merit / total) * 100) + "%";
  $("progressText").textContent = merit + " / " + tl.notes.length;
}

/* 倒數：畫面中間「拿起筆準備敲！」＋大大的 3 2 1 */
function ensureBreath() {
  let el = $("breath");
  if (el) return el;
  el = document.createElement("div");
  el.id = "breath";
  el.innerHTML =
    '<div id="count"></div><div id="breathWord">拿起筆準備敲！</div>';
  $("game").appendChild(el);
  return el;
}
function showCount(n) {
  ensureBreath();
  const el = $("count");
  el.classList.remove("go");
  void el.offsetWidth;
  el.textContent = n;
  el.classList.add("go");
}
function setBreath(on) {
  ensureBreath().classList.toggle("on", !!on);
}
function hideCount() {
  const el = $("count");
  if (el && el.textContent) {
    el.classList.remove("go");
    el.textContent = "";
  }
  setBreath(false);
}

function resetGame() {
  buildTimeline();
  merit = 0;
  streak = 0;
  combo = 0;
  glow = 0;
  evIdx = 0;
  lastCount = -1;
  curLevel = 1;
  finishAt = 0;
  stats.perfect = stats.great = stats.good = stats.miss = stats.maxCombo = 0;
  gfx.clear();
  motes.length = 0;
  $("popupLayer").innerHTML = "";
  trackers.clear();
  toastTxt = "";
  $("toast").classList.remove("show");
  setProg();
  setHeader(levelNames[1], "");
}

const popupAtFish = (text, kind) =>
  popup(
    $("popupLayer"),
    text,
    kind,
    fish.x + (fish.nx > 0.6 ? -1 : 1) * (bodyR() * 1.25 + Math.random() * 16),
    fish.y - bodyR() * (0.2 + Math.random() * 0.3),
  );

/* 木魚被敲到：叩一聲、壓扁一下、顆粒擴散 */
function hitFx() {
  fish.hitT = performance.now() / 1000;
  fish.flash = 1;
  if (actx) knock(actx.currentTime, 1 + (Math.random() - 0.5) * 0.05);
  gfx.ring(fish.x, fish.y, bodyR() * 1.05);
  gfx.burst(fish.x, fish.y - bodyR() * 0.1, 14);
}

/* 判定：inZone = 筆尖揮進判定範圍；near = 離範圍很近 */
function onStrike(inZone, near, latencySec, pos) {
  if (anyOverlay() || (state !== "count" && state !== "play")) return;
  if (pos && !inZone) gfx.ring(pos.x, pos.y, 30); // 偵測到揮下去了，但不在木魚上：筆尖那裡出現一圈漣漪，讓你知道有偵測到
  if (!inZone) {
    if (!near && actx) knock(actx.currentTime, 0.8, 0.35); // 離木魚比較遠：很輕的一聲
    if (near) {
      // 敲在木魚旁邊也要有聲音
      fish.hitT = performance.now() / 1000;
      fish.flash = 0.6;
      if (actx) knock(actx.currentTime, 0.94, 0.7);
      if (state === "play") popupAtFish("差一點！", "near");
    }
    return;
  }
  hitFx();
  if (state !== "play") return;

  const now = songTime() - latencySec;
  let best = null,
    bd = 1e9;
  for (const n of tl.notes) {
    if (n.done) continue;
    const d = Math.abs(n.t - now);
    if (d <= winGood && d < bd) {
      best = n;
      bd = d;
    }
  }
  if (!best) {
    // 敲到了，但不在節拍上
    popupAtFish("差一點！", "near");
    streak = Math.floor(streak * 0.5);
    return;
  }
  best.done = true;
  {
    const T = targetOf(best.side || "c");
    gfx.ring(T.x, T.y, bodyR() * 0.2);
    gfx.burst(T.x, T.y, 6, 0.5);
  }
  merit++;
  combo++;
  stats.maxCombo = Math.max(stats.maxCombo, combo);
  setProg();
  if (bd <= winPerfect) {
    stats.perfect++;
    streak++;
    popupAtFish("Perfect", "perfect");
  } else if (bd <= winGreat) {
    stats.great++;
    streak++;
    popupAtFish("+1", "hit");
  } else {
    stats.good++;
    popupAtFish("+1", "hit");
  }
}

function runEvent(ev) {
  if (ev.text) toast(ev.text);
  if (ev.fish) setFishTarget(ev.fish);
  if (ev.cheer && actx) {
    bell(659.25, 0.14, 2);
    setTimeout(() => actx && bell(880, 0.1, 2), 160);
  }
  if (ev.end) finishAt = ev.t + 2.6;
}

function startCount() {
  initAudio();
  resetGame();
  hide("modal");
  state = "count";
  gripSamples = [];
  gripLocked = false;
  if (inputMode === "hand")
    sys("先拿起你的筆（或伸出食指），鏡頭正在看你怎麼拿", 2200);
  songStart = actx.currentTime + countdownSec;
  nextSlot = 0;
  clearInterval(schedTimer);
  schedTimer = setInterval(scheduler, 25);
  setFishTarget("c");
  fish.scale = 1;
}
function startGame() {
  scr = "game";
  $("intro").classList.remove("active");
  $("game").classList.add("active");
  show("pauseBtn");
  W = 0;
  resizeStage();
  const p = sidePos("c");
  fish.nx = p.x;
  fish.ny = p.y;
  fish.x = fish.nx * W;
  fish.y = fish.ny * H;
  fish.vx = fish.vy = 0;
  fish.k = 16;
  startCount();
}
function backToIntro() {
  if (actx && actx.state === "suspended") actx.resume();
  audioHeld = false;
  stopMusic();
  stopCamera();
  inputMode = "pointer";
  scr = "intro";
  state = "intro";
  $("game").classList.remove("active");
  $("intro").classList.add("active");
  hide("pauseBtn");
  hide("modal");
  hide("pausebox");
  $("startBtn").textContent = "開始休行";
  $("startBtn").disabled = false;
  $("status").textContent = "";
  $("kbBtn").classList.add("hidden");
  hideCount();
  toast("");
  sys("", 0);
  setHeader("", introDesc);
  intro.reset();
}

function updateCount() {
  const left = songStart - actx.currentTime,
    n = Math.ceil(left);
  setBreath(left > 0);
  if (n !== lastCount && n > 0) {
    lastCount = n;
    showCount(n);
    tick();
  }
  if (left < 0.25 && !gripLocked && inputMode === "hand") {
    lockGrip();
    gripLocked = true;
  }
  if (left <= 0) {
    hideCount();
    state = "play";
  }
}
function updatePlay() {
  const t = songTime();
  while (evIdx < tl.events.length && tl.events[evIdx].t <= t)
    runEvent(tl.events[evIdx++]);

  const adj = t - (setting.latency / 1000) * (inputMode === "pointer" ? 0 : 1);
  for (const n of tl.notes) {
    // 沒敲到的節拍
    if (!n.done && adj > n.t + winGood) {
      n.done = true;
      stats.miss++;
      combo = 0;
      streak = 0;
      popupAtFish("miss", "miss");
    }
  }
  const bi = clamp(Math.floor(t / barDur), 0, tl.totalBars - 1);
  if (tl.bars[bi].level && tl.bars[bi].level !== curLevel) {
    curLevel = tl.bars[bi].level;
    setHeader(levelNames[curLevel], "");
  }
  if (finishAt && t >= finishAt) finish();
}

function updateFish(dt) {
  const tx = fish.nx * W,
    ty = fish.ny * H,
    c = 2 * Math.sqrt(fish.k);
  fish.vx += ((tx - fish.x) * fish.k - fish.vx * c) * dt;
  fish.vy += ((ty - fish.y) * fish.k - fish.vy * c) * dt;
  fish.x += fish.vx * dt;
  fish.y += fish.vy * dt;
  fish.phase += dt;
  fish.flash *= Math.exp(-dt * 6);
}
function updateGlow(dt) {
  let target = clamp(streak / glowFullStreak, 0, 1);
  if (state === "result") target = 1; // 完成：整個亮起來
  const rate = target > glow ? 1.1 : 0.7; // 慢慢亮、慢慢暗
  glow += (target - glow) * Math.min(1, dt * rate);
  if (glow > 0.25 && Math.random() < dt * glow * 12) {
    const cols = [pal.a, pal.b, pal.c, pal.d, [255, 255, 255]];
    motes.push({
      x: Math.random() * W,
      y: H + 10,
      vx: (Math.random() - 0.5) * 18,
      vy: -(25 + Math.random() * 60),
      s: 1 + Math.random() * 2.2,
      ph: Math.random() * 6.28,
      c: cols[(Math.random() * cols.length) | 0],
    });
  }
  for (let i = motes.length - 1; i >= 0; i--) {
    const m = motes[i];
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    m.ph += dt * 4;
    if (m.y < -10) motes.splice(i, 1);
  }
}

function finish() {
  state = "result";
  stopMusic();
  toast("");
  dex.total += merit;
  dex.runs++;
  saveDex();
  setTimeout(() => {
    if (state === "result") showModal();
  }, 1400);
}
function showModal() {
  $("modalText").textContent =
    "功德圓滿！你的手指有沒有輕鬆一點？\n\n功德 +" + meritReward;
  bell(523, 0.12);
  show("modal");
}

/* 彈窗開著的時候，音樂也要停（音樂的時鐘停住，節奏就不會亂） */
let audioHeld = false;
function syncAudio(open) {
  if (!actx) return;
  const want =
    open && scr === "game" && (state === "play" || state === "count");
  if (want && !audioHeld) {
    audioHeld = true;
    actx.suspend();
  } else if (!want && audioHeld) {
    audioHeld = false;
    actx.resume();
  }
}

/* ============================================================
   圖鑑：每一個「動作」是一張卡。玩過才會解鎖，沒玩過的是灰色的「未解鎖」。
   現在「敲木魚」是這個遊戲的；「吹蠟燭」會去看吹蠟燭互動存下來的紀錄。
   ============================================================ */
const DEX_KEY = "xiuxing:woodenFishDex";
function dexLoad() {
  try {
    const o = JSON.parse(localStorage.getItem(DEX_KEY));
    if (o && typeof o.total === "number")
      return { total: o.total, runs: o.runs | 0 };
  } catch (e) {
    /* 沒有紀錄 */
  }
  return { total: 0, runs: 0 };
}
let dex = dexLoad();
function saveDex() {
  try {
    localStorage.setItem(DEX_KEY, JSON.stringify(dex));
  } catch (e) {
    /* 忽略 */
  }
}
function candleTotal() {
  try {
    const o = JSON.parse(localStorage.getItem("xiuxing-dex-v2"));
    return o && o.counts ? o.counts.reduce((a, b) => a + b, 0) : 0;
  } catch (e) {
    return 0;
  }
}
const DEXDEMO = /dexdemo/.test(location.search); // 網址後面加 ?dexdemo，可以看「已經完成」的圖鑑
const DEX_ITEMS = [
  {
    part: "嘴巴・呼吸",
    name: "吹蠟燭",
    color: "#C6D8EA",
    kind: "orb",
    keys: ["O 型嘴", "慢慢吐氣", "內力 +1"],
  },
  {
    part: "手指・節奏",
    name: "敲木魚",
    color: "#F0CDBF",
    kind: "fish",
    keys: ["拿筆敲", "跟著節奏", "功德 +1"],
  },
  { part: "手掌・手臂", name: "氣功", color: "#CFC6E6" },
  { part: "頸部・肩膀", name: "轉頭", color: "#C5DEC9" },
  { part: "眼睛", name: "凝視", color: "#EDE0B4" },
  { part: "雙腳", name: "踏步", color: "#ECC8D6" },
];
const DEX_TITLES = [
  [1, "初聞木魚聲"],
  [20, "手穩心定"],
  [60, "指下生蓮"],
  [150, "功德無量"],
]; // [敲中幾下以上, 名號]
let dexSel = 1,
  dexAnimOn = false;
function dexUnlocked(i) {
  if (DEXDEMO && i < 2) return true;
  if (i === 0) return candleTotal() >= 1;
  if (i === 1) return dex.total >= 1;
  return false;
}
function selectDex(i) {
  dexSel = i;
  const it = DEX_ITEMS[i],
    on = dexUnlocked(i);
  $("dexGrid")
    .querySelectorAll(".tile.sel")
    .forEach((x) => x.classList.remove("sel"));
  const tile = $("dexGrid").children[i];
  if (tile) tile.classList.add("sel");
  $("dexLocked").classList.toggle("hidden", on);
  $("dexCanvas").classList.toggle("hidden", !on);
  dexAnimOn = on;
  const tag = $("dexPart"),
    title = $("dexTitle"),
    keys = $("dexKeys");
  tag.textContent = it ? it.part : "？？？";
  tag.style.color = on ? it.color : "rgba(255,255,255,.5)";
  $("dexCard").style.setProperty(
    "--cc",
    on ? it.color + "88" : "rgba(255,255,255,.2)",
  );
  if (!on) {
    // 還沒玩過：灰色的未解鎖
    $("dexName").textContent = "？？？";
    title.textContent = "未解鎖";
    title.style.color = "rgba(255,255,255,.5)";
    keys.innerHTML = "";
    $("dexStat").textContent =
      i === 1
        ? "完成一次敲木魚就會解鎖"
        : i === 0
          ? "吹熄第一根蠟燭就會解鎖"
          : "";
    return;
  }
  $("dexName").textContent = it.name;
  keys.innerHTML = it.keys.map((s) => "<span>" + s + "</span>").join("");
  if (i === 1) {
    let cur = null;
    for (const t of DEX_TITLES) if (dex.total >= t[0]) cur = t;
    title.textContent = "名號　" + (cur ? cur[1] : "—");
    $("dexStat").textContent =
      "敲中 " +
      (DEXDEMO ? 88 : dex.total) +
      " 下　・　功德 +" +
      (DEXDEMO ? meritReward : dex.runs * meritReward);
  } else {
    title.textContent = "名號　—";
    $("dexStat").textContent = "吹熄 " + candleTotal() + " 根";
  }
  title.style.color = it.color;
}
function buildDex() {
  // 右邊：所有動作。解鎖的是白框，沒玩過的是灰色「未解鎖」，最下面一排會漸漸淡掉
  const grid = $("dexGrid");
  grid.innerHTML = "";
  for (let i = 0; i < 12; i++) {
    const it = DEX_ITEMS[i],
      t = document.createElement("button");
    t.type = "button";
    const on = !!it && dexUnlocked(i);
    t.className = "tile" + (on ? "" : " off") + (i >= 9 ? " ghost" : "");
    t.style.setProperty("--c", it ? it.color : "#ffffff");
    t.innerHTML = on
      ? "<div><small>" + it.part + "</small><b>" + it.name + "</b></div>"
      : it
        ? "<div><small>" + it.part + "</small><b>未解鎖</b></div>"
        : "<div><small>？？？</small><b>未解鎖</b></div>";
    if (it) t.onclick = () => selectDex(i);
    grid.append(t);
  }
  selectDex(dexSel);
  fxResize();
}
function openDex() {
  buildDex();
  show("dex");
  fxResize();
}

/* 卡牌上的圖：木魚是你畫的那顆，其他先用一顆柔柔的光球代替 */
function dexDrawCard(now) {
  const c = $("dexCanvas"),
    r = c.getBoundingClientRect(),
    w = Math.round(r.width),
    h = Math.round(r.height);
  if (w < 2 || h < 2) return;
  const d = Math.min(window.devicePixelRatio || 1, 2);
  if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
    c.width = Math.round(w * d);
    c.height = Math.round(h * d);
  }
  const x = c.getContext("2d");
  x.setTransform(d, 0, 0, d, 0, 0);
  x.clearRect(0, 0, w, h);
  const it = DEX_ITEMS[dexSel];
  if (it.kind === "fish") {
    const fw = Math.min(w * 0.7, h * 0.7 * fish.ar),
      fh = fw / fish.ar;
    drawGlowAt(x, w, h, w / 2, h * 0.56, Math.max(fw, fh), now * 1000, 0.5, {});
    drawFishSprite(x, fishBitmap(fw, fh), w / 2, h * 0.56, fw, fh, {
      phase: now,
      glow: 0.2,
    });
  } else {
    const col = hexRgb(it.color),
      R = w * (0.2 + 0.015 * Math.sin(now * 1.4));
    x.globalCompositeOperation = "lighter";
    const gr = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, R * 2.2);
    gr.addColorStop(0, rgba(col, 0.9));
    gr.addColorStop(0.4, rgba(col, 0.35));
    gr.addColorStop(1, rgba(col, 0));
    x.fillStyle = gr;
    x.fillRect(0, 0, w, h);
  }
}

/* ---- 圖鑑的背景：滑鼠滑過會飄出細沙和一團柔光，點一下會散開一圈漣漪和細沙（顏色都是色票） ---- */
const PAIRS = [
  "#CFC6E6",
  "#C5DEC9",
  "#F0CDBF",
  "#C6D8EA",
  "#EDE0B4",
  "#ECC8D6",
  "#C3E3DF",
];
const FX = { cv: $("dexFx"), parts: [], mx: -1, my: -1, lx: -1, ly: -1 };
const palRand = () => PAIRS[(Math.random() * PAIRS.length) | 0];
function fxResize() {
  const c = FX.cv,
    w = c.clientWidth,
    h = c.clientHeight;
  if (w && h && (c.width !== w || c.height !== h)) {
    c.width = w;
    c.height = h;
  }
}
function fxGrain(x, y, vx, vy, col, max) {
  FX.parts.push({
    x,
    y,
    vx,
    vy,
    life: 0,
    max: max || 1.1 + Math.random() * 1.8,
    s: 0.8 + Math.random() * 1.3,
    c: col || palRand(),
  });
}
function fxPos(e) {
  const r = FX.cv.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
}
$("dex").addEventListener("pointermove", (e) => {
  const [x, y] = fxPos(e);
  const d = FX.lx < 0 ? 0 : Math.hypot(x - FX.lx, y - FX.ly);
  FX.mx = x;
  FX.my = y;
  const n = Math.min(18, 4 + ((d / 3) | 0));
  for (let i = 0; i < n; i++)
    fxGrain(
      x + (Math.random() - 0.5) * 22,
      y + (Math.random() - 0.5) * 22,
      (Math.random() - 0.5) * 34,
      -8 - Math.random() * 30,
    );
  FX.lx = x;
  FX.ly = y;
  const card = $("dexCard"),
    r = card.getBoundingClientRect(); // 卡牌會跟著滑鼠輕輕傾斜
  if (
    e.clientX > r.left &&
    e.clientX < r.right &&
    e.clientY > r.top &&
    e.clientY < r.bottom
  ) {
    const px = (e.clientX - r.left) / r.width - 0.5,
      py = (e.clientY - r.top) / r.height - 0.5;
    card.style.transform = `rotateY(${px * 10}deg) rotateX(${-py * 8}deg)`;
  } else card.style.transform = "";
});
$("dex").addEventListener("pointerleave", () => {
  FX.mx = FX.my = FX.lx = FX.ly = -1;
  $("dexCard").style.transform = "";
});
$("dex").addEventListener("pointerdown", (e) => {
  // 點一下：像在枯山水的沙面上落下一滴水。三圈很細的沙紋，很安靜地一圈圈往外盪開，慢慢淡去
  const [x, y] = fxPos(e),
    col = palRand();
  for (let w = 0; w < 3; w++) {
    for (let k = 0; k < 3; k++) {
      const R = 64 + w * 34 + (k - 1) * 4.5,
        n = Math.round((R * 6.283) / 3.8);
      for (let i = 0; i < n; i++)
        FX.parts.push({
          ring: true,
          cx: x,
          cy: y,
          x,
          y,
          a: (i / n) * 6.283 + (Math.random() - 0.5) * 0.02,
          R,
          off: (Math.random() - 0.5) * 2,
          life: 0,
          max: 3.4 + w * 0.5,
          delay: w * 0.55,
          s: 0.8 + Math.random() * 0.8,
          c: col,
        });
    }
  }
});
function fxFrame(now, dt) {
  fxResize();
  const c = FX.cv,
    x = c.getContext("2d");
  x.clearRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = "lighter";
  if (FX.mx >= 0) {
    // 跟著滑鼠的柔光，顏色慢慢在色票之間換
    const col = hexRgb(PAIRS[((now * 0.5) | 0) % PAIRS.length]),
      R = 130;
    const gr = x.createRadialGradient(FX.mx, FX.my, 0, FX.mx, FX.my, R);
    gr.addColorStop(0, rgba(col, 0.2));
    gr.addColorStop(1, rgba(col, 0));
    x.fillStyle = gr;
    x.fillRect(FX.mx - R, FX.my - R, R * 2, R * 2);
  }
  for (let i = FX.parts.length - 1; i >= 0; i--) {
    const p = FX.parts[i];
    if (p.delay > 0) {
      p.delay -= dt;
      continue;
    }
    p.life += dt;
    if (p.life > p.max) {
      FX.parts.splice(i, 1);
      continue;
    }
    if (p.ring) {
      const u = p.life / p.max,
        r = p.R * (1 - Math.pow(1 - u, 3)) + p.off;
      p.x = p.cx + Math.cos(p.a) * r;
      p.y = p.cy + Math.sin(p.a) * r;
      x.fillStyle = rgba(
        hexRgb(p.c),
        0.7 * Math.pow(1 - u, 1.5) * Math.min(1, u * 12),
      );
      x.fillRect(p.x, p.y, p.s, p.s);
      continue;
    } else {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.vy -= 6 * dt;
    }
    x.fillStyle = rgba(hexRgb(p.c), (1 - p.life / p.max) * 0.95);
    x.fillRect(p.x, p.y, p.s, p.s);
  }
  x.globalCompositeOperation = "source-over";
  if (FX.parts.length > 2200) FX.parts.splice(0, FX.parts.length - 2200);
}
function dexFrame(now, dt) {
  if (dexAnimOn) dexDrawCard(now);
  fxFrame(now, dt);
}

/* ============================================================
   彈窗、選單、按鈕
   ============================================================ */
function openGuide() {
  guide.reset();
  show("guide");
}
$("menuBtn").onclick = () => show("menu");
$("menuClose").onclick = () => hide("menu");
$("settingsClose").onclick = () => hide("settings");
$("pauseBtn").onclick = () => show("pausebox");
$("resumeBtn").onclick = () => hide("pausebox");
$("restartBtn").onclick = () => {
  hide("pausebox");
  backToIntro();
}; // 跳回第一頁（說明＋開始休行）
$("guideClose").onclick = () => hide("guide");
$("dexClose").onclick = () => hide("dex");
$("dexBtn").onclick = openDex;
$("endBtn").onclick = () => {
  // 結束修行：關掉這個網頁
  hide("modal");
  stopCamera();
  try {
    window.close();
  } catch (e) {
    /* 瀏覽器只允許「程式自己開的視窗」被程式關掉 */
  }
  setTimeout(() => showEnd(), 250); // 如果分頁沒有被關掉，就換成一個安靜的結束畫面
};
function showEnd() {
  if ($("endScreen")) return;
  const d = document.createElement("div");
  d.id = "endScreen";
  d.woodenFish.cssText =
    "position:fixed;inset:0;z-index:200;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;opacity:0;transition:opacity 1.6s ease";
  d.innerHTML =
    '<div style="font-family:var(--title);font-size:clamp(28px,4vw,46px);letter-spacing:.3em">休行結束</div>' +
    '<div style="font-size:15px;letter-spacing:.16em;opacity:.6">可以把這個分頁關掉了</div>' +
    '<button id="endAgain" style="margin-top:26px;background:none;border:0;border-bottom:1px solid rgba(255,255,255,.35);color:#fff;font-family:inherit;font-weight:inherit;font-size:14px;letter-spacing:.2em;padding:2px 0;opacity:.55;cursor:pointer">再休行一次</button>';
  document.body.appendChild(d);
  requestAnimationFrame(() => {
    d.style.opacity = "1";
  });
  $("endAgain").onclick = () => {
    d.remove();
    backToIntro();
  };
}
$("menu").addEventListener("click", (e) => {
  const act = e.target.dataset && e.target.dataset.act;
  if (act === "guide") {
    hide("menu");
    openGuide();
  } else if (act === "settings") {
    hide("menu");
    show("settings");
  } else if (act === "dex") {
    hide("menu");
    openDex();
  } else if (e.target.id === "menu") hide("menu");
});
$("settings").addEventListener("click", (e) => {
  if (e.target.id === "settings") hide("settings");
});
$("pausebox").addEventListener("click", (e) => {
  if (e.target.id === "pausebox") hide("pausebox");
});

const volEl = $("vol");
volEl.value = Math.round(vol * 100);
volEl.oninput = () => {
  // 拉的時候，會咚一聲讓你聽大小
  vol = clamp(volEl.value / 100, 0, 1);
  try {
    localStorage.setItem("xiuxing-vol", String(vol));
  } catch (e) {
    /* 忽略 */
  }
  initAudio();
  if (master) master.gain.value = vol * 1.2;
  if (actx.state === "running") knock(actx.currentTime, 1, 0.5);
};

/* 感應設定 */
function bindSetting(id, outId, key, fmt) {
  const el = $(id),
    out = $(outId);
  el.value = setting[key];
  out.textContent = fmt(setting[key]);
  el.addEventListener("input", () => {
    setting[key] = +el.value;
    out.textContent = fmt(+el.value);
    saveSettings();
  });
}
bindSetting("optSens", "optSensOut", "sens", (v) => v);
bindSetting("optLatency", "optLatencyOut", "latency", (v) => v + "ms");
$("optShowTip").checked = setting.showTip;
$("optShowTip").addEventListener("change", (e) => {
  setting.showTip = e.target.checked;
  saveSettings();
});
$("optAlone").checked = setting.alone;
$("optAlone").addEventListener("change", (e) => {
  setting.alone = e.target.checked;
  prevLuma = null;
  saveSettings();
});
$("optGrip").value = setting.grip;
$("optGrip").addEventListener("change", (e) => {
  setting.grip = e.target.value;
  lockGrip();
  saveSettings();
});

/* 按鍵：Space = 敲一下（沒有鏡頭時測試用）、F = 全螢幕、D = 偵測數值、Esc = 關掉彈窗 */
let debugOn = /debug/.test(location.search);
addEventListener("keydown", (e) => {
  if (e.code === "Space" && scr === "game" && !anyOverlay()) {
    e.preventDefault();
    onStrike(true, true, 0);
  }
  if (e.code === "KeyF" && !e.metaKey && !e.ctrlKey) {
    if (document.fullscreenElement) document.exitFullscreen();
    else goFullscreen();
  }
  if (e.code === "KeyD" && !e.metaKey && !e.ctrlKey) {
    debugOn = !debugOn;
    if (!debugOn) $("dbgbox").textContent = "";
  }
  if (e.code === "Escape") {
    hide("menu");
    hide("settings");
    hide("guide");
    hide("dex");
    hide("pausebox");
  }
});

/* 滑鼠或觸控：點一下 = 敲一下 */
cv.addEventListener("pointerdown", (e) => {
  if (inputMode !== "pointer" || scr !== "game") return;
  const r = cv.getBoundingClientRect(),
    x = e.clientX - r.left,
    y = e.clientY - r.top;
  const d = Math.hypot(x - fish.x, y - fish.y),
    zr = zoneR();
  onStrike(d <= zr, d <= zr * nearScale, 0);
});

/* ============================================================
   開始：鏡頭 → 手部偵測 → 倒數
   ============================================================ */
function showStartError(msg) {
  $("status").textContent = msg;
  sys(msg, 0);
  $("startBtn").textContent = "再試一次";
  $("startBtn").disabled = false;
  $("kbBtn").classList.remove("hidden");
}
async function needPerm() {
  // 鏡頭是不是已經允許過了？（已經允許過就不用再叫使用者允許）
  try {
    const r = await navigator.permissions.query({ name: "camera" });
    return r.state !== "granted";
  } catch (e) {
    return true;
  } // 瀏覽器查不到權限狀態（例如 Safari）：當作還沒允許
}
function goFullscreen() {
  // 全螢幕：瀏覽器規定一定要在「按下按鈕」的那一下才能開。按 Esc 可以離開
  try {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen)
      el.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
  } catch (e) {
    /* 忽略 */
  }
}
$("startBtn").onclick = async () => {
  goFullscreen();
  const btn = $("startBtn");
  btn.disabled = true;
  initAudio();
  inputMode = "pointer";
  if (await needPerm()) {
    $("status").textContent = "請按「允許」開啟鏡頭";
    sys("請按「允許」開啟鏡頭", 0);
  }
  try {
    await startCamera();
    camOn = true;
    inputMode = "motion";
  } catch (e) {
    console.error(e);
    stopCamera();
    showStartError(camErrorMessage(e));
    return;
  }
  sys("正在準備手部偵測…（第一次要等幾秒）", 0);
  $("status").textContent = "正在準備手部偵測…";
  try {
    await loadHands();
    inputMode = "hand";
    sys("", 0);
  } catch (e) {
    console.error(e);
    sys(
      "手部偵測載入失敗（需要連到 cdn.jsdelivr.net 和 storage.googleapis.com），改用動作偵測：在木魚範圍內揮動就算敲。",
      8000,
    );
  }
  lastVideoTime = -1;
  prevLuma = null;
  lastHandSeen = performance.now();
  $("status").textContent = "";
  $("kbBtn").classList.add("hidden");
  btn.disabled = false;
  startGame();
};
$("kbBtn").onclick = () => {
  goFullscreen();
  initAudio();
  stopCamera();
  inputMode = "pointer";
  $("kbBtn").classList.add("hidden");
  $("status").textContent = "";
  sys("", 0);
  startGame();
  sys("沒有開鏡頭：用滑鼠點木魚，或按空白鍵，就等於敲一下。", 5000);
};

/* ============================================================
   主迴圈
   ============================================================ */
let lastFrame = performance.now(),
  errShown = false;
function loop() {
  const ts = performance.now(),
    dt = Math.min(0.05, (ts - lastFrame) / 1000),
    now = ts / 1000;
  lastFrame = ts;
  try {
    const open = anyOverlay();
    const dexOpen = !$("dex").classList.contains("hidden"),
      guideOpen = !$("guide").classList.contains("hidden");
    syncAudio(open);
    if (scr === "intro") {
      if (guideOpen) guide.frame(now, dt);
      else if (dexOpen) dexFrame(now, dt);
      else intro.frame(now, dt);
    } else {
      if (resizeStage()) {
        if (!open) {
          handStep(ts);
          motionStep(ts);
          updateFish(dt);
          if (state === "count") updateCount();
          if (state === "play") updatePlay();
          updateGlow(dt);
          gfx.step(dt, W * 0.2);
          draw(ts);
        } else if (state === "result") {
          // 彈窗跳出來的時候，背後的光還是慢慢亮起來
          updateFish(dt);
          updateGlow(dt);
          gfx.step(dt, W * 0.2);
          draw(ts);
        }
      }
      if (guideOpen) guide.frame(now, dt);
      else if (dexOpen) dexFrame(now, dt);
    }
    if (debugOn) {
      let line =
        "模式 " +
        inputMode +
        "　靈敏度 " +
        setting.sens +
        "　門檻 " +
        Math.round(strikeSpeed()) +
        " px/s";
      trackers.forEach((tr, k) => {
        line += "　" + k + " vy=" + Math.round(tr.vy) + " " + tr.state;
      });
      $("dbgbox").textContent = line;
    }
  } catch (e) {
    console.error(e);
    if (!errShown) {
      errShown = true;
      sys(
        "程式出了點狀況：" +
          ((e && e.message) || e) +
          "（按 F12 看 Console 的紅字）",
        0,
      );
    }
  }
  requestAnimationFrame(loop);
}

buildTimeline();
setProg();
setHeader("", introDesc);
requestAnimationFrame(loop);
