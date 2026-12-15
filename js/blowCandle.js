"use strict";

/* ============ 可以調整的參數 ============ */
const HOLD = [0.2, 0.2, 0.15]; // 三關：嘴巴嘟得最到位時，要撐幾秒蠟燭才會熄（調小＝更容易）
const ARM_HOLD = 0.3; // 每根蠟燭：嘴巴要先放鬆多久，才算「準備好」，之後吹氣才有用
const ARM_LEVEL = 0.2; // 吹氣強度低於這個，就算「嘴巴放鬆了」
const BLOW_MIN = 0.21; // 比放鬆時多嘟起來多少（0~1）才開始算（調小＝更容易被偵測到）
const BLOW_FULL = 0.35; // 比放鬆時多嘟到這個程度就算滿分（調小＝不用嘟那麼用力）
const MIC_MIN = 0.026; // 麥克風聽到的低頻氣聲，比周圍的聲音多多少才開始算（調大＝要吹更大力；調小＝更容易）
const MIC_FULL = 0.2; // 氣聲到這個程度就算滿分
const MIC_ASSIST = 0.55; // 只有嘟嘴、麥克風沒聽到氣聲時，進度跑多快（0 = 一定要聽到氣聲才動；1 = 不看麥克風；0.5 = 慢一點但還是會動）
const PUFF_MIN = 0.06; // 臉頰要比放鬆時多鼓起來多少才開始算（調小＝更容易）
const PUFF_FULL = 0.2; // 鼓到這個程度就算滿分
const PUFF_ASSIST = 0.25; // 只有 O 形嘴、沒偵測到鼓頰時，進度跑多快（0 = 一定要鼓頰才動；1 = 不看鼓頰；0.25 = 慢慢跑）
const RATE_RANGE = 0.12; // 吹氣強度從「開始跑」到「全速」的距離（調小＝很快就全速；調大＝要吹很到位才全速）
const START_LEVEL = 0.18; // 吹氣強度要到這個程度，進度條才開始跑（調大＝微微張嘴不會跑，要真的嘟起來吹；調小＝更容易）
const JAW_PENALTY = 0.3; // 嘴巴只是張開（沒有嘟起來）時，扣掉多少 O 形分數（0 = 不扣；調大＝張嘴更不算）
const JAW_MAX = 0.45; // 嘴巴張太大（像在說話、打哈欠）就不算，超過這個值開始扣分
const GRACE = 0.8; // 偵測偶爾掉一下，仍當成一直有在吹
const DECAY = 0.05; // 停下來之後，進度每秒退回多少
const OUT_FADE = 0.62; // 熄滅的蠟燭變淡的程度（0 = 不變淡，1 = 完全消失；0.62 = 剩下約四成的樣子）
const NOCOUNT_GAP = 2.0; // 第三關（燭台）：每一組只有第一根有倒數；一根熄了隔幾秒就點下一根
const GAP = 4.0; // 一根熄了，隔幾秒才出現下一根
const WICK_FRONT = false; // 燭芯在火焰的後面（照你 SVG 的疊法）。想讓燭芯在火焰前面，改成 true
const DEBUG = /debug/.test(location.search); // 網址後面加 ?debug 會顯示鏡頭畫面和偵測數值

const FACE_MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const CDNS = [
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14",
  "https://unpkg.com/@mediapipe/tasks-vision@0.10.14",
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21",
];

/* ============ 你畫的蠟燭（四個 SVG：一般蠟燭、低中高融化、燭台） ============
   圖檔放在 assets 資料夾（要跟 index.html 放在同一層）；art-data.js 是同一批圖的備份，兩個都放著最保險。
   座標單位 = 你 SVG 畫板上的單位，原點 = 火焰的底部（燭芯的頂端）。
   每個圖層 = [圖名, x, y, 旋轉, 橫向縮放, 直向縮放]，圖的左上角放在 (x, y)。 */
