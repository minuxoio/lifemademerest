(() => {
  /* =====================================================================
   休行觀星｜眼球運動
   1 開場：雙手拿著望遠鏡，上方淡入「用望遠鏡找找看有什麼星座吧」
   2 對焦：頭不動，依序看亮起來的光點（校正視線，讓望遠鏡跟得準）
   3 拉近：畫面推進到望遠鏡的兩個鏡筒
   4 找星：兩個鏡筒跟著眼睛移動，鏡筒裡看得到夜空，掃到每一顆閃爍的星星
   5 星座：找齊之後鏡筒放大到全螢幕，星星一顆一顆往外連線，
          連成猴子的臉（白線），最後猴子圖淡淡浮現在線的位置 → 休行成功
   圖片在 img/eyeExercise/：binoculars.webp（望遠鏡）、monkeyFace.webp（猴子）
   視線追蹤在 js/engine/gazeTracker.js
   ===================================================================== */
  const TAU = Math.PI * 2;

  /* ---------------- 可調參數 ---------------- */
  const CFG = {
    introTime: 3.8, // 開場（望遠鏡＋提示字）停留秒數
    zoomTime: 2.8, // 推進到鏡筒的秒數
    holeSize: 0.2, // 鏡筒半徑（畫面高度的幾分之幾）
    holeGap: 2.38, // 兩個鏡筒中心距離（鏡筒半徑的幾倍）
    follow: 7, // 鏡筒跟眼睛的速度（越大越緊，越小越柔）
    dwell: 0, // 星星要在鏡筒裡停留幾秒才算找到（0 = 掃到就算）
    findZone: 0.85, // 星星在鏡筒半徑幾成以內才算看到
    meteorEvery: [2.2, 5], // 流星每隔幾秒出現一次（最短, 最長）
    starCount: 19, // 一共要找幾顆星星（位置隨機）
    nextDelay: 0.25, // 找到一顆後，下一顆隔幾秒出現
    faceWidth: 0.84, // 星座寬度（畫面寬度的幾分之幾）
    faceHeight: 0.76, // 猴子（含頭上的蓮花）高度上限（畫面高度的幾分之幾）
    calibSettle: 650, // 對焦：每個點先讓眼睛移過去的毫秒數
    calibCollect: 750, // 對焦：每個點記錄的毫秒數
    monkeyAlpha: 0.62, // 最後浮現的猴子圖濃度（淡淡的）
  };
  const MAC = [
    "#C9B8F0",
    "#BDE3B4",
    "#F7C4AE",
    "#B6D4F2",
    "#F2E2A0",
    "#F2BCD2",
  ];

  /* 猴子臉外框：在 monkeyFace.webp 裡的座標（圖寬 1726、高 1260），順時針，從頭頂中間開始 */
  const FACE_W = 1726,
    FACE_H = 1260;
  const OUTLINE = [
    [857, 325],
    [887, 325],
    [917, 325],
    [946, 325],
    [976, 325],
    [1006, 325],
    [1036, 325],
    [1065, 325],
    [1095, 325],
    [1125, 325],
    [1155, 325],
    [1185, 325],
    [1214, 325],
    [1244, 325],
    [1274, 325],
    [1304, 325],
    [1332, 328],
    [1358, 337],
    [1381, 353],
    [1400, 376],
    [1415, 399],
    [1428, 423],
    [1441, 448],
    [1452, 473],
    [1462, 499],
    [1471, 525],
    [1484, 550],
    [1503, 571],
    [1527, 583],
    [1554, 590],
    [1581, 598],
    [1607, 608],
    [1631, 622],
    [1653, 639],
    [1673, 661],
    [1690, 684],
    [1707, 706],
    [1725, 724],
    [1725, 754],
    [1725, 784],
    [1725, 813],
    [1705, 830],
    [1688, 853],
    [1671, 876],
    [1652, 898],
    [1635, 920],
    [1621, 945],
    [1614, 971],
    [1609, 999],
    [1602, 1026],
    [1591, 1051],
    [1572, 1073],
    [1548, 1087],
    [1521, 1093],
    [1492, 1091],
    [1462, 1090],
    [1436, 1099],
    [1415, 1118],
    [1397, 1140],
    [1379, 1162],
    [1358, 1183],
    [1334, 1197],
    [1307, 1204],
    [1278, 1207],
    [1249, 1207],
    [1219, 1207],
    [1189, 1207],
    [1159, 1207],
    [1129, 1207],
    [1100, 1207],
    [1070, 1207],
    [1040, 1207],
    [1010, 1207],
    [980, 1207],
    [951, 1207],
    [921, 1207],
    [891, 1207],
    [861, 1207],
    [831, 1207],
    [802, 1207],
    [772, 1207],
    [742, 1207],
    [712, 1207],
    [682, 1207],
    [653, 1207],
    [623, 1207],
    [593, 1207],
    [564, 1206],
    [536, 1202],
    [510, 1192],
    [487, 1174],
    [468, 1152],
    [452, 1129],
    [433, 1107],
    [410, 1092],
    [381, 1089],
    [353, 1092],
    [324, 1091],
    [297, 1082],
    [275, 1064],
    [260, 1041],
    [250, 1015],
    [245, 987],
    [240, 960],
    [230, 934],
    [214, 911],
    [195, 888],
    [179, 866],
    [165, 842],
    [155, 816],
    [149, 789],
    [148, 759],
    [151, 731],
    [159, 704],
    [171, 679],
    [187, 656],
    [207, 635],
    [230, 619],
    [255, 605],
    [281, 596],
    [307, 589],
    [335, 582],
    [360, 571],
    [380, 551],
    [393, 527],
    [403, 501],
    [413, 475],
    [423, 450],
    [436, 425],
    [449, 401],
    [464, 377],
    [482, 355],
    [505, 338],
    [531, 329],
    [559, 325],
    [589, 325],
    [619, 325],
    [648, 325],
    [678, 325],
    [708, 325],
    [738, 325],
    [768, 325],
    [797, 325],
    [827, 325],
  ];

  /* 望遠鏡圖（設計稿 1920×1080，圖片是兩倍解析度）裡兩個鏡筒的位置 */
  const LENS = { cx: 869.555, cy: 568.97, half: 232.185, r: 119.45 };

  /* ---------------- 畫布 ---------------- */
  const cv = document.getElementById("cv"),
    g = cv.getContext("2d");
  let W = 0,
    H = 0,
    DPR = 1;
  const IMG = {};
  let loaded = 0;
  const ASSET_NAMES = ["binoculars", "monkeyFace"];
  for (const k of ASSET_NAMES) {
    const im = new Image();
    im.onload = () => {
      if (++loaded === ASSET_NAMES.length) onAssets();
    };
    im.src = "img/eyeExercise/" + k + ".webp";
    IMG[k] = im;
  }

  /* 底片顆粒 */
  const grains = [0, 1, 2].map(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 200;
    const x = c.getContext("2d"),
      d = x.createImageData(200, 200);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = Math.random() * 255;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
      d.data[i + 3] = 255;
    }
    x.putImageData(d, 0, 0);
    return c;
  });
  let grainPats = [];

  /* ---------------- 工具 ---------------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (k) => {
    k = clamp(k, 0, 1);
    return k * k * (3 - 2 * k);
  };
  const easeInOut = (k) => {
    k = clamp(k, 0, 1);
    return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  };
  const rgba = (h, a) => {
    const n = parseInt(h.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  };
  const $ = (id) => document.getElementById(id);
  function show(id, on) {
    const el = $(id);
    if (el) el.classList.toggle("on", !!on);
  }
  function say(id, text) {
    const el = $(id);
    if (el && el.textContent !== text) el.textContent = text;
  }

  /* ---------------- 星星位置 ----------------
     星星一次只亮一顆，位置隨機，不給文字提示，眼睛自由地到處找就好。
     座標是畫面比例（0 = 最左／最上，1 = 最右／最下）。
     最後所有星星會從四面八方飛回去，組成猴子臉星座。                        */
  const STAR_TOTAL = CFG.starCount;
  function randomStarPts() {
    // 避開頁首（上）、進度列（下）和左右最邊邊
    const rand = () => [0.06 + Math.random() * 0.88, 0.1 + Math.random() * 0.78];
    // 和上一顆夠遠：上下差很多，或左右差很多。
    // 這樣新星星不會剛好落在另一個鏡筒裡（一出現就被找到），眼睛也一定要移動
    const farFromLast = ([x, y], [lx, ly]) => Math.abs(y - ly) > 0.32 || Math.abs(x - lx) > 0.62;
    // 和其他星星不要擠在一起，最後才會散佈整個畫面
    const minGap = (p, pts) => Math.min(...pts.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])));
    const pts = [];
    let last = [0.5, 0.5]; // 鏡筒一開始在畫面中間
    while (pts.length < STAR_TOTAL) {
      let best = null,
        bestGap = -1;
      for (let tries = 0; tries < 60; tries++) {
        const p = rand();
        if (!farFromLast(p, last)) continue;
        const gap = pts.length ? minGap(p, pts) : 1;
        if (gap > bestGap) (best = p), (bestGap = gap);
        if (gap > 0.16) break;
      }
      // 萬一一直抽不到（機率很低），就放到上一顆的上下對面
      if (!best) best = [last[0], last[1] < 0.5 ? 0.84 : 0.14];
      pts.push(best);
      last = best;
    }
    return pts;
  }
  let starPts = randomStarPts();

  /* ---------------- 版面 ---------------- */
  let holeR = 200,
    holeHalf = 240; // 找星時鏡筒半徑、兩鏡筒中心距離的一半
  let face = { s: 1, x: 0, y: 0 }; // 猴子圖 → 畫面的換算
  let stars = [],
    dust = [],
    bySeat = [];
  function layout() {
    DPR = Math.min(2, devicePixelRatio || 1);
    W = innerWidth;
    H = innerHeight;
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    holeR = Math.min(H * CFG.holeSize, W * 0.17);
    holeHalf = (holeR * CFG.holeGap) / 2;
    // 星座（猴子臉外框）放在畫面中間，盡量撐開，讓眼睛要掃遍整個畫面
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1e9,
      y1 = -1e9;
    for (const [x, y] of OUTLINE) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    // 高度用「圖片最上面（含頭上的蓮花）到下巴」來算，最後浮現的猴子圖才不會超出畫面
    const s = Math.min(
      (W * CFG.faceWidth) / (x1 - x0),
      (H * CFG.faceHeight) / y1,
    );
    face = { s, x: W / 2 - ((x0 + x1) / 2) * s, y: H * 0.47 - (y1 / 2) * s }; // 稍微偏上，下巴才不會碰到底部進度列
    // 每顆星星：pos = 找星時的位置（隨機）、seat = 最後在猴子臉外框上的位置
    const old = stars;
    const list = [];
    starPts.forEach(([nx, ny]) => list.push({ nx, ny }));
    // 外框上平均取座位；依「繞中心的角度」配對，飛回去時路線比較不會交叉
    const seats = Array.from({ length: list.length }, (_, k) =>
      toScreen(
        OUTLINE[
          Math.round((k * OUTLINE.length) / list.length) % OUTLINE.length
        ],
      ),
    );
    const fc = [W / 2, H / 2];
    const ang = ([x, y]) => Math.atan2(y - fc[1], x - fc[0]);
    const seatOrder = seats
      .map((p, k) => k)
      .sort((a, b) => ang(seats[a]) - ang(seats[b]));
    const starOrder = list
      .map((p, k) => k)
      .sort(
        (a, b) =>
          ang([list[a].nx * W, list[a].ny * H]) -
          ang([list[b].nx * W, list[b].ny * H]),
      );
    const seatOf = [];
    starOrder.forEach((si, k) => (seatOf[si] = seatOrder[k]));
    stars = list.map((p, i) => {
      const prev = old[i] || {};
      const px = p.nx * W,
        py = p.ny * H;
      return {
        i,
        px,
        py,
        seat: seatOf[i],
        sx: seats[seatOf[i]][0],
        sy: seats[seatOf[i]][1],
        x: px,
        y: py,
        found: prev.found || false,
        foundT: prev.foundT || 0,
        appearT: prev.appearT ?? null,
        dwell: 0,
        col: MAC[i % MAC.length],
        ph: prev.ph ?? Math.random() * TAU,
        rate: prev.rate ?? 0.18 + Math.random() * 0.14, // 每秒閃爍幾次（慢慢閃）
      };
    });
    bySeat = stars.slice().sort((a, b) => a.seat - b.seat);
    if (!dust.length)
      dust = Array.from({ length: 160 }, () => ({
        x: Math.random(),
        y: Math.random(),
        a: 0.08 + Math.random() * 0.25,
        s: Math.random() < 0.15 ? 1.4 : 0.8,
      }));
  }
  const toScreen = ([x, y]) => [face.x + x * face.s, face.y + y * face.s];

  /* 望遠鏡圖：以兩鏡筒中點為準，縮放 s、放在 (cx, cy) */
  function drawBinoculars(s, cx, cy, alpha) {
    if (alpha <= 0) return;
    const im = IMG.binoculars;
    g.save();
    g.globalAlpha = alpha;
    g.drawImage(im, cx - LENS.cx * s, cy - LENS.cy * s, 1920 * s, 1080 * s);
    g.restore();
  }
  function binocStart() {
    // 開場：兩個鏡筒的中間對齊畫面正中間，手的下緣貼齊畫面底部
    // （圖裡望遠鏡＋手實際佔的範圍：x 186～1559、y 272～1080）
    const s = Math.min((W * 0.74) / 1373, (H * 0.8) / 808);
    return { s, cx: W / 2, cy: H - (1080 - LENS.cy) * s };
  }

  /* ---------------- 夜空 ---------------- */
  function skyFill() {
    const base = g.globalAlpha;
    const gr = g.createRadialGradient(
      W / 2,
      H * 0.45,
      0,
      W / 2,
      H * 0.45,
      Math.hypot(W, H) * 0.6,
    );
    gr.addColorStop(0, "#0d0f17");
    gr.addColorStop(1, "#050609");
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    for (const d of dust) {
      g.globalAlpha = base * d.a * (0.75 + 0.25 * Math.sin(T * 0.7 + d.x * 40));
      g.fillStyle = "#e9ecf5";
      g.fillRect(d.x * W, d.y * H, d.s, d.s);
    }
    g.globalAlpha = base;
    drawMeteors();
  }
  /* 流星：每隔幾秒劃過一次，大多從鏡筒附近經過，比較容易看到 */
  let meteors = [],
    nextMeteor = 3;
  function updateMeteors() {
    if (
      (mode === "seek" ||
        mode === "reveal" ||
        mode === "end" ||
        mode === "merge") &&
      T > nextMeteor
    ) {
      const [a, b] = CFG.meteorEvery;
      nextMeteor = T + a + Math.random() * (b - a);
      const dir = Math.random() < 0.5 ? -1 : 1;
      const ang =
        dir > 0
          ? 0.35 + Math.random() * 0.35
          : Math.PI - 0.35 - Math.random() * 0.35;
      const sp = Math.min(W, H) * (0.9 + Math.random() * 0.5);
      // 讓流星的路線經過鏡筒附近
      const near = mode === "seek" && Math.random() < 0.75;
      const cx = near
        ? hole.x + (Math.random() * 2 - 1) * (holeHalf + holeR * 0.6)
        : Math.random() * W;
      const cy = near
        ? hole.y + (Math.random() * 2 - 1) * holeR * 0.7
        : Math.random() * H * 0.7;
      const life = 0.9 + Math.random() * 0.4;
      meteors.push({
        x: cx - Math.cos(ang) * sp * life * 0.5,
        y: cy - Math.sin(ang) * sp * life * 0.5,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        age: 0,
        life,
        len: (90 + Math.random() * 110) * sizeK(),
      });
    }
    for (const m of meteors) {
      m.age += DT;
      m.x += m.vx * DT;
      m.y += m.vy * DT;
    }
    meteors = meteors.filter((m) => m.age < m.life);
  }
  function drawMeteors() {
    for (const m of meteors) {
      const k = m.age / m.life,
        a = Math.sin(Math.PI * k);
      const sp = Math.hypot(m.vx, m.vy),
        tx = m.x - (m.vx / sp) * m.len,
        ty = m.y - (m.vy / sp) * m.len;
      const gr = g.createLinearGradient(tx, ty, m.x, m.y);
      gr.addColorStop(0, "rgba(255,255,255,0)");
      gr.addColorStop(0.7, `rgba(214,226,255,${0.35 * a})`);
      gr.addColorStop(1, `rgba(255,255,255,${0.95 * a})`);
      g.strokeStyle = gr;
      g.lineWidth = 1.6;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(tx, ty);
      g.lineTo(m.x, m.y);
      g.stroke();
      const hg = g.createRadialGradient(m.x, m.y, 0, m.x, m.y, 7);
      hg.addColorStop(0, `rgba(255,255,255,${0.8 * a})`);
      hg.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = hg;
      g.fillRect(m.x - 7, m.y - 7, 14, 14);
    }
  }

  // 一顆會慢慢閃的光暈點
  // 這顆星星現在看不看得到（還沒輪到的回合看不到，輪到時慢慢亮起來）
  function starVis(st) {
    if (mode === "reveal" || mode === "end") return 1;
    if (st.appearT === null) return 0;
    return smooth((T - st.appearT) / 0.8);
  }
  function drawStar(st, k = 1) {
    k *= starVis(st);
    if (k <= 0.001) return;
    const tw = 0.62 + 0.38 * Math.sin(T * st.rate * TAU + st.ph);
    const since = st.found ? T - st.foundT : 99;
    const flash = st.found ? Math.exp(-since * 2.2) : 0;
    const col = st.found ? st.col : "#EEF1FA";
    const glowR =
      (st.found ? 26 : 18) * (1 + flash * 0.8) * (0.9 + 0.1 * tw) * sizeK();
    const a = k * (st.found ? 0.8 + 0.2 * tw : 0.5 + 0.5 * tw);
    const gr = g.createRadialGradient(st.x, st.y, 0, st.x, st.y, glowR);
    gr.addColorStop(0, rgba("#FFFFFF", a));
    gr.addColorStop(0.16, rgba(col, a * 0.85));
    gr.addColorStop(0.45, rgba(col, a * 0.22));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr;
    g.beginPath();
    g.arc(st.x, st.y, glowR, 0, TAU);
    g.fill();
    // 正在對準：外圈慢慢收攏
    if (!st.found && CFG.dwell > 0 && st.dwell > 0.02) {
      const p = clamp(st.dwell / CFG.dwell, 0, 1);
      g.strokeStyle = rgba("#FFFFFF", 0.5 * p);
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(st.x, st.y, lerp(34, 14, p) * sizeK(), 0, TAU);
      g.stroke();
    }
    // 剛找到：一圈光往外散
    if (st.found && since < 1.4) {
      g.strokeStyle = rgba(st.col, 0.7 * (1 - since / 1.4));
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(st.x, st.y, (14 + since * 60) * sizeK(), 0, TAU);
      g.stroke();
    }
  }
  const sizeK = () => clamp(Math.min(W, H) / 900, 0.7, 1.4);

  /* ---------------- 鏡筒 ---------------- */
  // 在兩個圓（鏡筒）裡畫夜空；圓外是望遠鏡內側的深灰
  function drawHoles(
    cx,
    cy,
    half,
    r,
    skyAlpha,
    surroundAlpha,
    withStars = true,
  ) {
    const L = [cx - half, cy],
      R = [cx + half, cy];
    if (surroundAlpha > 0) {
      g.globalAlpha = surroundAlpha;
      drawSurround(cx, cy, L, R, r);
      g.globalAlpha = 1;
    }
    g.save();
    g.beginPath();
    g.arc(L[0], L[1], r, 0, TAU);
    g.moveTo(R[0] + r, R[1]);
    g.arc(R[0], R[1], r, 0, TAU);
    g.clip();
    g.globalAlpha = skyAlpha;
    g.fillStyle = "#000";
    g.fillRect(0, 0, W, H);
    skyFill();
    if (withStars) for (const st of stars) drawStar(st, 1);
    // 鏡筒內緣的陰影，看起來像真的從筒子裡往外看
    for (const [x, y] of [L, R]) {
      const gr = g.createRadialGradient(x, y, r * 0.72, x, y, r);
      gr.addColorStop(0, "rgba(0,0,0,0)");
      gr.addColorStop(1, "rgba(0,0,0,.78)");
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.restore();
    g.globalAlpha = 1;
    return [L, R];
  }

  /* 鏡筒外面：望遠鏡內側的深灰，加上眼罩的立體圈、跟著視線微微反方向漂的柔光點（有景深感） */
  const bokeh = Array.from({ length: 16 }, (_, i) => ({
    x: Math.random(),
    y: Math.random(),
    r: 0.04 + Math.random() * 0.09,
    col: MAC[i % MAC.length],
    a: 0.035 + Math.random() * 0.05,
    ph: Math.random() * TAU,
    depth: 0.03 + Math.random() * 0.06,
  }));
  function drawSurround(cx, cy, L, R, r) {
    const base = g.globalAlpha;
    const bg = g.createRadialGradient(
      cx,
      cy,
      r,
      cx,
      cy,
      Math.hypot(W, H) * 0.7,
    );
    bg.addColorStop(0, "#34343b");
    bg.addColorStop(0.55, "#232328");
    bg.addColorStop(1, "#141417");
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    // 柔光點（視差：眼睛往右看，它們往左漂一點點）
    const m = Math.min(W, H);
    for (const b of bokeh) {
      const x =
        b.x * W - (cx - W / 2) * b.depth + Math.sin(T * 0.12 + b.ph) * m * 0.02;
      const y =
        b.y * H - (cy - H / 2) * b.depth + Math.cos(T * 0.1 + b.ph) * m * 0.02;
      const rr = b.r * m;
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(
        0,
        rgba(b.col, b.a * (0.8 + 0.2 * Math.sin(T * 0.5 + b.ph))),
      );
      gr.addColorStop(1, rgba(b.col, 0));
      g.fillStyle = gr;
      g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
    // 眼罩：鏡筒外圍一圈有厚度的橡膠圈
    for (const [x, y] of [L, R]) {
      const ring = g.createRadialGradient(x, y, r, x, y, r * 1.26);
      ring.addColorStop(0, "#0d0d10");
      ring.addColorStop(0.18, "#2a2a30");
      ring.addColorStop(0.55, "#3b3b42");
      ring.addColorStop(1, "rgba(59,59,66,0)");
      g.fillStyle = ring;
      g.beginPath();
      g.arc(x, y, r * 1.26, 0, TAU);
      g.fill();
      g.strokeStyle = "rgba(255,255,255,.08)";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, r * 1.12, -2.7, -1.1);
      g.stroke();
      g.strokeStyle = "rgba(0,0,0,.35)";
      g.beginPath();
      g.arc(x, y, r * 1.12, 0.45, 2.0);
      g.stroke();
    }
    g.globalAlpha = base;
  }

  /* ---------------- 狀態 ---------------- */
  // wait 等開始 → intro 開場 → calib 對焦 → zoom 推進 → merge 鏡筒靠攏 → seek 找星 → reveal 星座 → end
  let mode = "wait",
    modeT = 0,
    T = 0;
  let gazeMode = "eye"; // eye：眼睛；mouse：鏡頭不能用時改用滑鼠
  let camReady = null; // Promise
  let calib = null; // { i, phase, k, points }
  let hole = { x: 0, y: 0, vx: 0, vy: 0 };
  let lastFoundT = 0;
  let reveal = null;
  let target = 0, // 現在要找第幾顆
    nextAt = 0; // 下一顆預定出現的時間
  // 讓第 k 顆星星出現
  function showStar(k) {
    const st = stars[k];
    if (!st) return;
    st.appearT = T;
    lastFoundT = T;
  }
  const mouse = { x: innerWidth / 2, y: innerHeight / 2 };
  addEventListener("pointermove", (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });
  let binocA = 1,
    zoomFromA = 1;
  function setMode(m) {
    if (m === "zoom") zoomFromA = mode === "calib" ? binocA : 1;
    mode = m;
    modeT = 0;
  }

  /* 開鏡頭、載入臉部偵測（開場時就在背景開始載入） */
  function startCamera() {
    if (camReady) return camReady;
    const video = $("gazeVideo");
    camReady = (
      window.GazeTracker
        ? GazeTracker.start(video)
        : Promise.reject(new Error("沒有載入 gazeTracker.js"))
    )
      .then(() => {
        camReadyDone = true;
        return "eye";
      })
      .catch((e) => {
        console.warn("視線追蹤無法使用，改用滑鼠：", e);
        const why =
          e && e.name === "NotAllowedError"
            ? "鏡頭權限被拒絕，先用滑鼠代替眼睛"
            : e && (e.name === "NotFoundError" || e.name === "NoMediaDevices")
              ? "找不到鏡頭，先用滑鼠代替眼睛"
              : "臉部偵測載入失敗，先用滑鼠代替眼睛";
        camReadyDone = true;
        statusMsg = why;
        statusUntil = T + 5;
        return "mouse";
      });
    return camReady;
  }
  let camReadyDone = false;
  let hintUntil = 0;
  /* 重新對焦：fix = null（沒在對焦）｜{ type:'full' }（按「重新對焦」按鈕，完整重新對焦） */
  let fix = null;
  async function fullRecalibrate() {
    if (fix || mode !== "seek" || reveal || gazeMode !== "eye") return;
    fix = {
      type: "full",
      calib: { i: 0, phase: "settle", k: 0, points: calibPoints() },
    };
    say("sub", "重新對焦：頭不動，看著亮起來的光點");
    await GazeTracker.calibrate(
      fix.calib.points,
      (i, phase, k) => Object.assign(fix.calib, { i, phase, k }),
      { settle: CFG.calibSettle, collect: CFG.calibCollect },
    );
    fix = null;
    hole.vx = hole.vy = 0;
    say("hint", "對焦好了");
    hintUntil = T + 2;
  }
  let statusMsg = "",
    statusUntil = 0;

  /* 對焦：九個點，蛇行順序，從中間開始 */
  function calibPoints() {
    const xs = [0.1, 0.5, 0.9],
      ys = [0.17, 0.5, 0.83];
    const order = [
      [1, 1],
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 1],
      [2, 2],
      [1, 2],
      [0, 2],
      [0, 1],
    ];
    return order.map(([i, j]) => [xs[i] * W, ys[j] * H]);
  }
  async function runCalibration() {
    setMode("calib");
    gazeMode = await startCamera();
    if (gazeMode !== "eye") {
      setMode("zoom");
      return;
    }
    // 等鏡頭看到臉再開始對焦（最多等 10 秒）
    const t0 = performance.now();
    while (!GazeTracker.faceVisible && performance.now() - t0 < 10000)
      await new Promise((r) => setTimeout(r, 100));
    const pts = calibPoints();
    for (let attempt = 0; attempt < 2; attempt++) {
      calib = { i: 0, phase: "settle", k: 0, points: pts };
      const res = await GazeTracker.calibrate(
        pts,
        (i, phase, k) => {
          calib.i = i;
          calib.phase = phase;
          calib.k = k;
        },
        { settle: CFG.calibSettle, collect: CFG.calibCollect },
      );
      calib = null;
      // 誤差太大（例如中途低頭、眨眼太多）就再對焦一次
      if (res.error < Math.min(W, H) * 0.16 || attempt === 1) break;
      statusMsg = "再對焦一次，頭保持不動";
      statusUntil = T + 2.5;
    }
    if (!GazeTracker.calibrated) {
      // 一直看不到臉：先改用滑鼠，讓遊戲還是能玩完
      gazeMode = "mouse";
      statusMsg = "對焦沒有成功，先用滑鼠代替眼睛";
      statusUntil = T + 5;
    }
    setMode("zoom");
  }

  /* 現在眼睛（或滑鼠）指的位置 */
  function pointer() {
    if (gazeMode === "eye" && window.GazeTracker && GazeTracker.gaze.ok)
      return [GazeTracker.gaze.x, GazeTracker.gaze.y];
    if (gazeMode === "mouse") return [mouse.x, mouse.y];
    return null;
  }

  /* ---------------- 聲音：找到星星時很輕的一聲 ---------------- */
  let ac = null,
    master = null,
    muted = false;
  function ensureAudio() {
    if (ac) {
      ac.resume && ac.resume();
      return;
    }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain();
      master.gain.value = 0.06;
      master.connect(window.XiuxingFrame?.effectOutput(ac) ?? ac.destination);
    } catch (e) {
      ac = null;
    }
  }
  const NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51]; // 五聲音階
  function chime(k) {
    if (!ac || muted) return;
    const t0 = ac.currentTime,
      f = NOTES[k % NOTES.length];
    for (const [mul, vol] of [
      [1, 0.5],
      [2, 0.12],
    ]) {
      const o = ac.createOscillator(),
        gn = ac.createGain();
      o.type = "sine";
      o.frequency.value = f * mul;
      gn.gain.setValueAtTime(0, t0);
      gn.gain.linearRampToValueAtTime(vol, t0 + 0.02);
      gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.8);
      o.connect(gn);
      gn.connect(master);
      o.start(t0);
      o.stop(t0 + 1.9);
    }
  }

  /* ---------------- 每個階段 ---------------- */
  function drawIntro() {
    // 夜空 + 雙手拿著望遠鏡
    skyFill();
    const b = binocStart();
    const rise = smooth(modeT / 1.4);
    drawBinoculars(b.s, b.cx, b.cy + (1 - rise) * H * 0.06, rise);
  }

  function drawCalib() {
    skyFill();
    const b = binocStart();
    binocA = 1 - smooth(modeT / 0.8) * 0.82; // 望遠鏡淡下去，讓光點清楚
    drawBinoculars(b.s, b.cx, b.cy, binocA);
    if (!calib) return;
    const [x, y] = calib.points[calib.i];
    drawFocusPoint(x, y, calib.phase, calib.k);
  }
  // 對焦用的光點：記錄時外圈慢慢收攏
  function drawFocusPoint(x, y, phase, kk) {
    const k = sizeK();
    const settle = phase === "settle";
    const a = settle ? smooth(kk * 2) : 1;
    // 光點：記錄時外圈慢慢收攏，像在對焦
    const ring = settle ? 34 : lerp(34, 8, kk);
    const gr = g.createRadialGradient(x, y, 0, x, y, 26 * k);
    gr.addColorStop(0, rgba("#FFFFFF", a));
    gr.addColorStop(0.25, rgba("#F2E2A0", 0.7 * a));
    gr.addColorStop(1, rgba("#F2E2A0", 0));
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, 26 * k, 0, TAU);
    g.fill();
    g.strokeStyle = rgba("#FFFFFF", 0.55 * a);
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(x, y, ring * k, 0, TAU);
    g.stroke();
  }

  function zoomState() {
    // 推進：望遠鏡放大，兩個鏡筒移到畫面中間、變成找星用的大小
    const b = binocStart();
    const e = easeInOut(modeT / CFG.zoomTime);
    const s1 = holeR / LENS.r;
    const s = b.s * Math.pow(s1 / b.s, e);
    const cx = lerp(b.cx, W / 2, e),
      cy = lerp(b.cy, H / 2, e);
    return { s, cx, cy, e };
  }
  function drawZoom() {
    skyFill();
    const z = zoomState();
    drawBinoculars(z.s, z.cx, z.cy, lerp(zoomFromA, 1, smooth(modeT / 0.9))); // 對焦時變暗的望遠鏡慢慢亮回來
    // 鏡筒裡慢慢透出夜空
    const skyA = smooth((z.e - 0.3) / 0.55);
    if (skyA > 0) drawHoles(z.cx, z.cy, LENS.half * z.s, LENS.r * z.s, skyA, 0);
  }

  function drawMerge() {
    // 望遠鏡淡出，兩個鏡筒靠攏成找星時的樣子
    const s1 = holeR / LENS.r;
    const k = easeInOut((modeT - 0.2) / 1.0);
    const half = lerp(LENS.half * s1, holeHalf, k);
    drawHoles(W / 2, H / 2, half, holeR, 1, 1);
    drawBinoculars(s1, W / 2, H / 2, 1 - smooth(modeT / 0.6));
  }

  function updateSeek() {
    // 對焦中：鏡筒不動、也不算找星星
    if (fix) return;
    const p = pointer();
    if (p) {
      // 鏡筒跟著眼睛（彈簧，跟得上但不會抖）
      const tx = clamp(p[0], holeHalf * 0.6, W - holeHalf * 0.6),
        ty = clamp(p[1], holeR * 0.2, H - holeR * 0.2);
      const k = CFG.follow;
      hole.vx += ((tx - hole.x) * k * k - 2 * k * hole.vx) * DT;
      hole.vy += ((ty - hole.y) * k * k - 2 * k * hole.vy) * DT;
      hole.x += hole.vx * DT;
      hole.y += hole.vy * DT;
    }
    const L = [hole.x - holeHalf, hole.y],
      R = [hole.x + holeHalf, hole.y];
    const zone = holeR * CFG.findZone;
    const cur = stars[target];
    if (cur && !cur.found && cur.appearT !== null && starVis(cur) > 0.3) {
      const inside =
        Math.hypot(cur.x - L[0], cur.y - L[1]) < zone ||
        Math.hypot(cur.x - R[0], cur.y - R[1]) < zone;
      if (inside) {
        cur.found = true;
        cur.foundT = T;
        lastFoundT = T;
        chime(target);
        target++;
        // 下一顆很快出現
        nextAt = stars[target] ? T + CFG.nextDelay : 0;
      }
    }
    if (nextAt && T >= nextAt) {
      nextAt = 0;
      showStar(target);
    }
    const n = target;
    if (window.GameLayout)
      GameLayout.setProgress(n, {
        duration: stars.length,
        count: n,
        goal: stars.length,
      });
    if (n === stars.length && !reveal)
      reveal = { t0: T + 0.9, x: hole.x, y: hole.y };
  }
  function drawSeek() {
    drawHoles(hole.x, hole.y, holeHalf, holeR, 1, 1);
    if (fix) {
      g.fillStyle = "rgba(8,9,13,.72)";
      g.fillRect(0, 0, W, H);
      drawFocusPoint(
          ...fix.calib.points[fix.calib.i],
          fix.calib.phase,
          fix.calib.k,
        );
      return;
    }
    // 星星的光從望遠鏡外面透出來一點點，讓眼睛知道下一顆在哪個方向
    const cur = stars[target];
    if (cur && !cur.found && cur.appearT !== null && !reveal) {
      const v = starVis(cur),
        pulse = 0.6 + 0.4 * Math.sin(T * 2.4);
      const rr = holeR * 1.1;
      const gr = g.createRadialGradient(cur.x, cur.y, 0, cur.x, cur.y, rr);
      gr.addColorStop(0, rgba("#F2E2A0", 0.16 * v * pulse));
      gr.addColorStop(1, rgba("#F2E2A0", 0));
      g.fillStyle = gr;
      g.fillRect(cur.x - rr, cur.y - rr, rr * 2, rr * 2);
      // 太久沒找到：鏡筒邊緣再亮一小段，指向它
      if (T - lastFoundT > 3) {
        const side = cur.x < hole.x ? -1 : 1;
        const hx = hole.x + side * holeHalf,
          hy = hole.y;
        const a2 = Math.atan2(cur.y - hy, cur.x - hx);
        g.strokeStyle = rgba("#F2E2A0", 0.3 + 0.3 * Math.sin(T * 3));
        g.lineWidth = 3;
        g.lineCap = "round";
        g.beginPath();
        g.arc(hx, hy, holeR * 1.28, a2 - 0.25, a2 + 0.25);
        g.stroke();
      }
    }
  }

  /* 星座：鏡筒放大到全螢幕 → 星星之間連白線 → 猴子圖浮現 */
  const RV = { expand: 3.0, lines: 2.2, monkey: 3.4, hold: 1.8 }; // expand：鏡筒放大＋星星飛回猴子臉
  function drawReveal() {
    const t = T - reveal.t0;
    const big = Math.hypot(W, H);
    const ek = easeInOut(t / 1.8);
    // 星星從找到的位置，飛回猴子臉外框上的位置
    const gk = easeInOut((t - 0.7) / (RV.expand - 0.7));
    for (const st of stars) {
      st.x = lerp(st.px, st.sx, gk);
      st.y = lerp(st.py, st.sy, gk);
    }
    // 1 鏡筒放大到全螢幕（兩個圓一起長大，最後整個畫面都是夜空）
    drawHoles(
      lerp(reveal.x, W / 2, ek),
      lerp(reveal.y, H / 2, ek),
      holeHalf * (1 - ek),
      lerp(holeR, big, ek),
      1,
      1 - ek,
      false,
    );
    const tl = t - RV.expand;
    if (tl <= 0) {
      for (const st of stars) drawStar(st, 1);
      return;
    }
    // 4 猴子圖一點點淡淡地浮現在線的位置（畫在線的下面）
    const tm = tl - RV.lines;
    if (tm > 0) {
      g.save();
      g.globalAlpha = CFG.monkeyAlpha * smooth(tm / RV.monkey);
      g.drawImage(
        IMG.monkeyFace,
        face.x,
        face.y,
        FACE_W * face.s,
        FACE_H * face.s,
      );
      g.restore();
    }
    const fadeStars = 1 - 0.5 * smooth(tm / RV.monkey);
    // 2 從每顆星星往外，長出一條細線連到下一顆
    const lk = easeInOut(tl / RV.lines);
    g.save();
    g.lineCap = "round";
    g.lineWidth = 1;
    g.strokeStyle = `rgba(236,238,246,${0.55 * fadeStars})`;
    g.beginPath();
    for (let i = 0; i < bySeat.length; i++) {
      const a = bySeat[i],
        b = bySeat[(i + 1) % bySeat.length];
      // 每條線開始的時間錯開一點點，看起來是一顆一顆往外長
      const k = clamp((lk - (i / bySeat.length) * 0.35) / 0.65, 0, 1);
      if (k <= 0) continue;
      g.moveTo(a.x, a.y);
      g.lineTo(lerp(a.x, b.x, k), lerp(a.y, b.y, k));
    }
    g.stroke();
    g.restore();
    for (const st of stars) drawStar(st, fadeStars);
    if (tm > RV.monkey + RV.hold && mode !== "end") finish();
  }

  function finish() {
    setMode("end");
    if (window.GazeTracker) GazeTracker.stop(); // 結束就關鏡頭
    if (window.XiuxingFrame) XiuxingFrame.complete(); // 共用的結束畫面（休行成功＋圖鑑）
  }

  /* ---------------- 主迴圈 ---------------- */
  let last = performance.now(),
    DT = 0.016;
  const ownEnd = !window.XiuxingFrame; // 沒有共用結束畫面時，這頁自己顯示「休行成功」
  let started = ownEnd,
    paused = false;
  window.EyeGame = {
    start() {
      started = true;
      last = performance.now();
      ensureAudio();
      if (mode === "wait") begin();
    },
    pause() {
      paused = true;
      ac?.suspend().catch(() => {});
    },
    resume() {
      paused = false;
      ac?.resume().catch(() => {});
      last = performance.now();
    },
  };
  function begin() {
    setMode("intro");
    if (window.GameLayout)
      GameLayout.setProgress(0, {
        duration: STAR_TOTAL,
        count: 0,
        goal: STAR_TOTAL,
      });
    startCamera(); // 開場時就先在背景開鏡頭、載入模型
  }

  function frame(tn) {
    requestAnimationFrame(frame);
    // 還沒按開始、或暫停中：畫面停住（照樣畫，但時間不走）
    const running = started && !paused;
    DT = running ? Math.max(1e-3, Math.min(0.05, (tn - last) / 1000)) : 0;
    last = tn;
    T += DT;
    modeT += DT;
    if (!running) {
      render();
      return;
    }
    DT = Math.max(1e-3, Math.min(0.05, (tn - last) / 1000));
    last = Math.max(last, tn);
    T += DT;
    if (mode === "intro") {
      introT += DT;
      if (introT > CFG.readTime + 0.6) {
        mode = "play";
        stepI = 0;
        waitLeft = steps[0].wait;
      }
    }
    if (mode === "end") endT += DT;
    runSteps(DT);
    danceUpdate();
    // 共同規範的底部進度列：跟到第幾段（沒有時間限制，只顯示進度和次數）
    if (window.XiuxingFrame && mode !== "intro") {
      const n = steps.length,
        k = Math.min(stepI, n);
      XiuxingFrame.setProgress(k, { duration: n, count: k, goal: n });
    }
    birds.forEach(updateBird);
    updateStains(DT);

    if (mode === "intro" && modeT > CFG.introTime) runCalibration();
    if (mode === "zoom" && modeT > CFG.zoomTime) setMode("merge");
    if (mode === "merge" && modeT > 1.25) {
      setMode("seek");
      hole = { x: W / 2, y: H / 2, vx: 0, vy: 0 };
      lastFoundT = T;
      target = 0;
      nextAt = T + 0.6; // 第一顆星星稍等一下才出現
    }
    updateMeteors();
    if (mode === "seek") {
      updateSeek();
      if (reveal && T >= reveal.t0) setMode("reveal");
    }

    render();
  }
  function render() {
    g.clearRect(0, 0, W, H);
    if (mode === "wait" || mode === "intro") drawIntro();
    else if (mode === "calib") drawCalib();
    else if (mode === "zoom") drawZoom();
    else if (mode === "merge") drawMerge();
    else if (mode === "seek") drawSeek();
    else if (mode === "reveal" || mode === "end") drawReveal();

    // 顆粒
    g.save();
    g.globalCompositeOperation = "overlay";
    g.globalAlpha = 0.08;
    g.translate(-((Math.random() * 200) | 0), -((Math.random() * 200) | 0));
    g.fillStyle = grainPats[((T * 20) | 0) % 3] || "transparent";
    g.fillRect(0, 0, W + 200, H + 200);
    g.restore();

    // 文字
    const faceLost =
      (mode === "seek" || (mode === "calib" && camReadyDone)) &&
      gazeMode === "eye" &&
      window.GazeTracker &&
      !GazeTracker.faceVisible;
    if (mode === "calib" && !camReadyDone)
      say("status", "鏡頭準備中…（第一次會比較久）");
    else if (faceLost) say("status", "看不到臉了，請正對鏡頭");
    else if (T < statusUntil) say("status", statusMsg);
    show(
      "status",
      (mode === "calib" && !camReadyDone) || faceLost || T < statusUntil,
    );
    show(
      "title",
      (mode === "intro" && modeT > 1.0) || (mode === "calib" && modeT < 0.6),
    );
    if (mode === "calib") say("sub", "開始前先對焦：頭不動，眼球跟著光點移動");
    show("sub", (mode === "calib" && !!calib) || (mode === "seek" && !!fix));
    // 不準時可以按「重新對焦」按鈕（只有找星、用眼睛控制時才顯示）
    const canFix = mode === "seek" && gazeMode === "eye" && !fix && !reveal;
    // 找星時，最下面一直顯示一句小提示
    show("seekTip", mode === "seek" && !fix && !reveal);
    const btn = $("recalBtn");
    if (btn) btn.hidden = !canFix;
    show("hint", mode === "seek" && T < hintUntil);
    show("end", ownEnd && mode === "end" && modeT > 0.6);
    show("endSub", ownEnd && mode === "end" && modeT > 2);
  }

  /* ---------------- 互動 ---------------- */
  function restart() {
    starPts = randomStarPts(); // 每次重玩，星星換新的位置
    layout();
    stars.forEach((s) => {
      s.found = false;
      s.dwell = 0;
      s.appearT = null;
      s.x = s.px;
      s.y = s.py;
    });
    target = 0;
    nextAt = 0;
    reveal = null;
    camReady = null;
    camReadyDone = false;
    begin();
  }
  cv.addEventListener("pointerdown", () => {
    ensureAudio();
    if (!started || paused) return;
    if (mode === "intro" && modeT > 1)
      modeT = CFG.introTime; // 點一下跳過開場
    else if (mode === "end" && ownEnd && modeT > 2) restart();
  });
  addEventListener("keydown", (e) => {
    if (e.key === "m" || e.key === "M") muted = !muted;
  });
  $("recalBtn")?.addEventListener("click", () => fullRecalibrate());
  addEventListener("resize", () => {
    if (loaded === ASSET_NAMES.length) layout();
  });

  function onAssets() {
    grainPats = grains.map((c) => g.createPattern(c, "repeat"));
    layout();
    if (started) begin();
    requestAnimationFrame(frame);
  }
})();