const ART_FILES = {
  bA: "candle-A.png",
  bB: "candle-B.png",
  bC: "candle-C.png",
  bL: "candle-low.png",
  bM: "candle-mid.png",
  bH: "candle-high.png",
  fl: "flame.png",
  wk: "wick.png",
  wo: "wick-out.png",
  gl: "glow.png",
  sm: "smoke.png",
  mk: "monkeyFace.png",
  mp: "monkeyBreath.png",
  kOne: "candle-1.png",
  kThreeL: "candle-3L.png",
  kThreeM: "candle-3M.png",
  kThreeR: "candle-3R.png",
  kBowl1: "candle-b1.png",
  kBowl2: "candle-b2.png",
  kBowl3: "candle-b3.png",
  kBowl4: "candle-b4.png",
  kBowl5: "candle-b5.png",
  kBowl6: "candle-b6.png",
  stOne: "stand1.png",
  sfOne: "stand1-front.png",
  stThree: "stand3.png",
  stBowl: "stand-bowl.png",
  sfBowl: "stand-bowl-front.png",
};
const STANDS = {
  // 第三關的三個燭台（畫板座標）：back = 後層（蠟燭畫在它前面）、front = 前層（畫在蠟燭前面，蓋住燭身的底部；沒有就是 null）
  one: {
    back: ["stOne", 764.0, 552.83, 0, 0.83333, 0.83333],
    front: ["sfOne", 833.0, 540.0, 0, 0.83333, 0.83333],
  }, // 一根蠟燭的燭台
  three: {
    back: ["stThree", 518.83, 452.67, 0, 0.83333, 0.83333],
    front: null,
  }, // 三根蠟燭的燭台
  bowl: {
    back: ["stBowl", 525.67, 679.17, 0, 0.83333, 0.83333],
    front: ["sfBowl", 530.0, 723.5, 0, 0.83333, 0.83333],
  }, // 大爐子（六根蠟燭）
};
const DES = [
  /* 造型 A（第一關） */ {
    bw: 142.96,
    fh: 153.72,
    bot: 604.14,
    pv: [0, -9.22],
    top: -147.57,
    body: ["bA", -74.9, -5.86, 0, 0.66667, 0.66667],
    wick: ["wk", -6.07, -42.74, 0, 0.42, 0.42],
    wo: ["wo", 10.13, -37.99, 0, -0.418, 0.418],
    flame: ["fl", -44.94, -153.72, 0, 0.42, 0.42],
    glow: ["gl", -212.7, -311.95, 0, 0.48, 0.48],
    sm: ["sm", -119.53, -375.7, 0, 0.476, 0.476],
  },
  /* 造型 B（第一關） */ {
    bw: 143.35,
    fh: 154.14,
    bot: 603.94,
    pv: [0, -9.25],
    top: -147.97,
    body: ["bB", -80.94, 1.94, 0, 0.66667, 0.66667],
    wick: ["wk", -5.74, -42.95, 0, 0.42, 0.42],
    wo: ["wo", 10.13, -37.99, 0, -0.418, 0.418],
    flame: ["fl", -44.73, -154.14, 0, 0.418, 0.4211],
    glow: ["gl", -212.58, -312.16, 0, 0.4795, 0.48],
    sm: ["sm", -119.53, -375.7, 0, 0.476, 0.476],
  },
  /* 造型 C（第一關） */ {
    bw: 142.96,
    fh: 153.72,
    bot: 605.4,
    pv: [0, -9.22],
    top: -147.57,
    body: ["bC", -71.25, -4.6, 0, 0.66667, 0.66667],
    wick: ["wk", -6.07, -42.74, 0, 0.42, 0.42],
    wo: ["wo", 10.13, -37.99, 0, -0.418, 0.418],
    flame: ["fl", -44.94, -153.72, 0, 0.42, 0.42],
    glow: ["gl", -212.7, -311.95, 0, 0.48, 0.48],
    sm: ["sm", -119.53, -375.7, 0, 0.476, 0.476],
  },
  /* 低（第二關） */ {
    bw: 116.05,
    bx: 0.82,
    fh: 124.78,
    bot: 214.78,
    pv: [0, -7.49],
    top: -119.79,
    body: ["bL", -137.76, -9.22, 0, 0.66667, 0.66667],
    wick: ["wk", -11.51, -31.94, -0.2457, 0.34, 0.34],
    wo: ["wo", -5.09, -27.47, 2.9093, 0.38, -0.38],
    flame: ["fl", -36.38, -124.78, 0, 0.34, 0.3409],
    glow: ["gl", -173.88, -254.48, 0, 0.3896, 0.3913],
    sm: ["sm", -153.6, -415.57, 0, 0.5555, 0.5455],
  },
  /* 中（第二關） */ {
    bw: 116.36,
    bx: 0.82,
    fh: 125.12,
    bot: 392.92,
    pv: [0, -7.51],
    top: -120.12,
    body: ["bM", -139.85, -9.75, 0, 0.66667, 0.66667],
    wick: ["wk", 6.15, -34.42, 0.3384, 0.34, 0.34],
    wo: ["wo", -5.09, -27.47, 2.9093, 0.38, -0.38],
    flame: ["fl", -36.04, -125.12, 0, 0.3368, 0.3419],
    glow: ["gl", -174.0, -254.63, 0, 0.3887, 0.3883],
    sm: ["sm", -153.6, -415.57, 0, 0.5555, 0.5455],
  },
  /* 高（第二關） */ {
    bw: 116.36,
    bx: 0.82,
    fh: 125.12,
    bot: 491.83,
    pv: [0, -7.51],
    top: -120.12,
    body: ["bH", -96.51, -10.83, 0, 0.66667, 0.66667],
    wick: ["wk", 6.15, -34.42, 0.3384, 0.34, 0.34],
    wo: ["wo", -5.09, -27.47, 2.9093, 0.38, -0.38],
    flame: ["fl", -36.04, -125.12, 0, 0.3368, 0.3419],
    glow: ["gl", -174.0, -254.63, 0, 0.3887, 0.3883],
    sm: ["sm", -153.6, -415.57, 0, 0.5555, 0.5455],
  },
  /* 一根燭台的蠟燭（第三關） */ {
    bw: 109.52,
    fh: 117.76,
    bot: 458.61,
    pv: [0, -7.07],
    top: -113.05,
    body: ["kOne", -61.17, -10.72, 0, 0.66667, 0.66667],
    wick: ["wk", -4.7, -33.57, 0, 0.3333, 0.3219],
    wo: ["wo", 7.76, -29.1, 0, -0.3202, 0.3202],
    flame: ["fl", -34.24, -117.76, 0, 0.32, 0.3217],
    glow: ["gl", -161.75, -238.01, 0, 0.3596, 0.3596],
    sm: ["sm", -91.57, -287.81, 0, 0.3646, 0.3646],
  },
  /* 三根燭台：左邊那根（第三關） */ {
    bw: 74.88,
    fh: 80.52,
    bot: 133.7,
    pv: [0, -4.83],
    top: -77.3,
    body: ["kThreeL", -57.24, -0.3, 0, 0.66667, 0.66667],
    wick: ["wk", -2.67, -21.99, 0, 0.22, 0.216],
    wo: ["wo", 5.31, -19.9, 0, -0.219, 0.219],
    flame: ["fl", -23.21, -80.52, 0, 0.2169, 0.22],
    glow: ["gl", -111.87, -164.12, 0, 0.25, 0.2505],
    sm: ["sm", -62.61, -196.8, 0, 0.2493, 0.2493],
  },
  /* 三根燭台：中間那根（第三關） */ {
    bw: 74.27,
    fh: 79.86,
    bot: 139.57,
    pv: [0, -4.79],
    top: -76.67,
    body: ["kThreeM", -60.66, -3.76, 0, 0.66667, 0.66667],
    wick: ["wk", -2.78, -21.32, 0, 0.2292, 0.22],
    wo: ["wo", 5.26, -19.74, 0, -0.2172, 0.2172],
    flame: ["fl", -23.32, -79.86, 0, 0.2179, 0.2182],
    glow: ["gl", -111.97, -163.46, 0, 0.2503, 0.25],
    sm: ["sm", -62.1, -195.18, 0, 0.2473, 0.2473],
  },
  /* 三根燭台：右邊那根（第三關） */ {
    bw: 75.12,
    fh: 80.77,
    bot: 156.43,
    pv: [0, -4.85],
    top: -77.54,
    body: ["kThreeR", -41.15, 0.43, 0, 0.66667, 0.66667],
    wick: ["wk", -1.8, -22.26, 2.8643, 0.2219, -0.2219],
    wo: ["wo", 5.32, -19.96, 0, -0.2196, 0.2196],
    flame: ["fl", -23.52, -80.77, 0, 0.2198, 0.2207],
    glow: ["gl", -112.17, -164.37, 0, 0.2537, 0.254],
    sm: ["sm", -62.81, -197.41, 0, 0.2501, 0.2501],
  },
  /* 大爐子：小的（左）（第三關） */ {
    bw: 51.06,
    fh: 54.9,
    bot: 112.37,
    pv: [0, -3.29],
    top: -52.7,
    body: ["kBowl1", -54.22, -2.3, 0, 0.66667, 0.66667],
    wick: ["wk", 1.9, -14.44, 0, -0.15, 0.15],
    wo: ["wo", 3.62, -13.57, 0, -0.1493, 0.1493],
    flame: ["fl", -15.98, -54.9, 0, 0.1493, 0.15],
    glow: ["gl", -77.25, -112.68, 0, 0.1796, 0.1794],
    sm: ["sm", -42.69, -134.18, 0, 0.17, 0.17],
  },
  /* 大爐子：細高（左）（第三關） */ {
    bw: 50.64,
    fh: 54.45,
    bot: 656.85,
    pv: [0, -3.27],
    top: -52.27,
    body: ["kBowl2", -47.61, -5.15, 0, 0.66667, 0.66667],
    wick: ["wk", -1.7, -13.99, 0, 0.1437, 0.1509],
    wo: ["wo", 3.59, -13.46, 0, -0.1481, 0.1481],
    flame: ["fl", -15.9, -54.45, 0, 0.1486, 0.1488],
    glow: ["gl", -77.17, -112.23, 0, 0.1794, 0.18],
    sm: ["sm", -42.34, -133.08, 0, 0.1686, 0.1686],
  },
  /* 大爐子：中間（第三關） */ {
    bw: 67.89,
    fh: 73.0,
    bot: 541.73,
    pv: [0, -4.38],
    top: -70.08,
    body: ["kBowl3", -54.73, 8.4, 0, 0.66667, 0.66667],
    wick: ["wk", 1.47, -21.24, 0, -0.2, 0.2],
    wo: ["wo", 4.81, -18.04, 0, -0.1985, 0.1985],
    flame: ["fl", -21.4, -73.0, 0, 0.2, 0.1995],
    glow: ["gl", -99.79, -146.92, 0, 0.2198, 0.2198],
    sm: ["sm", -56.76, -178.42, 0, 0.226, 0.226],
  },
  /* 大爐子：滴蠟的（第三關） */ {
    bw: 66.63,
    fh: 71.65,
    bot: 317.52,
    pv: [0, -4.3],
    top: -68.78,
    body: ["kBowl4", -64.13, -9.81, 0, 0.66667, 0.66667],
    wick: ["wk", -2.55, -19.89, 0, 0.1799, 0.1939],
    wo: ["wo", 4.72, -17.71, 0, -0.1948, 0.1948],
    flame: ["fl", -20.71, -71.65, 0, 0.1935, 0.1958],
    glow: ["gl", -99.1, -145.57, 0, 0.22, 0.2198],
    sm: ["sm", -55.71, -175.12, 0, 0.2219, 0.2219],
  },
  /* 大爐子：最高（右）（第三關） */ {
    bw: 51.79,
    fh: 55.68,
    bot: 708.02,
    pv: [0, -3.34],
    top: -53.46,
    body: ["kBowl5", -47.38, -9.31, 0, 0.66667, 0.66667],
    wick: ["wk", 1.62, -15.23, 0, -0.1534, 0.1534],
    wo: ["wo", 3.67, -13.76, 0, -0.1514, 0.1514],
    flame: ["fl", -16.26, -55.68, 0, 0.152, 0.1521],
    glow: ["gl", -77.53, -113.47, 0, 0.1747, 0.1753],
    sm: ["sm", -43.3, -136.1, 0, 0.1724, 0.1724],
  },
  /* 大爐子：小的（右）（第三關） */ {
    bw: 51.64,
    fh: 55.53,
    bot: 123.66,
    pv: [0, -3.33],
    top: -53.31,
    body: ["kBowl6", -75.3, -4.34, 0, 0.66667, 0.66667],
    wick: ["wk", -2.22, -15.07, 0, 0.1598, 0.1525],
    wo: ["wo", 3.66, -13.72, 0, -0.151, 0.151],
    flame: ["fl", -16.41, -55.53, 0, 0.1534, 0.1517],
    glow: ["gl", -77.69, -113.31, 0, 0.1751, 0.1751],
    sm: ["sm", -43.18, -135.72, 0, 0.172, 0.172],
  },
]; // 0~2 第一關三種造型、3~5 第二關低／中／高、6 = 一根燭台、7~9 = 三根燭台（左、中、右）、10~15 = 大爐子（小左、細高左、中間、滴蠟、最高右、小右）
const SMOKE_SCALE = 1.35; // 煙放大多少倍（以煙的底部為準）
const ART = { ok: false, img: {} };
function tintFire() {
  // 依照上面 FLAME_COLORS／FLAME_GLOW 幫每一根的火焰、光暈上色（只用你畫的形狀和邊緣的透明度）
  const paint = (key, fill) => {
    const im = ART.img[key],
      c = document.createElement("canvas");
    c.width = im.naturalWidth;
    c.height = im.naturalHeight;
    const x = c.getContext("2d");
    x.drawImage(im, 0, 0);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = fill(x, c.width, c.height);
    x.fillRect(0, 0, c.width, c.height);
    return c;
  };
  ART.flames = FLAME_COLORS.map((cl) =>
    paint("fl", (x, w, h) => {
      const g = x.createLinearGradient(0, h * 0.12, 0, h * 0.93);
      cl.forEach((col, i) =>
        g.addColorStop(cl.length > 1 ? i / (cl.length - 1) : 0, col),
      );
      return g;
    }),
  );
  ART.glows = Array.isArray(FLAME_GLOW)
    ? FLAME_GLOW.map((col) => paint("gl", () => col))
    : FLAME_GLOW
      ? [paint("gl", () => FLAME_GLOW)]
      : null;
}
function loadArt() {
  const names = Object.keys(ART_FILES);
  let left = names.length;
  const bad = [];
  const finish = () => {
    if (bad.length) {
      ART.ok = false;
      console.warn("找不到圖檔：", bad.join(", "));
      sys(
        "找不到蠟燭的圖檔（" +
          bad.slice(0, 3).join("、") +
          "…）。請確認 assets 資料夾跟 index.html 放在同一層，資料夾名字要剛好是 assets。",
        0,
      );
    } else {
      tintFire();
      ART.ok = true;
    }
  };
  names.forEach((n) => {
    const im = new Image();
    ART.img[n] = im;
    im.onload = () => {
      if (--left === 0) finish();
    };
    im.onerror = () => {
      bad.push(ART_FILES[n]);
      if (--left === 0) finish();
    };
    im.src =
      (window.ART_DATA && ART_DATA[n]) || "img/blowCandle/" + ART_FILES[n];
  });
}

/* 你的色票：每一組 [底（淺色）, 點（深色）]。圈圈、細沙、介面上的顏色都用這些 */
const PAIRS = [
  ["#CFC6E6", "#4A4160"],
  ["#C5DEC9", "#34503F"],
  ["#F0CDBF", "#5E3A30"],
  ["#C6D8EA", "#2F4459"],
  ["#EDE0B4", "#574A22"],
  ["#ECC8D6", "#5A3445"],
  ["#C3E3DF", "#2C4E4A"],
];
const tintOf = (k) => hex(PAIRS[(k.pal | 0) % PAIRS.length][0]),
  dotOf = (k) => hex(PAIRS[(k.pal | 0) % PAIRS.length][1]);
/* ============ 火光的顏色（想換哪一根的火焰顏色就改這裡） ============
   每一行 = 一根蠟燭的火焰，顏色由上（火焰尖端）到下（靠燭芯那端）。可以填 2 個、3 個或更多個顏色；想要純色就填一樣的。
   順序 = 遊戲裡出現的順序：第一關 4 根 → 第二關 高、中、低 → 第三關 一根的燭台 → 三根的燭台 → 大爐子（共 17 根）。
   前導動畫和圖鑑的那根蠟燭用第 4 根的顏色。
   FLAME_GLOW = 火焰周圍那圈光暈的顏色（你畫的光暈是白色；null = 維持白色；也可以像 FLAME_COLORS 一樣每根填一個顏色）。
   SPARK = 快熄滅時飄走的火光粒子顏色。
   原本的火焰：尖端橘 #FFA644 → 中間暖黃 #FFDD87 → 底部淡黃白 #FFFDE6 */
const FLAME_COLORS = [
  ["#F0CDBF", "#EDE0B4"], // 第 1 根（第一關，單獨一根）
  ["#CFC6E6", "#ECC8D6"], // 第 2 根（第一關，三根的左邊）
  ["#C6D8EA", "#C5DEC9"], // 第 3 根（第一關，三根的中間）
  ["#F0CDBF", "#EDE0B4"], // 第 4 根（第一關，三根的右邊）← 前導動畫、圖鑑也用這個顏色
  ["#C3E3DF", "#EDE0B4"], // 第 5 根（第二關，高）
  ["#F0CDBF", "#CFC6E6"], // 第 6 根（第二關，中）
  ["#ECC8D6", "#C5DEC9"], // 第 7 根（第二關，低）
  ["#CFC6E6", "#EDE0B4"], // 第 8 根（第三關，一根的燭台）
  ["#C3E3DF", "#C6D8EA"], // 第 9 根（三根的燭台：左）
  ["#ECC8D6", "#EDE0B4"], // 第 10 根（三根的燭台：中）
  ["#C6D8EA", "#CFC6E6"], // 第 11 根（三根的燭台：右）
  ["#F0CDBF", "#ECC8D6"], // 第 12 根（大爐子：小的，左）
  ["#C5DEC9", "#EDE0B4"], // 第 13 根（大爐子：細高，左）
  ["#CFC6E6", "#C6D8EA"], // 第 14 根（大爐子：中間）
  ["#F0CDBF", "#EDE0B4"], // 第 15 根（大爐子：滴蠟的）
  ["#C3E3DF", "#C5DEC9"], // 第 16 根（大爐子：最高，右）
  ["#ECC8D6", "#CFC6E6"], // 第 17 根（大爐子：小的，右）
];
const FLAME_GLOW = null; // 例如 "#FFB36B" 讓光暈偏橘；null = 白色
const SPARK = [255, 214, 128]; // 火光粒子的顏色（暖黃，跟你畫的火焰一樣）

/* ============ 三個關卡 ============
   位置都是你 SVG 畫板上的座標（ax, ay = 這根蠟燭火焰底部的位置）。
   view：vs = 整組放大多少（1 = 畫板原本的大小）、cx = 畫板上放在畫面正中間的 x、Y0 = 底部（或頂部）對齊畫面高度的哪個位置、cw = 這組的寬度（畫面太窄時自動縮小）。
   pre:true = 蠟燭一開始就在（只是還沒點火），像第三關的燭台。 */
const CX = 953.6;
const ONE_POS = [[948.84, 257.72]]; // 一根燭台的蠟燭位置
const THREE_POS = [
  [626.57, 577.3],
  [944.91, 344.14],
  [1251.81, 419.25],
]; // 三根燭台的蠟燭位置：0 = 左、1 = 中、2 = 右
const THREE_ORDER = [1, 2, 0]; // 點火的順序：中 → 右 → 左（想換就改這串數字）
const BOWL_POS = [
  [730.72, 668.8],
  [822.44, 423.98],
  [908.23, 498.6],
  [1030.96, 563.15],
  [1087.71, 299.15],
  [1228.3, 662.84],
]; // 大爐子的蠟燭位置：0 = 小的（左）、1 = 細高（左）、2 = 中間、3 = 滴蠟的、4 = 最高（右）、5 = 小的（右）
const BOWL_ORDER = [4, 1, 2, 3, 5, 0]; // 點火的順序：最高 → 細高 → 中間 → 滴蠟 → 小右 → 小左（想換就改這串數字）
const BOWL_Z = [3, 1, 4, 6, 2, 5]; // 畫的前後順序（數字大的在前面）：照你 SVG 的疊法，蠟燭互相擋住時才需要動它
const LEVELS = [
  {
    name: "第一關",
    phases: [
      {
        view: { vs: 0.72, cx: CX, Y0: 0.78, cw: 300 },
        c: [{ d: 0, ax: CX, ay: 378 }],
      }, // 先一根
      {
        view: { vs: 0.72, cx: CX, Y0: 0.78, cw: 1000 },
        c: [
          { d: 0, ax: CX - 393, ay: 378 },
          { d: 1, ax: CX, ay: 378 },
          { d: 2, ax: CX + 393, ay: 378 },
        ],
      },
    ],
  }, // 再三根
  {
    name: "第二關",
    phases: [
      {
        view: { vs: 0.8, cx: CX, Y0: 0.795, cw: 1100 },
        c: [
          { d: 5, ax: CX - 400, ay: 415.7 },
          { d: 4, ax: CX, ay: 535.0 },
          { d: 3, ax: CX + 400, ay: 712.5 },
        ],
      },
    ],
  }, // 高 → 中 → 低（越來越矮、越來越融化）。想換順序：改每一根的 d（3 = 低、4 = 中、5 = 高）
  {
    name: "第三關",
    phases: [
      {
        view: { vs: 0.85, cx: CX, top: 140, Y0: 0.21, cw: 500 },
        stand: STANDS.one,
        noCount: true,
        c: [{ d: 6, ax: ONE_POS[0][0], ay: ONE_POS[0][1], pre: true }],
      }, // 一根的燭台
      {
        view: { vs: 0.85, cx: CX, top: 264, Y0: 0.17, cw: 900 },
        stand: STANDS.three,
        noCount: true,
        c: THREE_ORDER.map((i) => ({
          d: 7 + i,
          ax: THREE_POS[i][0],
          ay: THREE_POS[i][1],
          pre: true,
        })),
      }, // 三根的燭台
      {
        view: { vs: 0.9, cx: CX, top: 240, Y0: 0.13, cw: 900 },
        stand: STANDS.bowl,
        noCount: true,
        c: BOWL_ORDER.map((i) => ({
          d: 10 + i,
          z: BOWL_Z[i],
          ax: BOWL_POS[i][0],
          ay: BOWL_POS[i][1],
          pre: true,
        })),
      },
    ],
  }, // 大爐子
];
const TOTAL = LEVELS.reduce(
  (s, l) => s + l.phases.reduce((t, p) => t + p.c.length, 0),
  0,
);

/* ============ 小工具 ============ */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ss = (x) => x * x * (3 - 2 * x);
const hex = (h) => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mixc = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const WHITE = [255, 255, 255];

function noiseTile(fn) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d"),
    d = x.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) {
    const p = fn();
    d.data[i] = p[0];
    d.data[i + 1] = p[1];
    d.data[i + 2] = p[2];
    d.data[i + 3] = p[3];
  }
  x.putImageData(d, 0, 0);
  return c;
}
const NA = noiseTile(() => [255, 255, 255, 215 + Math.random() * 40]); // 圈圈、氣流的顆粒（挖出細洞）
const NC = noiseTile(() => [
  120 + Math.random() * 135,
  120 + Math.random() * 135,
  120 + Math.random() * 135,
  8 + Math.random() * 18,
]); // 上面的彩色細點

const prog = (c) => clamp(c.energy / c.need, 0, 1);
function mk(o, need) {
  return {
    pal: o.pal !== undefined ? o.pal : 0,
    d: o.d | 0,
    x: o.x || 0,
    y: o.y || 0,
    w: o.w || 0,
    ax: o.ax,
    ay: o.ay,
    pre: !!o.pre,
    z: o.z | 0,
    need: need || 1,
    st: "pending",
    at: null,
    energy: 0,
    acc: 0,
    ph: Math.random() * 9,
    smk: Math.random() * 9,
    litT: 0,
    outT: 0,
    alpha: 1,
    wind: 0,
    qi: 0,
    armed: true,
  };
}
const dz = (k) => DES[k.d % DES.length]; // 這根蠟燭用哪一種造型
const FLAME_C = -0.6,
  FLOW_C = -0.465; // 圈圈、氣流對準火焰的哪裡（火焰高度的倍數，往上為負）

/* ============ 畫面：光暈、氣流、煙、蠟燭、圈圈、粒子 ============ */
class Stage {
  constructor(cv) {
    this.cv = cv;
    this.ctx = cv.getContext("2d");
    this.gl = document.createElement("canvas");
    this.g = this.gl.getContext("2d");
    this.cl = document.createElement("canvas");
    this.c = this.cl.getContext("2d");
    this.sc = document.createElement("canvas");
    this.s = this.sc.getContext("2d");
    this.W = 0;
    this.H = 0;
    this.parts = [];
    this.qp = [];
    this.view = null;
    this.resize();
  }
  resize() {
    const r = this.cv.getBoundingClientRect(),
      w = Math.max(2, Math.round(r.width)),
      h = Math.max(2, Math.round(r.height));
    if (w === this.W && h === this.H) return;
    this.W = this.cv.width = this.gl.width = this.cl.width = this.sc.width = w;
    this.H =
      this.cv.height =
      this.gl.height =
      this.cl.height =
      this.sc.height =
        h;
    this.pa = this.g.createPattern(NA, "repeat");
    this.pc = this.g.createPattern(NC, "repeat");
  }
  emit(k, n, burst) {
    // 火光碎成細小的沙粒，飄走
    const D = dz(k),
      w = k.w * this.H,
      u = w / D.bw,
      kk = this.H / 800,
      x = k.x * this.W,
      y = k.y * this.H + D.pv[1] * u,
      fh = (D.pv[1] - D.top) * u;
    for (let i = 0; i < n; i++)
      this.parts.push({
        x: x + (Math.random() - 0.5) * 0.7 * w,
        y: y - fh * (0.1 + Math.random() * 0.8),
        vx: (Math.random() - 0.5) * (burst ? 120 : 24) * kk,
        vy: -(25 + Math.random() * 70) * kk * (burst ? 1.7 : 1),
        life: 0,
        max: 0.7 + Math.random() * 0.9,
        r:
          (0.5 + Math.random() * 0.7) *
          Math.max(0.8, kk) *
          (0.8 + (0.2 * k.w) / 0.09),
      });
  }
  step(dt, cs) {
    const P = this.parts;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.992;
      if (p.life > p.max) P.splice(i, 1);
    }
    const Q = this.qp;
    for (let i = Q.length - 1; i >= 0; i--) {
      Q[i].u += dt * Q[i].sp;
      if (Q[i].u >= 1) Q.splice(i, 1);
    }
    if (cs)
      for (const k of cs) {
        // 吹氣的時候，一點一點的細沙「氣流」從畫面下方（嘴巴的位置）吹向蠟燭
        if (k.st !== "lit" || !(k.qi > 0.15)) continue;
        const n = k.qi * dt * 320,
          m = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0),
          W = this.W,
          H = this.H,
          w = k.w * H,
          D = dz(k),
          fy = (FLOW_C * D.fh * w) / D.bw;
        for (let i = 0; i < m && Q.length < 600; i++)
          Q.push({
            sx: W * (0.44 + 0.12 * Math.random()),
            sy: H * (1.02 + 0.04 * Math.random()),
            ex: k.x * W + (Math.random() - 0.5) * w * 0.9,
            ey: k.y * H + fy + (Math.random() - 0.5) * w * 0.9,
            u: 0,
            sp: 0.85 + Math.random() * 0.7,
            r: 0.45 + Math.random() * 0.7,
            bend: (Math.random() - 0.5) * 0.35,
            c: PAIRS[(k.pal | 0) % PAIRS.length][0],
          });
      }
  }

  smokeArt(k, now) {
    // 用你畫的煙圖：先往上長出來，然後整條一起慢慢散開（上面先淡、越來越模糊、越來越寬），最後完全消失，不會剩一小段
    const s = this.s,
      H = this.H,
      W = this.W,
      w = k.w * H,
      D = dz(k),
      u = w / D.bw,
      age = now - k.outT,
      END = 3.4;
    if (age >= END) return false;
    const head = 1 - Math.pow(1 - clamp(age / 1.3, 0, 1), 2.2); // 長出來的高度：先快後慢
    const im = ART.img.sm,
      sw = im.naturalWidth,
      sh = im.naturalHeight,
      p = D.sm,
      SS = SMOKE_SCALE;
    const sw0 = sw * p[4],
      sh0 = sh * p[5],
      smH = sh0 * SS,
      smW = sw0 * SS,
      smY = p[2] + sh0 - smH,
      smX = p[1] + sw0 / 2 - smW / 2; // 放大，底部（接燭芯的地方）不動（單位：畫板）
    const rise = age * 0.16 * w,
      ox = k.x * W,
      oy = k.y * H - rise,
      cxm = ox + (smX + smW / 2) * u,
      ww = smW * u * (1 + 0.3 * age),
      STR = 64;
    this.sb = Math.max(
      this.sb,
      (6 * ss(clamp((age - 0.7) / 2.4, 0, 1)) * H) / 800,
    );
    let drew = false;
    s.save();
    for (let i = 0; i < STR; i++) {
      const v0 = i / STR,
        v1 = (i + 1) / STR,
        vm = (v0 + v1) / 2;
      if (v0 > head) continue;
      const t0 = 1.0 + 0.9 * (1 - vm),
        gone = 1 - ss(clamp((age - t0) / 1.5, 0, 1)); // 越上面越早散
      const a = 0.95 * gone * clamp((head - vm) / 0.2, 0, 1);
      if (a <= 0.01) continue;
      const wig = Math.sin(age * 1.7 + vm * 3.4 + k.smk) * 0.18 * vm * smW * u;
      s.globalAlpha = a;
      drew = true; // 每一條的邊界對齊到整數像素，條和條之間不會有線
      const s0 = Math.round(sh * (1 - v1)),
        s1 = Math.round(sh * (1 - v0)),
        d0 = Math.round(oy + (smY + smH * (1 - v1)) * u),
        d1 = Math.round(oy + (smY + smH * (1 - v0)) * u);
      if (s1 > s0 && d1 > d0)
        s.drawImage(
          im,
          0,
          s0,
          sw,
          s1 - s0,
          cxm - ww / 2 + wig,
          d0,
          ww,
          d1 - d0,
        );
    }
    s.restore();
    return drew;
  }
  candleArt(k, now) {
    // 燭身（含上面那塊蠟）→ 燭芯 → 火焰（照你 SVG 的疊法）
    const c = this.c,
      W = this.W,
      H = this.H,
      w = k.w * H,
      D = dz(k),
      u = w / D.bw,
      im = ART.img;
    c.save();
    c.translate(k.x * W, k.y * H);
    c.scale(u, u);
    c.imageSmoothingQuality = "high";
    const P = (p, img) => {
      c.save();
      c.translate(p[1], p[2]);
      c.rotate(p[3]);
      c.scale(p[4], p[5]);
      c.drawImage(img || im[p[0]], 0, 0);
      c.restore();
    }; // 畫一個圖層
    const PB = () => {
      c.save();
      c.scale(D.bx || 1, 1);
      P(D.body);
      c.restore();
    }; // 燭身（第二關的蠟燭 bx<1 = 變瘦，以火焰為中心左右縮）
    const dim = k.pre ? 1 : 1 - OUT_FADE; // 還沒點火 / 熄滅了的蠟燭，變淡的程度
    if (k.st === "pending") {
      c.globalAlpha = k.alpha * dim;
      PB();
      P(D.wo);
      c.restore();
      return;
    } // 燭台上還沒點火的蠟燭
    if (k.st === "out") {
      // 熄滅後：沒有火光了，整根蠟燭慢慢變淡（透明度降低），微微消失在黑暗裡，不是變黑
      const fo = k.pre
        ? 1
        : 1 - OUT_FADE * ss(clamp((now - k.outT) / 1.2, 0, 1)); // 燭台上的蠟燭不變淡
      c.globalAlpha = k.alpha * fo;
      PB();
      P(D.wo);
      c.restore();
      return;
    }
    const born = ss(clamp((now - k.litT) / (k.pre ? 0.5 : 0.7), 0, 1)); // 新出現的蠟燭慢慢浮現；燭台上的蠟燭則是從淡淡的亮起來
    c.globalAlpha = k.alpha * (k.pre ? dim + (1 - dim) * born : born);
    PB();
    const appear = ss(Math.min(1, (now - k.litT) / 0.4)),
      pg = prog(k),
      wind = k.wind,
      fade = ss(clamp((pg - 0.2) / 0.8, 0, 1));
    const dir = k.x >= 0.5 ? 1 : -1; // 火焰被吹得往外歪
    const rot =
      0.03 * Math.sin(now * 2.3 + k.ph) +
      0.015 * Math.sin(now * 5.1 + k.ph * 2) +
      dir * wind * (0.2 + 0.06 * Math.sin(now * 27 + k.ph)) +
      fade * 0.28 * Math.sin(now * (14 + fade * 16) + k.ph);
    const sy =
      (1 +
        0.045 * Math.sin(now * 8 + k.ph) +
        0.02 * Math.sin(now * 21 + k.ph)) *
      (1 - wind * 0.1) *
      (1 - fade * 0.22);
    const fa =
      k.alpha *
      born *
      (1 - fade * 0.8) *
      (1 - fade * 0.12 * (0.5 + 0.5 * Math.sin(now * 45 + k.ph)));
    c.globalAlpha = k.alpha * born;
    if (!WICK_FRONT) P(D.wick);
    c.save();
    c.globalAlpha = fa;
    c.translate(D.pv[0], D.pv[1]);
    c.rotate(rot);
    c.scale(appear * (1 - fade * 0.12), appear * sy);
    c.translate(-D.pv[0], -D.pv[1]);
    P(D.flame, ART.flames[(k.pal | 0) % ART.flames.length]);
    c.restore();
    c.globalAlpha = k.alpha * born;
    if (WICK_FRONT) P(D.wick);
    c.restore();
  }
  glowArt(k, now) {
    // 你畫的那圈暖暖的光暈：亮起來、微微呼吸、快熄滅時變淡
    const ctx = this.ctx,
      W = this.W,
      H = this.H,
      w = k.w * H,
      D = dz(k),
      u = w / D.bw,
      p = D.glow;
    let gi =
      k.st === "lit"
        ? Math.min(1, (now - k.litT) / 0.5)
        : Math.max(0, 1 - (now - k.outT) / 1.1);
    gi *= k.alpha;
    if (gi <= 0) return;
    gi *=
      0.94 +
      0.06 * Math.sin(now * 7 + k.ph) +
      0.03 * Math.sin(now * 17 + k.ph * 2);
    if (k.st === "lit") gi *= 1 - ss(clamp((prog(k) - 0.2) / 0.8, 0, 1)) * 0.75;
    const z = u * (k.st === "lit" ? 1.04 : 1);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = clamp(gi, 0, 1);
    ctx.translate(k.x * W, k.y * H);
    ctx.scale(z, z);
    ctx.translate(p[1], p[2]);
    ctx.scale(p[4], p[5]);
    ctx.drawImage(
      ART.glows ? ART.glows[(k.pal | 0) % ART.glows.length] : ART.img.gl,
      0,
      0,
    );
    ctx.restore();
  }
  standArt(front) {
    // 第三關的燭台：後層（柱子、手臂）放在最底下，火光的光暈疊在它上面；前層（兩個碗）畫在蠟燭前面
    const v = this.view;
    if (!v || !v.stand || !ART.ok || v.a <= 0 || (front && !v.stand.front))
      return;
    const ctx = this.ctx,
      p = front ? v.stand.front : v.stand.back;
    ctx.save();
    ctx.globalAlpha = v.a;
    ctx.translate(v.ox, v.oy);
    ctx.scale(v.s, v.s);
    ctx.imageSmoothingQuality = "high";
    ctx.translate(p[1], p[2]);
    ctx.scale(p[4], p[5]);
    ctx.drawImage(ART.img[p[0]], 0, 0);
    ctx.restore();
  }
  draw(now, cs) {
    this.resize();
    const W = this.W,
      H = this.H,
      g = this.g,
      c = this.c,
      s = this.s,
      ctx = this.ctx;
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    if (this.clear) ctx.clearRect(0, 0, W, H);
    else {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, H);
    } // clear = true：背景透明（前導動畫用）
    this.standArt(); // 0) 燭台（第三關）
    if (ART.ok)
      for (const k of cs) {
        if (k.st !== "pending") this.glowArt(k, now);
      } // 1) 光暈（你畫的）
    // 2) 圈圈（跟進度條同一種線，色票的顏色）：圈圈補滿，蠟燭就熄了。沒準備好（嘴巴還沒放鬆）時，圈圈比較淡
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, W, H);
    for (const k of cs) {
      if (k.st !== "lit" || k.alpha <= 0 || k.noRing) continue;
      const D = dz(k),
        tint = tintOf(k),
        w = k.w * H,
        cx = k.x * W,
        cy = k.y * H + (FLAME_C * D.fh * w) / D.bw,
        r = w * 1.6,
        pr = prog(k),
        ra = k.armed ? 1 : 0.35;
      g.lineCap = "round";
      g.strokeStyle = rgba(tint, 0.5 * k.alpha * ra);
      g.lineWidth = Math.max(1.5, w * 0.03);
      g.beginPath();
      g.arc(cx, cy, r, 0, 6.283);
      g.stroke();
      if (pr > 0.004) {
        g.strokeStyle = rgba(tint, 0.98 * k.alpha);
        g.lineWidth = Math.max(2.5, w * 0.06);
        g.beginPath();
        g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + 6.283 * pr);
        g.stroke();
      }
    }
    g.globalCompositeOperation = "lighter"; // 2.5) 吹氣：一點一點的細沙氣流，從畫面下方吹向蠟燭
    for (const p of this.qp) {
      const u = p.u,
        mx = (p.sx + p.ex) / 2,
        my = (p.sy + p.ey) / 2,
        dx = p.ex - p.sx,
        dy = p.ey - p.sy;
      const cx = mx - dy * p.bend,
        cy = my + dx * p.bend;
      const x = (1 - u) * (1 - u) * p.sx + 2 * (1 - u) * u * cx + u * u * p.ex,
        y = (1 - u) * (1 - u) * p.sy + 2 * (1 - u) * u * cy + u * u * p.ey;
      g.fillStyle = rgba(hex(p.c), Math.sin(Math.PI * u) * 0.9);
      const gs_ = p.r * (1 - 0.3 * u) * 2;
      g.fillRect(x - gs_ / 2, y - gs_ / 2, gs_, gs_); // 細小的沙粒（方形的小點）
    }
    g.globalCompositeOperation = "destination-in";
    g.save();
    g.translate((Math.random() * 256) | 0, (Math.random() * 256) | 0); // 顆粒感：先挖出細洞
    g.fillStyle = this.pa;
    g.fillRect(-256, -256, W + 512, H + 512);
    g.restore();
    g.globalCompositeOperation = "source-atop";
    g.save();
    g.translate((Math.random() * 256) | 0, (Math.random() * 256) | 0); // 再撒上彩色細點
    g.fillStyle = this.pc;
    g.fillRect(-256, -256, W + 512, H + 512);
    g.restore();
    g.globalCompositeOperation = "source-over";
    ctx.drawImage(this.gl, 0, 0);

    // 3) 蠟燭：燭身、火焰、燭芯
    c.globalCompositeOperation = "source-over";
    c.clearRect(0, 0, W, H);
    const cz = cs.some((k) => k.z) ? [...cs].sort((p, q) => p.z - q.z) : cs; // 蠟燭互相擋住時，照 z 由後往前畫
    if (ART.ok)
      for (const k of cz) {
        if ((k.st !== "pending" || k.pre) && k.alpha > 0)
          this.candleArt(k, now);
      }
    ctx.drawImage(this.cl, 0, 0);
    this.standArt(true); // 3.5) 燭台前層（碗）蓋在燭身底部

    // 4) 煙：照你畫的，從燭芯飄起來、慢慢扭動、散掉。像真的煙一樣
    s.globalCompositeOperation = "source-over";
    s.globalAlpha = 1;
    s.clearRect(0, 0, W, H);
    let anySmoke = false;
    this.sb = 0;
    if (ART.ok)
      for (const k of cs) {
        if (k.st === "out" && this.smokeArt(k, now)) anySmoke = true;
      }
    if (anySmoke) {
      if (this.sb > 0.3) {
        ctx.save();
        ctx.filter = "blur(" + this.sb.toFixed(1) + "px)";
        ctx.drawImage(this.sc, 0, 0);
        ctx.restore();
      } // 越散越模糊
      else ctx.drawImage(this.sc, 0, 0);
    }

    // 5) 快熄滅時，火光碎成暖黃色的細沙粒飄走
    ctx.globalCompositeOperation = "lighter";
    for (const p of this.parts) {
      ctx.fillStyle = rgba(SPARK, (1 - p.life / p.max) * 0.9);
      const s_ = p.r * (1 - (p.life / p.max) * 0.4) * 2;
      ctx.fillRect(p.x - s_ / 2, p.y - s_ / 2, s_, s_);
    }
    ctx.globalCompositeOperation = "source-over";
  }
}
const stage = new Stage($("stage"));

/* ============ 前導動畫（三幕）：1 蠟燭出現、火光搖曳 → 2 猴子嘟嘴吹氣（臉不動，只有「氣」從嘴巴吹出來）→ 3 圈圈轉完、火光熄滅。前導畫面和「說明／導覽」都用這個 ============ */
const CAPS = ["當蠟燭在螢幕中出現時", "嘴巴呈現 O 型並吹氣", "蠟燭就會熄滅"];
const SCENE_SEC = [3, 3.6, 4.6]; // 三幕各幾秒（想讓哪一幕久一點就改這裡）
/* 猴子（第二幕）：臉固定不動，只有「氣」從嘴巴吹出來。兩張圖疊在一起，座標都是你「猴臉吹氣-glow.svg」的畫板單位 */
const MONKEY = { face: "mk", breath: "mp", x: 292.5, y: 27, w: 553, h: 468.5 }; // 兩張圖在畫板上的位置和大小（臉在下、氣在上）
const MONKEY_MOUTH = { x: 551, y: 368.5 }; // 氣從這裡冒出來（嘴巴的位置）；氣會以這一點為中心由小慢慢變大
const MONKEY_SIZE = 0.62; // 猴子佔畫面「寬度」的多少（0.8 = 80%）。想讓它跟蠟燭一樣大就調這裡
const BREATH_GROW = 2.0; // 氣從嘴巴吹到完整大小要幾秒
const BREATH_FROM = 0.04; // 氣一開始有多小（1 = 完整大小）
class IntroAnim {
  constructor(canvas, capEl) {
    this.st = new Stage(canvas);
    this.st.clear = true;
    this.cap = capEl;
    this.ic = mk({ x: 0.5, y: 0.38, w: 0.12, pal: 3 }, 1);
    this.reset();
  }
  reset() {
    this.scene = -1;
    this.t0 = performance.now() / 1000;
  }
  caption(i) {
    const el = this.cap;
    el.classList.add("out");
    setTimeout(() => {
      el.textContent = CAPS[i];
      el.classList.remove("out");
    }, 300);
  }
  face(now, a, lt) {
    // 猴子固定不動；氣從嘴巴慢慢吹出來
    if (a <= 0.003 || !ART.ok) return;
    const st = this.st,
      ctx = st.ctx,
      W = st.W,
      H = st.H,
      M = MONKEY,
      s = (W * MONKEY_SIZE) / M.w,
      grow = ss(clamp(lt / BREATH_GROW, 0, 1));
    ctx.save();
    ctx.translate(W / 2 - (M.x + M.w / 2) * s, H / 2 - (M.y + M.h / 2) * s);
    ctx.scale(s, s);
    ctx.imageSmoothingQuality = "high";
    ctx.globalAlpha = a;
    ctx.drawImage(ART.img[M.face], M.x, M.y, M.w, M.h);
    if (grow > 0.002) {
      // 氣：以嘴巴為起點，由小變大、同時慢慢浮現
      const g = BREATH_FROM + (1 - BREATH_FROM) * grow;
      ctx.translate(MONKEY_MOUTH.x, MONKEY_MOUTH.y);
      ctx.scale(g, g);
      ctx.translate(-MONKEY_MOUTH.x, -MONKEY_MOUTH.y);
      ctx.globalAlpha = a * Math.min(1, grow * 2.5);
      ctx.drawImage(ART.img[M.breath], M.x, M.y, M.w, M.h);
    }
    ctx.restore();
  }
  frame(now, dt) {
    const total = SCENE_SEC[0] + SCENE_SEC[1] + SCENE_SEC[2],
      T = (now - this.t0) % total,
      ic = this.ic,
      st = this.st;
    let sc = 0,
      lt = T;
    while (sc < 2 && lt >= SCENE_SEC[sc]) {
      lt -= SCENE_SEC[sc];
      sc++;
    }
    const reset = () => {
      st.parts.length = 0;
      st.qp.length = 0;
      ic.st = "lit";
      ic.litT = now;
      ic.energy = 0;
      ic.alpha = 0;
      ic.wind = 0;
      ic.qi = 0;
      ic.armed = true;
    };
    if (sc !== this.scene) {
      this.scene = sc;
      this.caption(sc);
      reset();
    }
    let faceA = 0,
      fade = 0;
    if (sc === 0) {
      ic.alpha =
        ss(clamp(lt / 0.5, 0, 1)) *
        (1 - ss(clamp((lt - (SCENE_SEC[0] - 0.4)) / 0.4, 0, 1)));
    } // 蠟燭淡入（火光自己會搖）、結尾淡出
    if (sc === 1) {
      ic.alpha = 0;
      faceA =
        ss(clamp(lt / 0.4, 0, 1)) *
        (1 - ss(clamp((lt - (SCENE_SEC[1] - 0.4)) / 0.4, 0, 1)));
    }
    if (sc === 2) {
      ic.alpha = ss(clamp(lt / 0.4, 0, 1));
      if (ic.st === "lit") {
        const b = 0.85 + 0.15 * Math.sin(now * 3);
        ic.wind = b;
        ic.qi = b;
        ic.energy = ic.need * clamp((lt - 0.3) / 1.6, 0, 1);
        if (lt > 2.1) {
          ic.st = "out";
          ic.outT = now;
          ic.wind = 0;
          ic.qi = 0;
          st.emit(ic, 110, true);
        }
      }
      fade = ss(clamp((lt - (SCENE_SEC[2] - 0.5)) / 0.5, 0, 1));
    }
    if (ic.st === "lit" && prog(ic) > 0.3 && Math.random() < dt * 30 * prog(ic))
      st.emit(ic, 4);
    st.step(dt, [ic]);
    st.draw(now, [ic]);
    this.face(now, faceA, lt);
    if (fade > 0) {
      st.ctx.globalCompositeOperation = "destination-out";
      st.ctx.globalAlpha = fade;
      st.ctx.fillStyle = "#000";
      st.ctx.fillRect(0, 0, st.W, st.H);
      st.ctx.globalAlpha = 1;
      st.ctx.globalCompositeOperation = "source-over";
    }
  }
}
const intro = new IntroAnim($("introCanvas"), $("introCaption"));
const guide = new IntroAnim($("guideCanvas"), $("guideCaption"));

/* ============ 聲音（木魚「咚」、輕輕的鈴），音量由選單調整 ============ */
let actx = null,
  master = null,
  vol = 0.7;
try {
  const v = parseFloat(localStorage.getItem("xiuxing-vol"));
  if (!isNaN(v)) vol = clamp(v, 0, 1);
} catch (e) {}
function ensureAudio() {
  if (!actx) {
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      master = actx.createGain();
      master.gain.value = vol;
      master.connect(actx.destination);
    } catch (e) {}
  }
  if (actx && actx.state === "suspended") actx.resume();
}
function setVol(v) {
  vol = clamp(v, 0, 1);
  if (master) master.gain.value = vol;
  try {
    localStorage.setItem("xiuxing-vol", String(vol));
  } catch (e) {}
}
function knock(v = 0.3, f = 560) {
  if (!actx || vol <= 0) return;
  const t = actx.currentTime,
    out = master;
  const o = actx.createOscillator(),
    e = actx.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.14);
  e.gain.setValueAtTime(0, t);
  e.gain.linearRampToValueAtTime(v, t + 0.004);
  e.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
  o.connect(e);
  e.connect(out);
  o.start(t);
  o.stop(t + 0.34);
  const o2 = actx.createOscillator(),
    e2 = actx.createGain();
  o2.type = "triangle";
  o2.frequency.setValueAtTime(f * 2.3, t);
  o2.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.08);
  e2.gain.setValueAtTime(0, t);
  e2.gain.linearRampToValueAtTime(v * 0.25, t + 0.003);
  e2.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
  o2.connect(e2);
  e2.connect(out);
  o2.start(t);
  o2.stop(t + 0.12);
}
function hiss(v = 0.07) {
  // 熄滅的聲音：很小聲、很輕的「薩——」，像煙慢慢散掉
  if (!actx || vol <= 0) return;
  const t = actx.currentTime,
    d = 1.6,
    n = Math.floor(actx.sampleRate * d),
    buf = actx.createBuffer(1, n, actx.sampleRate),
    ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
  const src = actx.createBufferSource();
  src.buffer = buf;
  const bp = actx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(2600, t);
  bp.frequency.exponentialRampToValueAtTime(5200, t + d);
  bp.Q.value = 0.7; // 頻率慢慢往上飄
  const e = actx.createGain();
  e.gain.setValueAtTime(0, t);
  e.gain.linearRampToValueAtTime(v, t + 0.12);
  e.gain.exponentialRampToValueAtTime(0.0005, t + d);
  src.connect(bp);
  bp.connect(e);
  e.connect(master);
  src.start(t);
  src.stop(t + d);
}
function bell(f = 660, v = 0.1) {
  if (!actx || vol <= 0) return;
  const t = actx.currentTime;
  for (const [m, a, d] of [
    [1, 1, 1.6],
    [2.76, 0.35, 0.9],
  ]) {
    const o = actx.createOscillator(),
      e = actx.createGain();
    o.type = "sine";
    o.frequency.value = f * m;
    e.gain.setValueAtTime(0, t);
    e.gain.linearRampToValueAtTime(v * a, t + 0.01);
    e.gain.exponentialRampToValueAtTime(0.0008, t + d);
    o.connect(e);
    e.connect(master);
    o.start(t);
    o.stop(t + d + 0.05);
  }
}

/* ============ 吹氣偵測（MediaPipe 臉部，看嘴巴有沒有嘟起來） ============ */
const cam = $("cam");
if (DEBUG)
  cam.style.cssText =
    "position:fixed;right:10px;bottom:10px;width:220px;height:165px;opacity:.9;transform:scaleX(-1);z-index:99;pointer-events:none"; // ?debug 時顯示鏡頭畫面，方便確認鏡頭有沒有開
let lm = null,
  camOn = false,
  kbMode = false,
  kb = false,
  lastVT = -1,
  rawG = 0,
  dbgText = "";
function camErrorText(e) {
  const n = e && e.name;
  if (location.protocol === "file:")
    return "請不要直接點兩下打開檔案。在 VS Code 對 index.html 按右鍵，選「Open with Live Server」，用 127.0.0.1:5500 開。";
  return n === "NotAllowedError"
    ? "鏡頭被擋住了。點網址列左邊的小圖示，把相機改成允許，再重新整理。Mac 還要到系統設定的隱私權與安全性，確認 Chrome 有開。"
    : n === "NotFoundError"
      ? "找不到鏡頭。"
      : n === "NotReadableError"
        ? "鏡頭被別的程式佔住了（像是 Zoom，或另一個還開著的分頁），先關掉再試一次。"
        : "鏡頭開不起來：" + (e ? e.name + " " + e.message : "不明原因");
}
async function openCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
    throw {
      name: "NoMediaDevices",
      message:
        "這個網址不能開鏡頭，請用 Live Server 的 127.0.0.1:5500 或 localhost 開。",
    };
  let stream = null,
    err = null;
  for (const v of [
    { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
    true,
  ]) {
    // 寬螢幕畫面，拍到的範圍比較大，臉比較不容易被切掉
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: v,
        audio: false,
      });
      break;
    } catch (e) {
      err = err || e;
      console.warn("getUserMedia 失敗", v, e);
    }
  }
  if (!stream) throw err;
  cam.srcObject = stream;
  try {
    await cam.play();
  } catch (e) {
    console.warn("video.play 失敗", e);
  }
  await new Promise((r) => {
    if (cam.readyState >= 2) return r();
    const t = setTimeout(r, 3000);
    cam.onloadeddata = () => {
      clearTimeout(t);
      r();
    };
  });
  camOn = true;
}

let modelErr = "";
async function loadFaceModel() {
  // 鏡頭開了之後，在背景載入臉部偵測；每一條路都試，失敗會記下原因
  const errs = [];
  for (const base of CDNS) {
    let mod = null;
    for (const url of [base + "/vision_bundle.mjs", base]) {
      try {
        const m = await import(url);
        if (m && m.FaceLandmarker && m.FilesetResolver) {
          mod = m;
          break;
        }
        errs.push(url + " → 載進來了但沒有 FaceLandmarker");
      } catch (e) {
        errs.push(url + " → " + ((e && e.message) || e));
      }
    }
    if (!mod) continue;
    try {
      const fs = await mod.FilesetResolver.forVisionTasks(base + "/wasm");
      for (const model of [FACE_MODEL, "face_landmarker.task"]) {
        // 先抓網路上的模型，不行再找同資料夾的 face_landmarker.task
        for (const del of ["GPU", "CPU"]) {
          try {
            lm = await mod.FaceLandmarker.createFromOptions(fs, {
              baseOptions: { modelAssetPath: model, delegate: del },
              runningMode: "VIDEO",
              numFaces: 1,
              outputFaceBlendshapes: true,
              minFaceDetectionConfidence: 0.3,
              minFacePresenceConfidence: 0.3,
              minTrackingConfidence: 0.3,
            });
            return true;
          } catch (e) {
            errs.push(
              model.split("/").pop() +
                "（" +
                del +
                "）→ " +
                ((e && e.message) || e),
            );
          }
        }
      }
    } catch (e) {
      errs.push(base + "/wasm → " + ((e && e.message) || e));
    }
  }
  console.warn("臉部偵測載入失敗，每一條路的原因：\n" + errs.join("\n"));
  modelErr = String(errs[0] || "").slice(0, 170);
  lm = null;
  return false;
}
function stopCam() {
  if (cam.srcObject) {
    cam.srcObject.getTracks().forEach((t) => t.stop());
    cam.srcObject = null;
  }
  camOn = false;
  lm = null;
  rawG = 0;
  micOn = false;
  micG = 0;
  if (mstream) {
    mstream.getTracks().forEach((t) => t.stop());
    mstream = null;
  }
}
let micOn = false,
  micG = 0,
  micLvl = 0,
  mbase = 0.5,
  an = null,
  mbuf = null,
  mstream = null;
async function openMic() {
  // 麥克風：聽有沒有「氣」吹過去（關掉消除噪音，不然氣聲會被當成雜訊濾掉）
  try {
    ensureAudio();
    if (!actx) return false;
    mstream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    const src = actx.createMediaStreamSource(mstream);
    an = actx.createAnalyser();
    an.fftSize = 1024;
    an.smoothingTimeConstant = 0.4;
    an.minDecibels = -90;
    an.maxDecibels = -20;
    src.connect(an);
    mbuf = new Uint8Array(an.frequencyBinCount);
    mbase = 0.5;
    micOn = true;
    return true; // 沒有接到喇叭，不會有回音
  } catch (e) {
    console.warn("麥克風開不起來", e);
    micOn = false;
    return false;
  }
}
let mhist = [],
  mt = 0,
  mq = [],
  mbaseT = 0;
function micTick(dt) {
  // 氣吹到麥克風，會有一陣低頻的「呼——」轟聲；人聲、音樂、杯盤聲大多是中高頻，所以只聽低頻
  if (!micOn) return;
  an.getByteFrequencyData(mbuf);
  let sum = 0;
  for (let i = 1; i < 25; i++) sum += mbuf[i]; // 大約 45 ~ 1100 Hz，耳機麥克風的氣聲也收得到
  const lvl = sum / 24 / 255;
  micLvl = lvl;
  mt += dt;
  if (mt >= 0.05) {
    mt = 0;
    mhist.push(lvl);
    if (mhist.length > 160) mhist.shift();
  } // 記下最近 8 秒
  mbaseT -= dt;
  if (mbaseT <= 0 || mhist.length < 20) {
    mbaseT = 0.25;
    const a = mhist.slice().sort((x, y) => x - y);
    mbase = a.length
      ? a[Math.floor(a.length * (mhist.length < 20 ? 0 : 0.25))]
      : lvl;
  } // 基準 = 最近 8 秒裡比較安靜的那一段（吵鬧的環境也會跟著校準）
  const g = clamp((lvl - mbase - MIC_MIN) / (MIC_FULL - MIC_MIN), 0, 1);
  mq.push(g);
  if (mq.length > 5) mq.shift();
  micG = Math.min(...mq); // 要連續一小段時間都有，突然的一聲碰撞、說話不算
}
let fq = [],
  base = 0.5,
  faceLast = -99;
const TO = { h: [], b: 0.5, c: 0 },
  TP = { h: [], b: 0.5, c: 0 };
function trk(t, v) {
  // 自動校準：取最近 10 秒裡偏低的那一段當作「放鬆」的值（吹氣只佔一小段時間，不會被帶偏）
  t.h.push(v);
  if (t.h.length > 300) t.h.shift();
  if (t.h.length < 15) t.b = t.h.reduce((x, y) => x + y, 0) / t.h.length;
  else if (++t.c % 10 === 0) {
    const a = t.h.slice().sort((x, y) => x - y);
    t.b = a[Math.floor(a.length * 0.4)];
  }
  return t.b;
} // 最近一次看到臉的時間
function sense() {
  if (!lm || cam.readyState < 2 || cam.currentTime === lastVT) return;
  lastVT = cam.currentTime;
  let r;
  try {
    r = lm.detectForVideo(cam, performance.now());
  } catch (e) {
    console.warn("偵測出錯", e);
    rawG = 0;
    return;
  }
  const bs = r.faceBlendshapes && r.faceBlendshapes[0],
    nowS = performance.now() / 1000;
  rawG = 0;
  if (!bs || !bs.categories) {
    dbgText = "沒有看到臉（把臉放進畫面、光線亮一點）";
    return;
  }
  faceLast = nowS;
  const m = {};
  for (const c of bs.categories) m[c.categoryName] = c.score;
  const jaw0 = m.jawOpen || 0,
    oV = Math.max(
      0,
      Math.max(m.mouthFunnel || 0, m.mouthPucker || 0) -
        JAW_PENALTY * Math.max(0, jaw0 - 0.05),
    ),
    pV = m.cheekPuff || 0; // 只是把嘴張開，臉部偵測也會讓「O 形」分數跳一點，這裡扣掉張嘴的部分                              // O 形嘴 + 鼓起臉頰，兩個都要有才算在吹氣
  const bo = Math.min(trk(TO, oV), 0.25),
    bp = Math.min(trk(TP, pV), 0.08);
  base = bo; // 放鬆基準有上限：就算你一直嘟著，也不會把「嘟嘴」當成放鬆
  const jaw = m.jawOpen || 0,
    smile = Math.max(m.mouthSmileLeft || 0, m.mouthSmileRight || 0);
  const open = 1 - clamp((jaw - JAW_MAX) / 0.3, 0, 1),
    sm = 1 - clamp((smile - 0.4) / 0.3, 0, 1); // 嘴巴張很大、或在笑，就不算
  const so = clamp((oV - bo - BLOW_MIN) / (BLOW_FULL - BLOW_MIN), 0, 1),
    sp = clamp((pV - bp - PUFF_MIN) / (PUFF_FULL - PUFF_MIN), 0, 1);
  const fs_ = so * (PUFF_ASSIST + (1 - PUFF_ASSIST) * sp) * open * sm; // O 形嘴為主；有鼓頰就全速，沒偵測到鼓頰也會慢慢跑
  fq.push(fs_);
  if (fq.length > 3) fq.shift();
  rawG = Math.min(...fq); // 要連續幾張畫面都符合才算，偵測瞬間跳一下不算
  dbgText = `O形 ${oV.toFixed(2)}（基準 ${bo.toFixed(2)}）  鼓頰 ${pV.toFixed(2)}（基準 ${bp.toFixed(2)}）  氣聲 ${micOn ? (micLvl - mbase).toFixed(2) + "（要超過 " + MIC_MIN + "）" : "麥克風沒開"}  張嘴 ${jaw.toFixed(2)}  → 吹氣 ${rawG.toFixed(2)}`;
}

/* ============ 遊戲流程 ============ */
let scr = "intro",
  state = "idle",
  level = -1,
  cs = [],
  t0 = 0,
  until = 0,
  total = 0,
  cur = null,
  gt = 0; // gt = 遊戲時間，暫停的時候不會走
/* 深呼吸倒數：畫面正中間，「3 2 1」大數字 + 「深吸一口氣」+ 吸氣的進度條。數字一秒一個，進度條三秒慢慢補滿，跟著吸氣 */
function ensureBreath() {
  let el = $("breath");
  if (el) return el;
  el = document.createElement("div");
  el.id = "breath";
  el.innerHTML =
    '<div id="count"></div><div id="breathWord">深吸一口氣</div><div id="breathBar"><i></i><b style="left:33.333%"></b><b style="left:66.666%"></b></div>';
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
function setBreath(on, p, tint) {
  const el = ensureBreath();
  el.classList.toggle("on", !!on);
  if (on) {
    const f = el.querySelector("#breathBar i");
    f.style.width = clamp(p, 0, 1) * 100 + "%";
    if (tint) el.style.setProperty("--c", tint);
  }
}
function beatFill(t) {
  // 吸氣進度條跟著拍子：每一拍開頭很快補上三分之一，再慢慢靠近、停一下，等下一個數字出現再補下一段
  t = clamp(t, 0, 2.999);
  const seg = Math.floor(t),
    x = clamp((t - seg) / 0.85, 0, 1);
  return (seg + (1 - Math.pow(1 - x, 2))) / 3;
}
function hideCount() {
  const el = $("count");
  if (el && el.textContent) {
    el.classList.remove("go");
    el.textContent = "";
  }
  setBreath(false, 0);
}
let breathN = 0,
  micHold = -9,
  gs = 0,
  gHold = 0,
  lastGood = -9,
  lastActive = 0,
  toastTxt = "",
  doneAt = 0,
  armed = false,
  calmT = 0;

const DEX_KEY = "xiuxing-dex-v2";
function dexLoad() {
  try {
    const o = JSON.parse(localStorage.getItem(DEX_KEY));
    if (o && o.counts && o.counts.length === 1) return o;
  } catch (e) {}
  return { counts: [0] };
}
let dex = dexLoad();
function dexBump(d) {
  dex.counts[d]++;
  try {
    localStorage.setItem(DEX_KEY, JSON.stringify(dex));
  } catch (e) {}
}

let sysT = 0;
function sys(t, ms) {
  // 畫面下方的提示（不管在哪個畫面都看得到）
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
function setHeader(n, d) {
  let a = $("levelName");
  const b = $("levelDesc");
  if (!a && b) {
    a = document.createElement("span");
    a.id = "levelName";
    b.parentNode.insertBefore(a, b);
  } // 標題列旁邊沒有關卡名稱的位置，就自己補一個
  if (a) a.textContent = n;
  if (b) b.textContent = ""; // 只留「第一關」這樣的小標題，後面不放說明文字
}
function toast(t) {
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
} // 每次換字都重新淡入，倒數才有一拍一拍的感覺
function setProgress() {
  $("progressFill").style.width = (total / TOTAL) * 100 + "%";
  $("progressText").textContent = total + " / " + TOTAL;
}

let ph = 0,
  phT0 = 0,
  phaseBase = [];
function layout() {
  // 把畫板座標換成畫面上的位置：每一幀都算一次，視窗縮放也跟得上
  if (!cs.length || (!cs[0].ax && cs[0].ax !== 0)) return;
  const P = LEVELS[level].phases[ph],
    v = P.view,
    W = stage.W,
    H = stage.H;
  const s = Math.min((v.vs * CANDLE_SCALE * H) / 1080, (W * 0.96) / v.cw);
  const ay0 =
    v.top != null ? v.top : Math.max(...cs.map((k) => k.ay + DES[k.d].bot)); // 對齊的位置：燭台是最上面的火焰；其他是最底下的燭身
  const ox = W / 2 - v.cx * s,
    oy = v.Y0 * H - ay0 * s;
  for (const k of cs) {
    const D = DES[k.d];
    k.x = (ox + k.ax * s) / W;
    k.y = (oy + k.ay * s) / H;
    k.w = (D.bw * s) / H;
  }
  stage.view = { s, ox, oy, stand: P.stand || null, a: 1 };
  // 燭台和上面的蠟燭一起慢慢浮現
}
function startPhase(i, j, now) {
  level = i;
  ph = j;
  const L = LEVELS[i],
    P = L.phases[j];
  let base = 0;
  for (let a = 0; a < i; a++)
    base += LEVELS[a].phases.reduce((t, p) => t + p.c.length, 0);
  for (let b = 0; b < j; b++) base += L.phases[b].c.length; // 全部 15 根蠟燭，一根一根輪流用色票的顏色
  cs = P.c.map((o, n) => mk({ ...o, pal: base + n }, HOLD[i]));
  cs[0].at = 3.6;
  stage.parts.length = 0;
  stage.qp.length = 0;
  t0 = now;
  phT0 = now;
  state = "play";
  cur = null;
  armed = false;
  calmT = 0;
  breathN = 0;
  setHeader(L.name, "");
  toast("");
}
function startLevel(i, now) {
  startPhase(i, 0, now);
}
function startGame() {
  scr = "game";
  $("intro").classList.remove("active");
  $("game").classList.add("active");
  $("pauseBtn").classList.remove("hidden");
  total = 0;
  setProgress();
  gs = 0;
  gHold = 0;
  gt = 0;
  startLevel(0, gt);
}
function backToIntro() {
  scr = "intro";
  state = "idle";
  stopCam();
  kbMode = false;
  $("game").classList.remove("active");
  $("intro").classList.add("active");
  $("pauseBtn").classList.add("hidden");
  $("startBtn").textContent = "開始休行";
  $("startBtn").disabled = false;
  $("status").textContent = "";
  $("kbBtn").classList.add("hidden");
  sys("", 0);
  setHeader("前導", "先看一下怎麼玩");
  toast("");
  intro.reset();
}

function snuff(k, now) {
  k.st = "out";
  k.outT = now;
  total++;
  dexBump(0);
  stage.emit(k, 120, true);
  hiss();
  setProgress();
  const nx = cs.find((c) => c.st === "pending");
  if (nx)
    nx.at = now - t0 + (LEVELS[level].phases[ph].noCount ? NOCOUNT_GAP : GAP); // 一根熄了，下一根才會出來
  armed = false;
  calmT = 0; // 下一根：要先放鬆嘴巴，再吹
}

function update(now, dt) {
  // 吹氣強度：偶爾偵測掉了不會馬上歸零；按住空白鍵 = 在吹氣
  if (micG > 0.3) micHold = now; // 氣聲偶爾掉一下（耳機麥克風常這樣），0.5 秒內仍當成一直有在吹
  const mg = micOn
    ? micG > 0.3 || now - micHold < 0.5
      ? Math.max(micG, 0.8)
      : micG
    : 1;
  let g = kb
    ? 1
    : micOn
      ? Math.max(Math.min(rawG, mg), rawG * MIC_ASSIST)
      : rawG; // 嘴型對 + 聽得到氣聲 = 全速；只有嘴型 = 慢一點
  if (g > 0.3) {
    lastGood = now;
    gHold = g;
  }
  const use = now - lastGood < GRACE ? Math.max(g, gHold * 0.85) : g;
  gs += (use - gs) * Math.min(1, dt * 7);
  const active = gs > 0.3;
  if (active) lastActive = now;
  layout();
  stage.step(dt, cs);
  if (state === "play") {
    const lt = now - t0;
    cs.forEach((k) => {
      if (k.st === "pending" && k.at != null && lt >= k.at) {
        k.st = "lit";
        k.litT = now;
        armed = false;
        calmT = 0;
        if (LEVELS[level].phases[ph].noCount && k !== cs[0]) bell(988, 0.12);
      }
    }); // 第三關：每一組只有第一根有倒數，後面的蠟燭火光出現時「叮」一聲
    cur = cs.find((k) => k.st === "lit") || null;
    for (const k of cs) {
      const mine = k === cur;
      k.wind = mine && armed ? gs : 0;
      k.armed = armed;
      k.qi +=
        ((mine && armed ? clamp(gs * 1.3, 0, 1) : 0) - k.qi) *
        Math.min(1, dt * 6); // 氣流的強度，嘟得越到位越多
    }
    if (cur) {
      if (!armed) {
        // 每根蠟燭：先放鬆嘴巴一下，才算準備好
        if (gs < ARM_LEVEL) {
          calmT += dt;
          if (calmT >= ARM_HOLD) armed = true;
        } else calmT = 0;
      }
      const rate = armed ? clamp((gs - START_LEVEL) / RATE_RANGE, 0, 1) : 0; // 嘟得越到位，進度越快
      if (rate > 0) cur.energy += rate * dt;
      else if (now - lastActive > 0.8)
        cur.energy = Math.max(0, cur.energy - DECAY * dt);
      const p = prog(cur);
      if (p > 0.3) {
        cur.acc += (p - 0.3) * 55 * dt;
        while (cur.acc >= 1) {
          stage.emit(cur, 4);
          cur.acc--;
        }
      } // 快熄滅時火光粒子化
      const noFace =
        lm && !kb && !kbMode && performance.now() / 1000 - faceLast > 1.2;
      if (noFace) toast("把臉放進鏡頭裡");
      else if (!armed)
        toast(gs >= ARM_LEVEL ? "先放鬆一下" : "放鬆了，等一下…");
      else toast(active ? "再堅持一下！" : "對著蠟燭用力吹");
      if (cur.energy >= cur.need) snuff(cur, now);
    } else {
      const nx = cs
          .filter((k) => k.st === "pending" && k.at != null)
          .sort((a, b) => a.at - b.at)[0],
        left = nx ? nx.at - lt : 9;
      if (
        nx &&
        left > 0 &&
        left <= 3.4 &&
        (!LEVELS[level].phases[ph].noCount || nx === cs[0])
      ) {
        // 深呼吸倒數：一秒一拍，3 → 2 → 1；中間同時出現「深吸一口氣」和吸氣的進度條（三秒補滿）
        const n = Math.ceil(left - 0.4);
        toast("");
        if (n >= 1) {
          if (n !== breathN) {
            breathN = n;
            bell(n === 3 ? 440 : n === 2 ? 523 : 659, 0.12);
            showCount(n);
          }
          setBreath(
            true,
            beatFill(3.4 - left),
            PAIRS[(nx.pal | 0) % PAIRS.length][0],
          );
        } else {
          setBreath(false, 1);
          breathN = 0;
        }
      } else {
        breathN = 0;
        hideCount();
      }
      armed = false;
      calmT = 0;
    }
    if (cs.every((k) => k.st === "out")) {
      hideCount();
      if (ph + 1 < LEVELS[level].phases.length) {
        state = "phase";
        until = now + 3.6;
      } // 同一關還有下一組：等煙散掉，換下一組蠟燭
      else if (level + 1 < LEVELS.length) {
        state = "between";
        until = now + 3.2;
        toast(LEVELS[level].name + "完成");
      } else {
        state = "done";
        doneAt = now + 2.4;
        toast(LEVELS[level].name + "完成");
      }
    }
  } else if (state === "phase") {
    if (now > until) startPhase(level, ph + 1, now);
  } else if (state === "between") {
    if (now > until) startLevel(level + 1, now);
  } else if (state === "done") {
    if (now > doneAt) {
      state = "modal";
      showModal();
    }
  }
}

/* ============ 彈窗：暫停、選單、導覽、圖鑑 ============ */
const show = (id) => $(id).classList.remove("hidden"),
  hide = (id) => $(id).classList.add("hidden");
const anyOverlay = () => !!document.querySelector(".overlay:not(.hidden)");
function showModal() {
  $("modalText").textContent =
    `蠟燭都吹熄了，你的心也有靜下來了嗎？\n\n內力 +1`;
  dex.runs = (dex.runs | 0) + 1;
  try {
    localStorage.setItem(DEX_KEY, JSON.stringify(dex));
  } catch (e) {}
  bell(523, 0.12);
  show("modal");
}
/* ============ 圖鑑 ============
   每一個「動作」是一張卡：練的部位、名稱、名號、幾個關鍵字。玩過才會解鎖，沒玩過的是灰色的「未解鎖」。
   現在只有「吹蠟燭」是真的，其他是先放著的位置（名稱可以自己改）。 */
const DEXDEMO = /dexdemo/.test(location.search); // 網址後面加 ?dexdemo，可以看「已經完成」的圖鑑長什麼樣子
const DEX_ITEMS = [
  {
    part: "嘴巴・呼吸",
    name: "不費吹燭之力",
    color: "#C6D8EA",
    pal: 3,
    keys: ["O 型嘴", "慢慢吐氣", "內力 +1"],
  },
  { part: "手掌・手臂", name: "氣功", color: "#CFC6E6", pal: 0 },
  { part: "手指・節奏", name: "敲打", color: "#F0CDBF", pal: 2 },
  { part: "頸部・肩膀", name: "轉頭", color: "#C5DEC9", pal: 1 },
  { part: "眼睛", name: "凝視", color: "#EDE0B4", pal: 4 },
  { part: "雙腳", name: "踏步", color: "#ECC8D6", pal: 5 },
];
const DEX_TITLES = [
  [1, "火光初見"],
  [4, "輕輕一口氣"],
  [10, "氣定神閒"],
  [20, "無風自滅"],
  [40, "吹燈宗師"],
]; // [吹熄幾根以上, 名號]
let dexSel = 0,
  dexAnimOn = false;
const dexStage = new Stage($("dexCanvas")),
  dexCandle = mk({ x: 0.5, y: 0.3, w: 0.13, pal: 3 }, 1); // 卡牌上那根蠟燭：一直亮著，火光輕輕晃動
dexCandle.st = "lit";
dexCandle.litT = -99;
dexCandle.noRing = true;
dexCandle.wind = 0.1;
function dexStats() {
  if (DEXDEMO) return { total: 12, runs: 1 };
  return { total: dex.counts.reduce((a, b) => a + b, 0), runs: dex.runs | 0 };
}
function dexUnlocked(i) {
  return i === 0 && dexStats().total >= 1;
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
  if (on) dexCandle.pal = it.pal;
  const st = dexStats(),
    tag = $("dexPart"),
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
    $("dexStat").textContent = i === 0 ? "吹熄第一根蠟燭就會解鎖" : "";
    return;
  }
  let cur = null;
  for (const t of DEX_TITLES) {
    if (st.total >= t[0]) cur = t;
  }
  $("dexName").textContent = it.name;
  title.textContent = "名號　" + (cur ? cur[1] : "—");
  title.style.color = it.color;
  keys.innerHTML = it.keys.map((s) => "<span>" + s + "</span>").join("");
  $("dexStat").textContent = "吹熄 " + st.total + " 根　・　內力 +" + st.runs;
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
  selectDex(0);
  fxResize();
}
function openDex() {
  buildDex();
  show("dex");
  fxResize();
}

/* ---- 圖鑑的背景：滑鼠滑過會飄出細沙和一團柔光，點一下會散開一圈漣漪和細沙（顏色都是色票） ---- */
const FX = { cv: $("dexFx"), parts: [], mx: -1, my: -1, lx: -1, ly: -1 };
const palRand = () => PAIRS[(Math.random() * PAIRS.length) | 0][0];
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
  // 點一下：像在枯山水的沙面上落下一滴水。三圈很細的沙紋，非常慢、很安靜地一圈圈往外盪開，慢慢淡去
  const [x, y] = fxPos(e),
    col = palRand();
  for (let w = 0; w < 3; w++) {
    for (let k = 0; k < 3; k++) {
      // 每一圈是三道靠得很近的沙紋（像耙過的沙），沙粒一顆一顆，不是一條線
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
    g = c.getContext("2d");
  g.clearRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = "lighter";
  if (FX.mx >= 0) {
    // 跟著滑鼠的柔光，顏色慢慢在色票之間換
    const col = hex(PAIRS[((now * 0.5) | 0) % PAIRS.length][0]),
      R = 130,
      gr = g.createRadialGradient(FX.mx, FX.my, 0, FX.mx, FX.my, R);
    gr.addColorStop(0, rgba(col, 0.2));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr;
    g.fillRect(FX.mx - R, FX.my - R, R * 2, R * 2);
  }
  for (let i = FX.parts.length - 1; i >= 0; i--) {
    // 細沙：滑鼠經過的軌跡、還有點一下的漣漪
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
      p.y = p.cy + Math.sin(p.a) * r; // 越盪越慢，像水紋停下來
      g.fillStyle = rgba(
        hex(p.c),
        0.7 * Math.pow(1 - u, 1.5) * Math.min(1, u * 12),
      );
      g.fillRect(p.x, p.y, p.s, p.s);
      continue;
    } else {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.vy -= 6 * dt;
    }
    g.fillStyle = rgba(hex(p.c), (1 - p.life / p.max) * 0.95);
    g.fillRect(p.x, p.y, p.s, p.s);
  }
  g.globalCompositeOperation = "source-over";
  if (FX.parts.length > 2200) FX.parts.splice(0, FX.parts.length - 2200);
}
function dexFrame(now, dt) {
  if (dexAnimOn) dexStage.draw(now, [dexCandle]);
  fxFrame(now, dt);
}
function openGuide() {
  guide.reset();
  show("guide");
}

$("menuBtn").onclick = () => show("menu");
$("menuClose").onclick = () => hide("menu");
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
  stopCam();
  try {
    window.close();
  } catch (e) {} // 瀏覽器只允許「程式自己開的視窗」被程式關掉；一般自己開的分頁會被擋住
  setTimeout(() => showEnd(), 250); // 如果分頁沒有被關掉，就換成一個安靜的結束畫面
};
function showEnd() {
  if ($("endScreen")) return;
  const d = document.createElement("div");
  d.id = "endScreen";
  d.style.cssText =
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
  } else if (act === "dex") {
    hide("menu");
    openDex();
  } else if (e.target.id === "menu") hide("menu");
});
$("pausebox").addEventListener("click", (e) => {
  if (e.target.id === "pausebox") hide("pausebox");
});
const volEl = $("vol");
volEl.value = Math.round(vol * 100);
volEl.oninput = () => {
  ensureAudio();
  setVol(volEl.value / 100);
  knock(0.25, 560);
}; // 拉的時候，會咚一聲讓你聽大小
addEventListener("keydown", (e) => {
  if (e.code === "Space" && scr === "game" && !anyOverlay()) {
    kb = true;
    e.preventDefault();
  }
  if (e.code === "KeyF" && !e.metaKey && !e.ctrlKey) {
    if (document.fullscreenElement) document.exitFullscreen();
    else goFullscreen();
  } // 按 F 也可以進出全螢幕
  if (e.code === "Escape") {
    hide("menu");
    hide("guide");
    hide("dex");
    hide("pausebox");
  }
});
addEventListener("keyup", (e) => {
  if (e.code === "Space") kb = false;
});

function showStartError(msg) {
  $("status").textContent = msg;
  sys(msg, 0);
  $("startBtn").textContent = "再試一次";
  $("startBtn").disabled = false;
  $("kbBtn").classList.remove("hidden");
}
async function needPerm() {
  // 鏡頭、麥克風是不是都已經允許過了？（已經允許過就不用再叫使用者允許）
  try {
    for (const n of ["camera", "microphone"]) {
      const r = await navigator.permissions.query({ name: n });
      if (r.state !== "granted") return true;
    }
    return false;
  } catch (e) {
    return true;
  } // 瀏覽器查不到權限狀態（例如 Safari）：當作還沒允許
}
function goFullscreen() {
  // 全螢幕：瀏覽器規定一定要在「按下按鈕」的那一下才能開，所以放在按鈕的處理裡。按 Esc 可以離開
  try {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen)
      el.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
  } catch (e) {}
}
$("startBtn").onclick = async () => {
  goFullscreen();
  const btn = $("startBtn");
  btn.disabled = true;
  if (await needPerm()) {
    $("status").textContent = "請按「允許」開啟鏡頭和麥克風";
    sys("請按「允許」開啟鏡頭和麥克風", 0);
  }
  let micOk = false;
  try {
    ensureAudio();
    if (!camOn) await openCamera();
    micOk = await openMic(); // 鏡頭開了之後，接著要麥克風；兩個權限一起問完才開始遊戲
  } catch (e) {
    console.error(e);
    showStartError(
      e && e.name === "NoMediaDevices" ? e.message : camErrorText(e),
    );
    return;
  }
  sys("", 0);
  $("status").textContent = "";
  $("kbBtn").classList.add("hidden");
  btn.disabled = false;
  startGame();
  if (!micOk)
    sys(
      "沒有開麥克風，這樣只能靠嘴型判斷（要 O 形嘴＋鼓起臉頰）。想用麥克風的話，點網址列左邊的圖示，把麥克風改成允許。",
      6000,
    );
  if (!lm) {
    // 鏡頭先開，臉部偵測在背景載入，這段時間也可以按空白鍵
    sys(
      "鏡頭開好了，正在載入臉部偵測，第一次會等幾秒。這段時間可以先按住空白鍵玩（等於在吹氣）。",
      0,
    );
    loadFaceModel().then((ok) => {
      if (!camOn) return;
      sys(
        ok
          ? "臉部偵測準備好了，嘴巴呈現 O 型，對著鏡頭吹氣試試。"
          : "臉部偵測載入失敗：" +
              modelErr +
              "　先按住空白鍵玩，就等於在吹氣。（F12 的 Console 有每一條路的原因）",
        ok ? 3500 : 0,
      );
    });
  }
};
$("kbBtn").onclick = () => {
  goFullscreen();
  ensureAudio();
  kbMode = true;
  $("kbBtn").classList.add("hidden");
  $("status").textContent = "";
  sys("", 0);
  startGame();
  sys("沒有開鏡頭：按住空白鍵，就等於在吹氣。", 5000);
};

/* ============ 主迴圈 ============ */
let last = performance.now() / 1000,
  errShown = false;
function loop() {
  const now = performance.now() / 1000,
    dt = Math.min(0.05, now - last);
  last = now;
  try {
    const open = anyOverlay();
    const dexOpen = !$("dex").classList.contains("hidden");
    if (scr === "intro") {
      if (!$("guide").classList.contains("hidden")) guide.frame(now, dt);
      else if (dexOpen) dexFrame(now, dt);
      else intro.frame(now, dt);
    } else if (!open) {
      // 有任何彈窗（暫停、選單、導覽、圖鑑）的時候，遊戲會停住
      gt += dt;
      micTick(dt);
      sense();
      update(gt, dt);
      stage.draw(gt, cs);
    } else if (!$("guide").classList.contains("hidden")) guide.frame(now, dt);
    else if (dexOpen) dexFrame(now, dt);
    if (DEBUG)
      $("dbgbox").textContent =
        `鏡頭：${camOn ? "已開" : "未開"} ${cam.videoWidth}x${cam.videoHeight}  臉部模型：${lm ? "已載入" : "未載入"}\n` +
        dbgText +
        `\n進度 ${total}/${TOTAL}  吹氣強度 ${gs.toFixed(2)}  準備好了：${armed ? "是" : "否（要先放鬆嘴巴）"}` +
        (cur ? `  蠟燭進度 ${(prog(cur) * 100) | 0}%` : "");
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
/* ===== 蠟燭大小：數字越大，蠟燭越大（1 = 你畫板上的比例；三個關卡一起放大縮小） ===== */
const CANDLE_SCALE = 1;

setProgress();
loadArt();
loop();
