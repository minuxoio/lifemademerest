/* =========================================================
   拈花吹草：主程式  blow.html / css/blow.css / img/blow/
   - 主圖 img/blow/handLotus.svg：蓮花手捏著一枝蓮花（圖層：手腕 → 手掌 → 斜指 → 念珠 → 手環 → 蓮莖 → 花瓣 → 拇指 → 掌紋）
     SVG 讀進來後依圖層拆開分別預先繪製：花瓣才能一片片打開，花莖夾在手指之間；
     蒲公英關沿用同一隻手和同一條莖，把花頭換成蒲公英（img/blow/dandelion.svg 的種子與花托）
   - 說明頁、暫停／設定視窗、結束畫面、圖鑑都交給共用的 xiuxingFrame.js（遊戲 id：lotus）
     說明頁的文字在檔案中段的 XiuxingFrame.init()
   - 用 MediaPipe 手部偵測（CDN 載入）判斷蓮花手勢：拇指與食指輕輕捏在一起
   - 用 Web Audio（瀏覽器內建）分析麥克風聲音，只判斷「有沒有在吹氣」
   - 一口氣吹不了太久，所以關卡是用「一口一口」來算：每吹到一口，花就前進一步
   - 玩家會把耳機拿到嘴巴前當麥克風用，玩的時候聽不到聲音，所以沒有任何音效和配樂
   - 流程：說明頁 → 蓮花手勢預備＋拿起耳機 →（約 1 秒偷偷量環境音，不顯示文字）→ 試吹一下（認識吹氣聲）→ 第一關蒲公英 → 第二關蓮花 → 成功卡片
   - 測試：按住空白鍵（或按住滑鼠）＝吹氣；網址加上 ?debug 會顯示麥克風數值
   ========================================================= */
(function () {
  "use strict";

  // ================= 基本工具 =================
  // 取得元素的簡寫
  const $ = (id) => document.getElementById(id);
  // 設計稿尺寸 1920×1080，TAU 為一整圈的弧度
  const DESIGN_W = 1920,
    DESIGN_H = 1080,
    TAU = Math.PI * 2;
  // 顏色：薄荷色（感應到吹氣、主色）
  const MINT = "#BFE5DF";
  // clamp 限制在 0..1；ease 平滑曲線；lerp 線性內插
  const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const ease = (t) => {
    t = clamp(t);
    return t * t * (3 - 2 * t);
  };
  const easeOut = (t) => {
    t = clamp(t);
    return 1 - Math.pow(1 - t, 3);
  };
  const lerp = (a, b, k) => a + (b - a) * k;
  // 角度差，換算到 -π..π
  const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // 固定種子的亂數，讓每次亮片位置一致
  let seed = 23;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // 目前時間（秒）：暫停時時間停在暫停的那一刻，繼續後扣掉暫停的長度，
  // 倒數、關卡計時都跟著一起停，不用另外處理
  let pausedAt = null,
    pausedTotal = 0;
  const now = () => ((pausedAt ?? performance.now()) - pausedTotal) / 1000;
  const isPaused = () => pausedAt !== null;
  // 網址有 ?debug 時顯示麥克風數值（調整靈敏度用）
  const DEBUG = /[?&]debug\b/.test(location.search);

  // ================= 圖片：讀入 SVG，拆成各圖層後預先繪製成點陣圖 =================
  // SVG 內有光暈與顆粒濾鏡，每幀直接畫太耗效能，所以載入後先畫到離屏畫布上
  // 注意：要用 Live Server 開啟（直接雙擊 html 檔時瀏覽器不允許讀取 SVG 檔內容）
  const SVG_PAD = 100; // 原圖 viewBox 剛好貼齊圖形，外光暈會被切掉，所以四周各多留一些
  const sprites = {}; // 預先繪製好的畫布，依名稱存放

  // 讀入 SVG 文字並解析成 DOM
  async function loadSvg(src) {
    const response = await fetch(src);
    const text = await response.text();
    return new DOMParser().parseFromString(text, "image/svg+xml")
      .documentElement;
  }

  // 從整張 SVG 只留下 keepIds 裡的圖層（allIds 裡的其他圖層都刪掉），edit 可以再修改留下的圖層
  // region：要保留的範圍（SVG 單位）；scale：預先繪製的倍率
  function renderPart(svgRoot, allIds, keepIds, region, scale, edit) {
    const root = svgRoot.cloneNode(true);
    for (const id of allIds) {
      if (keepIds.includes(id)) continue;
      const element = root.querySelector(`[id="${id}"]`);
      if (element) element.remove();
    }
    if (edit) edit(root);
    const [viewX, viewY, viewW, viewH] = root
      .getAttribute("viewBox")
      .split(/[\s,]+/)
      .map(Number);
    const view = {
      x: viewX - SVG_PAD,
      y: viewY - SVG_PAD,
      w: viewW + SVG_PAD * 2,
      h: viewH + SVG_PAD * 2,
    };
    root.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`);
    root.setAttribute("width", view.w);
    root.setAttribute("height", view.h);
    const blob = new Blob([new XMLSerializer().serializeToString(root)], {
      type: "image/svg+xml",
    });
    const url = URL.createObjectURL(blob);
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(region.w * scale);
        canvas.height = Math.ceil(region.h * scale);
        canvas
          .getContext("2d")
          .drawImage(
            image,
            (view.x - region.x) * scale,
            (view.y - region.y) * scale,
            view.w * scale,
            view.h * scale,
          );
        URL.revokeObjectURL(url);
        resolve({ canvas, x: region.x, y: region.y, w: region.w, h: region.h });
      };
      image.onerror = reject;
      image.src = url;
    });
  }
  // 讓預先繪製好的部位下端漸層淡出：from 開始變淡、to 完全消失（SVG 單位）
  function fadeBottom(sprite, from, to) {
    const g = sprite.canvas.getContext("2d");
    const k = sprite.canvas.height / sprite.h;
    const top = (from - sprite.y) * k,
      bottom = (to - sprite.y) * k;
    const gradient = g.createLinearGradient(0, top, 0, bottom);
    gradient.addColorStop(0, "rgba(0,0,0,0)");
    gradient.addColorStop(1, "rgba(0,0,0,1)");
    g.globalCompositeOperation = "destination-out";
    g.fillStyle = gradient;
    g.fillRect(0, top, sprite.canvas.width, sprite.canvas.height - top);
    g.globalCompositeOperation = "source-over";
    return sprite;
  }
  // 在目前的座標系（SVG 單位）畫出預先繪製好的部位
  function drawSprite(c, sprite) {
    if (sprite) c.drawImage(sprite.canvas, sprite.x, sprite.y, sprite.w, sprite.h);
  }

  // ---- 花瓣的開法：外瓣先開、前瓣最後；shrink 合起來時的大小、from/to 在整體綻放進度的哪一段打開 ----
  const PETAL_TYPES = {
    外: { shrink: 0.3, from: 0, to: 0.55 },
    中: { shrink: 0.45, from: 0.1, to: 0.75 },
    後: { shrink: 0.55, from: 0.25, to: 0.85 },
    前: { shrink: 0.62, from: 0, to: 1 },
  };

  // ---- 主圖：手捏著蓮花（img/handLotus.svg 的座標） ----
  const HELD_HAND_BACK = ["手腕", "手掌", "斜指", "念珠", "念珠_2", "念珠_3", "念珠_4", "念珠_5", "念珠_6", "手環"]; // 畫在花莖後面
  const HELD_HAND_FRONT = ["拇指", "掌紋"]; // 畫在花莖前面（拇指壓住花莖）
  // 每片花瓣：base 根部（打開的支點）、tip 尖端、region 預先繪製的範圍（依原圖的圖層順序）
  const HELD_PETALS = [
    { id: "外瓣-左", base: [388.3, 221.05], tip: [214.27, 188.1], region: { x: 119, y: 77, w: 365, h: 254 } },
    { id: "外瓣-右", base: [418.8, 221.05], tip: [592.83, 188.1], region: { x: 324, y: 77, w: 365, h: 254 } },
    { id: "後瓣-左", base: [376.58, 205.35], tip: [309.65, 21.53], region: { x: 200, y: -74, w: 284, h: 375 } },
    { id: "後瓣-右", base: [430.45, 205.35], tip: [497.38, 21.53], region: { x: 324, y: -74, w: 284, h: 375 } },
    { id: "中瓣-左", base: [390.35, 220.24], tip: [246.53, 60.51], region: { x: 146, y: -37, w: 342, h: 353 } },
    { id: "中瓣-右", base: [420.42, 220.24], tip: [564.24, 60.51], region: { x: 324, y: -37, w: 341, h: 353 } },
    { id: "前瓣", base: [405.43, 235.43], tip: [405.43, 0], region: { x: 243, y: -95, w: 326, h: 426 } },
  ];
  // 花頭朝向：前瓣根部 → 尖端的方向（這張圖的花朝正上方）
  const HELD_AXIS = Math.atan2(0 - 235.43, 405.43 - 405.43);
  const HEAD_TILT = HELD_AXIS + Math.PI / 2; // 和正上方相差的角度
  const HELD_BUD = [405, 224]; // 花苞合起來時，花瓣根部往這裡靠攏
  const HELD_HEAD = [406, 200]; // 花頭中心：蒲公英對齊這裡（在花莖頂端）
  // 每片花瓣合起來時要轉的角度：轉向花頭朝向
  for (const petal of HELD_PETALS) {
    const angle = Math.atan2(petal.tip[1] - petal.base[1], petal.tip[0] - petal.base[0]);
    petal.close = wrapAngle(HELD_AXIS - angle) * 0.9;
    Object.assign(petal, PETAL_TYPES[petal.id[0]]);
  }
  const HELD_IDS = [...HELD_HAND_BACK, ...HELD_HAND_FRONT, "蓮莖", ...HELD_PETALS.map((p) => p.id)];
  const HELD_HAND_CENTER = [218, 650];
  const HELD_FADE = [815, 940]; // 手腕和花莖下端漸層淡出的範圍（y，手環以下），避免壓到底部進度列 // 手的中心（手勢預備時以這裡對齊畫面中間）

  // ---- 蒲公英：花托、內外兩圈各 32 顆種子（img/dandelion.svg 的座標） ----
  const DANDELION_IDS = ["莖", "冠毛-內圈", "冠毛-外圈", "花托"];
  const DANDELION_CENTER = [222, 232]; // 蒲公英原圖的花心
  const DANDELION_SCALE = 0.5; // 蒲公英花頭放到手上時的大小（約蓮花盛開時的一半）
  const SEEDS_PER_RING = 32;
  // 原圖每一圈的冠毛是一整條路徑；只取第一顆種子（細梗＋傘狀冠毛），再旋轉畫出整圈
  const OUTER_SEED_PATH =
    "M246.0,234.1 L374.0,232.9 L374.0,231.1 L246.0,229.9 Z M374.0,232.0 L397.5,215.0 A29,29 0 0 1 397.5,249.0 Z";
  const INNER_SEED_PATH =
    "M245.6,236.6 L329.3,244.2 L329.5,242.4 L246.1,232.4 Z M329.4,243.3 L348.5,232.3 A22,22 0 0 1 345.8,258.0 Z";
  // 每顆種子在原圖裡的角度（外圈第一顆朝正右方，內圈第一顆偏下一點）
  const SEED_BASE_ANGLE = {
    outer: 0,
    inner: Math.atan2(243.3 - 232, 329.4 - 222),
  };
  // 種子中段離花心的距離（蒲公英原圖單位）：飄走時以這裡為旋轉中心
  const SEED_MID = { outer: 140, inner: 105 };
  // 飄走的種子靠近上方提示文字時要淡出（畫面設計座標 y）：低於 FADE_START 開始變淡，到 HIDE 完全消失
  const SEED_FADE_START_Y = 340;
  const SEED_HIDE_Y = 290;
  const SEED_DRIFT_UP_SPEED = -12; // 種子飄起來後穩定的往上速度（很小，主要是被風往旁邊吹）

  // 載入並拆解所有圖片
  async function loadSprites() {
    try {
      const [heldSvg, dandelionSvg] = await Promise.all([
        loadSvg("img/blow/handLotus.svg"),
        loadSvg("img/blow/dandelion.svg"),
      ]);
      // 只留下某一圈第一顆種子：把那一圈路徑換成單顆種子的路徑
      const keepOneSeed = (ringId, path) => (root) => {
        root
          .querySelectorAll(`[id="${ringId}"] path`)
          .forEach((element) => element.setAttribute("d", path));
      };
      const jobs = [
        // 主圖：手的後層、花莖、花瓣、手的前層
        renderPart(heldSvg, HELD_IDS, HELD_HAND_BACK, { x: -75, y: 248, w: 587, h: 810 }, 1.5).then((s) => (sprites.handBack = fadeBottom(s, HELD_FADE[0], HELD_FADE[1]))),
        renderPart(heldSvg, HELD_IDS, HELD_HAND_FRONT, { x: 110, y: 335, w: 342, h: 275 }, 1.5).then((s) => (sprites.handFront = s)),
        renderPart(heldSvg, HELD_IDS, ["蓮莖"], { x: 340, y: 174, w: 215, h: 750 }, 1.5).then((s) => (sprites.stem = fadeBottom(s, HELD_FADE[0], HELD_FADE[1]))),
        ...HELD_PETALS.map((petal) =>
          renderPart(heldSvg, HELD_IDS, [petal.id], petal.region, 1.5).then((s) => (sprites["held" + petal.id] = s)),
        ),
        // 蒲公英：花托與單顆種子
        renderPart(dandelionSvg, DANDELION_IDS, ["花托"], { x: 160, y: 170, w: 124, h: 124 }, 1.5).then((s) => (sprites.receptacle = s)),
        renderPart(dandelionSvg, DANDELION_IDS, ["冠毛-外圈"], { x: 160, y: 130, w: 345, h: 205 }, 1.5, keepOneSeed("冠毛-外圈", OUTER_SEED_PATH)).then((s) => (sprites.seedOuter = s)),
        renderPart(dandelionSvg, DANDELION_IDS, ["冠毛-內圈"], { x: 175, y: 165, w: 250, h: 160 }, 1.5, keepOneSeed("冠毛-內圈", INNER_SEED_PATH)).then((s) => (sprites.seedInner = s)),
      ];
      await Promise.all(jobs);
    } catch (err) {
      console.error(
        "圖片載入失敗：請用 Live Server 開啟網頁（直接開啟檔案無法讀取 SVG）",
        err,
      );
    }
  }
  loadSprites();

  // ================= 主圖的擺放 =================
  // 主圖（手捏著花）放在畫面上的位置：x,y 為主圖左上角、s 為縮放
  const GAME_PLACE = { x: 716, y: 309, s: 0.746 }; // 遊戲中：畫面正中間，上方留給提示文字
  const INTRO_PLACE = { x: 236, y: 122, s: 0.7 }; // 說明頁：左側
  const MUDRA_PLACE = { // 手勢預備：只有手，放大在畫面中間
    x: 960 - HELD_HAND_CENTER[0] * 0.8,
    y: 580 - HELD_HAND_CENTER[1] * 0.8,
    s: 0.8,
  };
  // 主圖座標 → 畫面座標
  function toScreen(place, x, y) {
    return [place.x + x * place.s, place.y + y * place.s];
  }
  // 蒲公英原圖座標 → 主圖座標（放到花莖頂端，跟著花頭的角度歪一點）
  function dandelionToHeld(x, y) {
    const dx = (x - DANDELION_CENTER[0]) * DANDELION_SCALE,
      dy = (y - DANDELION_CENTER[1]) * DANDELION_SCALE;
    const cos = Math.cos(HEAD_TILT),
      sin = Math.sin(HEAD_TILT);
    return [HELD_HEAD[0] + dx * cos - dy * sin, HELD_HEAD[1] + dx * sin + dy * cos];
  }

  // ================= 繪圖：蓮花 =================
  // 某片花瓣的打開程度 0..1
  function petalOpen(petal, bloom) {
    return ease((bloom - petal.from) / (petal.to - petal.from));
  }
  // 在主圖座標畫手上的蓮花頭：bloom 綻放程度 0..1、flutter 花頭抖動角度
  function drawHeldLotus(c, bloom, alpha, flutter = 0) {
    if (alpha <= 0) return;
    c.save();
    c.globalAlpha *= alpha;
    c.translate(HELD_BUD[0], HELD_BUD[1]);
    c.rotate(flutter);
    c.translate(-HELD_BUD[0], -HELD_BUD[1]);
    for (const petal of HELD_PETALS) {
      const sprite = sprites["held" + petal.id];
      if (!sprite) continue;
      const open = petalOpen(petal, bloom),
        closed = 1 - open;
      const [baseX, baseY] = petal.base;
      c.save();
      // 合起來時根部往花苞中心靠、轉向花頭朝向、縮小
      c.translate(
        baseX + (HELD_BUD[0] - baseX) * closed * 0.85,
        baseY + (HELD_BUD[1] - baseY) * closed * 0.85,
      );
      c.rotate(petal.close * closed);
      const size = lerp(petal.shrink, 1, open);
      c.scale(size, size);
      c.translate(-baseX, -baseY);
      drawSprite(c, sprite);
      c.restore();
    }
    c.restore();
  }

  // ================= 繪圖：蒲公英 =================
  // 每顆種子：ring 內圈／外圈、angle 在花上的角度、state on 還在花上 / flying 飄走中
  let seeds = [],
    seedGrowStart = -9; // 蒲公英長出來的時間（種子從小慢慢長大）
  // 重新長出一整顆蒲公英（已經在飄的種子保留）
  function resetSeeds(t) {
    seeds = seeds.filter((s) => s.state !== "on");
    seedGrowStart = t;
    for (const ring of ["inner", "outer"]) {
      for (let k = 0; k < SEEDS_PER_RING; k++) {
        seeds.push({
          ring,
          angle: SEED_BASE_ANGLE[ring] + (k * TAU) / SEEDS_PER_RING,
          state: "on",
          order: (ring === "outer" ? 0 : 1) + Math.random(), // 外圈先飄、內圈後飄，同一圈裡隨機
          phase: Math.random() * TAU,
        });
      }
    }
  }
  // 下一顆要飄走的種子
  function nextSeed() {
    let best = null;
    for (const s of seeds)
      if (s.state === "on" && (!best || s.order < best.order)) best = s;
    return best;
  }
  // 還在花上的種子數量
  const seedsLeft = () => seeds.filter((s) => s.state === "on").length;
  // 讓一顆種子離開花，像被風吹一樣往旁邊飄（之後用畫面座標計算）
  function releaseSeed(s) {
    const mid = SEED_MID[s.ring];
    const [hx, hy] = dandelionToHeld(
      DANDELION_CENTER[0] + Math.cos(s.angle) * mid,
      DANDELION_CENTER[1] + Math.sin(s.angle) * mid,
    );
    [s.x, s.y] = toScreen(GAME_PLACE, hx, hy);
    s.state = "flying";
    s.age = 0;
    s.rot = s.angle + HEAD_TILT;
    // 水平：順著種子原本朝向往左右散開，再加一點往右的風
    s.vx = Math.cos(s.rot) * 70 + 35 + Math.random() * 40;
    // 垂直：只帶一點點往上的力，避免飄到上方的提示文字
    s.vy = -8 - Math.random() * 12 + Math.sin(s.rot) * 10;
    s.life = 5 + Math.random() * 2;
  }
  // 在主圖座標畫手上的蒲公英花頭：wobble 被吹時種子抖動的程度
  function drawHeldDandelion(c, t, alpha, wobble) {
    if (alpha <= 0) return;
    c.save();
    c.globalAlpha *= alpha;
    c.translate(HELD_HEAD[0], HELD_HEAD[1]);
    c.rotate(HEAD_TILT);
    c.scale(DANDELION_SCALE, DANDELION_SCALE);
    c.translate(-DANDELION_CENTER[0], -DANDELION_CENTER[1]);
    const grow = easeOut((t - seedGrowStart) / 1.2);
    for (const item of seeds) {
      if (item.state !== "on") continue;
      c.save();
      c.translate(DANDELION_CENTER[0], DANDELION_CENTER[1]);
      c.rotate(
        item.angle -
          SEED_BASE_ANGLE[item.ring] +
          Math.sin(t * 14 + item.phase) * 0.05 * wobble,
      );
      c.scale(grow, grow);
      c.translate(-DANDELION_CENTER[0], -DANDELION_CENTER[1]);
      drawSprite(c, item.ring === "outer" ? sprites.seedOuter : sprites.seedInner);
      c.restore();
    }
    drawSprite(c, sprites.receptacle);
    c.restore();
  }
  // 畫已經飄走的種子（畫面座標）：被風往旁邊吹、微微上升、上下搖擺，冠毛慢慢轉成朝上（像小傘）
  function drawFlyingSeeds(c, dt) {
    const size = GAME_PLACE.s * DANDELION_SCALE;
    seeds = seeds.filter((item) => item.state === "on" || item.age < item.life);
    for (const item of seeds) {
      if (item.state === "on") continue;
      item.age += dt;
      item.vy += (SEED_DRIFT_UP_SPEED - item.vy) * dt * 0.8;
      item.x += item.vx * dt;
      item.y += item.vy * dt + Math.sin(item.age * 2 + item.phase) * 14 * dt;
      const upright = -Math.PI / 2 + Math.sin(item.age * 2 + item.phase) * 0.25;
      const target = upright + TAU * Math.round((item.rot - upright) / TAU);
      item.rot += (target - item.rot) * Math.min(1, dt * 1.2);
      // 壽命快到時淡出；飄近上方提示文字時也提早淡出
      const lifeFade = Math.min(1, (item.life - item.age) / 1.5);
      const topFade = Math.min(1, Math.max(0, (item.y - SEED_HIDE_Y) / (SEED_FADE_START_Y - SEED_HIDE_Y)));
      const fade = Math.min(lifeFade, topFade);
      if (fade <= 0) continue;
      c.save();
      c.globalAlpha = fade;
      c.translate(item.x, item.y);
      c.rotate(item.rot - SEED_BASE_ANGLE[item.ring]);
      c.scale(size, size);
      c.translate(-(DANDELION_CENTER[0] + SEED_MID[item.ring]), -DANDELION_CENTER[1]);
      drawSprite(c, item.ring === "outer" ? sprites.seedOuter : sprites.seedInner);
      c.restore();
    }
  }

  // ================= 繪圖：手捏著花 =================
  // 依序畫：手的後層 → 花莖 → 花頭 → 手的前層（拇指壓住花莖，看起來就是捏著）
  // place 主圖位置；stemAlpha 花莖透明度；drawHeads 在主圖座標畫花頭的函式
  function drawHeld(c, place, stemAlpha, drawHeads) {
    c.save();
    c.translate(place.x, place.y);
    c.scale(place.s, place.s);
    drawSprite(c, sprites.handBack);
    if (stemAlpha > 0) {
      c.save();
      c.globalAlpha = stemAlpha;
      drawSprite(c, sprites.stem);
      c.restore();
    }
    if (drawHeads) drawHeads();
    drawSprite(c, sprites.handFront);
    c.restore();
  }

  // ================= 繪圖：亮片、吹氣的氣流 =================
  // 花開時緩緩飄落的白色亮片：會閃爍的四角星光
  const GLINTS = Array.from({ length: 28 }, () => ({
    x: rand() * 2 - 1,
    speed: 0.1 + rand() * 0.16,
    phase: rand(),
    r: 3 + rand() * 7,
    twinkle: 2 + rand() * 3,
    sway: rand() * TAU,
  }));
  function drawStar(c, x, y, r) {
    c.beginPath();
    c.moveTo(x, y - r);
    c.quadraticCurveTo(x, y, x + r * 0.55, y);
    c.quadraticCurveTo(x, y, x, y + r);
    c.quadraticCurveTo(x, y, x - r * 0.55, y);
    c.quadraticCurveTo(x, y, x, y - r);
    c.fill();
  }
  function glitter(c, t, cx, cy, w, h, alpha = 1, size = 1) {
    c.save();
    c.fillStyle = "#ffffff";
    c.shadowColor = "rgba(255,255,255,.9)";
    for (const g of GLINTS) {
      const k = (t * g.speed + g.phase) % 1;
      const x = cx + (g.x * w) / 2 + Math.sin(t * 1.3 + g.sway) * 14,
        y = cy - h / 2 + k * h;
      const tw = 0.5 + 0.5 * Math.sin(t * g.twinkle + g.sway * 3);
      c.globalAlpha =
        alpha * Math.min(1, k * 6, (1 - k) * 4) * (0.35 + 0.65 * tw);
      const r = g.r * size * (0.6 + 0.4 * tw);
      c.shadowBlur = r * 1.6;
      drawStar(c, x, y, r);
    }
    c.restore();
  }

  // 吹氣的氣流：吹氣時，從畫面下方（嘴巴的方向）往花飄上去的薄荷色小光點
  let airDots = [],
    airSpawn = 0;
  function drawAir(c, dt, targetX, targetY, blowing) {
    if (blowing) {
      airSpawn += dt * 40;
      while (airSpawn >= 1) {
        airSpawn -= 1;
        airDots.push({
          x: targetX + (Math.random() - 0.5) * 260,
          y: DESIGN_H - 150, // 從頁尾上方開始，不會跑進頁尾
          tx: targetX + (Math.random() - 0.5) * 140,
          ty: targetY + (Math.random() - 0.3) * 120,
          age: 0,
          life: 1.1,
          r: 1.5 + Math.random() * 2.5,
        });
      }
    }
    airDots = airDots.filter((d) => d.age < d.life);
    c.save();
    c.fillStyle = MINT;
    c.shadowColor = MINT;
    c.shadowBlur = 8;
    for (const d of airDots) {
      d.age += dt;
      const k = easeOut(d.age / d.life);
      c.globalAlpha = Math.min(1, (1 - d.age / d.life) * 2) * 0.7;
      c.beginPath();
      c.arc(lerp(d.x, d.tx, k), lerp(d.y, d.ty, k), d.r, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  // ================= 音訊環境（只用來分析麥克風，不播放任何聲音） =================
  let audioCtx = null;
  // 建立或喚醒音訊環境（要在點擊按鈕時建立，瀏覽器才允許）
  function initAudio() {
    try {
      audioCtx =
        audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) {
      audioCtx = null;
    }
  }

  // ================= 麥克風：判斷有沒有在吹氣 =================
  // 每支耳機麥克風的靈敏度差很多，所以開始前會請玩家「試吹一下」，依試吹的音量決定門檻：
  //   有在吹：比環境音大 (試吹最大聲 − 環境音) × TRIAL_RATIO
  // 沒有試吹（逾時、測試模式）時用預設值。網址加 ?debug 可以看到即時數值
  const DEFAULT_BLOW_ABOVE_FLOOR_DB = 6, // 預設：比環境音大多少 dB 才算有在吹
    TRIAL_DETECT_DB = 5, // 試吹時：比環境音大多少 dB 就當作開始吹了
    TRIAL_LISTEN_SECONDS = 1, // 聽到試吹後再聽幾秒，取最大聲
    TRIAL_TIMEOUT = 12, // 試吹等太久就用預設值繼續
    TRIAL_RATIO = 0.35,
    CALIBRATION_MAX_SAMPLES = 240, // 量環境音最多保留幾筆（每幀一筆，約 4 秒）
    MIN_BLOW_DB = 4; // 至少要比環境音大這麼多（避免環境雜音被當成吹氣）
  const mic = {
    ready: false, // 麥克風已開啟
    failed: false, // 麥克風開不了
    stream: null, // 目前使用的麥克風串流
    source: null,
    analyser: null,
    timeData: null,
    floorDb: -70, // 環境音量（dBFS，0 為最大）
    calibration: [], // 量環境音時收集的音量
    blowAbove: DEFAULT_BLOW_ABOVE_FLOOR_DB, // 比環境音大多少 dB 算有在吹
    db: -100, // 這一幀的音量
    dbSmooth: -100, // 平滑後的音量
  };
  // 吹氣狀態：blowing 有沒有在吹（已去除閃爍）
  const blow = { blowing: false, pending: false, pendingSince: 0 };
  // 測試用：按住空白鍵或按住滑鼠＝吹氣
  let keyBlow = false,
    pointerBlow = false;

  // 「有在吹」的音量門檻（dBFS）
  const blowLine = () => mic.floorDb + mic.blowAbove;
  // 讀取麥克風、更新吹氣狀態（每一幀呼叫）
  function readMic(t, dt) {
    if (mic.ready) {
      const { analyser, timeData } = mic;
      analyser.getFloatTimeDomainData(timeData);
      let sum = 0;
      for (let i = 0; i < timeData.length; i++) sum += timeData[i] * timeData[i];
      mic.db = 20 * Math.log10(Math.sqrt(sum / timeData.length) + 1e-8);
      // 平滑：變大時跟得快、變小時慢慢退
      const tau = mic.db > mic.dbSmooth ? 0.06 : 0.25;
      mic.dbSmooth += (mic.db - mic.dbSmooth) * (1 - Math.exp(-dt / tau));
      // 量環境音：擺手勢的時候（玩家還沒開始吹）和手勢完成後的那一秒都收集
      // 低於 -100 dB 是藍牙耳機（例如 AirPods）剛切換成麥克風時的完全無聲，不算
      if ((phase === "mudra" || phase === "earphone") && mic.db > -100) {
        mic.calibration.push(mic.db);
        if (mic.calibration.length > CALIBRATION_MAX_SAMPLES) mic.calibration.shift(); // 只留最近幾秒
      }
      // 環境變安靜時，環境音量跟著慢慢往下修
      if (mic.db < mic.floorDb) mic.floorDb += (mic.db - mic.floorDb) * 0.02;
    }
    const target =
      keyBlow || pointerBlow || (mic.ready && mic.dbSmooth >= blowLine());
    // 狀態要維持一小段時間才切換，避免閃爍（開始吹 0.08 秒、停下來 0.2 秒）
    if (target !== blow.pending) {
      blow.pending = target;
      blow.pendingSince = t;
    }
    if (blow.blowing !== target && t - blow.pendingSince >= (target ? 0.08 : 0.2))
      blow.blowing = target;
  }
  // 量完環境音：取比較安靜的那一段（由小到大第 20%）當作環境音量
  // 不用中位數：玩家拿著耳機時可能有呼吸聲或碰到麥克風，那些大聲的片段不該被當成環境音
  function finishCalibration() {
    if (mic.calibration.length > 5) {
      const sorted = mic.calibration.slice().sort((a, b) => a - b);
      mic.floorDb = Math.min(-30, sorted[Math.floor(sorted.length * 0.2)]);
    }
    mic.calibration = [];
  }
  // 依試吹的最大音量設定門檻
  function applyTrial(peakDb) {
    mic.blowAbove = Math.max(MIN_BLOW_DB, (peakDb - mic.floorDb) * TRIAL_RATIO);
  }

  // ================= 一口氣：吹到一口才算數，吹完要停下來才能吹下一口 =================
  const PUFF_CONFIRM = 0.3, // 連續吹這麼久就算吹到一口（確定真的有在吹，不是雜音）
    PUFF_LONG = 1.8; // 這一口已經算過了還一直吹超過這麼久，就提醒先吸口氣
  // puffBlowTime 這一口目前吹了幾秒、puffSpent 這一口已經算過了（要先停下來）、puffSpentAt 算到的時間
  let puffBlowTime = 0,
    puffSpent = false,
    puffSpentAt = 0;
  // 每一幀追蹤吹氣，剛好吹到一口的那一幀回傳 true
  function trackPuff(t, dt) {
    if (!blow.blowing) {
      puffBlowTime = 0;
      puffSpent = false;
      return false;
    }
    if (puffSpent) return false;
    puffBlowTime += dt;
    if (puffBlowTime < PUFF_CONFIRM) return false;
    puffSpent = true;
    puffSpentAt = t;
    return true;
  }
  // 這一口吹太久了嗎（提醒先吸一口氣）
  const puffTooLong = (t) => puffSpent && blow.blowing && t - puffSpentAt > PUFF_LONG;
  // 重新開始算一口
  function resetPuff() {
    puffBlowTime = 0;
    puffSpent = false;
  }

  // ================= 蓮花手勢 =================
  // 和參考圖一樣：拇指尖（4）和食指尖（8）輕輕捏在一起就好，其他手指自然放著
  // 只排除握拳（握拳時拇指也會碰到食指）：中指尖（12）要離手腕夠遠
  // 手在畫面任何位置、離鏡頭遠近、稍微側著都可以
  const CAMERA_ASPECT = 640 / 480; // 鏡頭畫面的寬高比：座標是 0..1，橫向要乘回來距離才準
  const PINCH_RATIO = 0.6; // 拇指和食指的距離小於「手的大小」的幾倍就算捏住
  function isLotusMudra(lm) {
    // 兩點距離：橫向乘上寬高比，再加上深度（z），手側著時才不會算錯
    const dist = (a, b) =>
      Math.hypot((lm[a].x - lm[b].x) * CAMERA_ASPECT, lm[a].y - lm[b].y, (lm[a].z - lm[b].z) * CAMERA_ASPECT);
    // 手的大小：取手腕到食指根、中指根、小指根裡最長的一段，手掌朝向鏡頭或側著時都比較穩定
    const handSize = Math.max(dist(0, 5), dist(0, 9), dist(0, 17)) || 1e-3;
    const pinched = dist(4, 8) / handSize < PINCH_RATIO;
    const notFist = dist(0, 12) > handSize * 1.1;
    return pinched && notFist;
  }
  // 手勢狀態：handSeen 鏡頭看到手、since 開始擺出手勢的時間、lastSeen 最近一次看到手勢的時間
  const mudra = { handSeen: false, since: null, lastSeen: -9 };
  const MUDRA_HOLD = 1; // 手勢要維持幾秒
  // 手勢維持了幾秒
  function mudraHeld(t) {
    return mudra.since === null ? 0 : t - mudra.since;
  }

  // ================= 關卡設定 =================
  // kind：dandelion 蒲公英 / lotus 蓮花；flower：手上拿的花；puffs：要吹幾口
  const LEVELS = [
    { kind: "dandelion", name: "第一關・蒲公英", task: "輕輕吹 4 口氣，讓種子飄起來", flower: "dandelion", puffs: 4 },
    { kind: "lotus", name: "第二關・蓮花", task: "輕輕吹 3 口氣，讓蓮花打開", flower: "lotus", puffs: 3 },
  ];
  const COUNT_STEPS = ["吸氣", "3", "2", "1"], // 每關開始前依序出現，一次一個
    COUNT_STEP_SECONDS = 1.2, // 每一個停留的秒數（要和 css/blow.css 的 countBreath 動畫長度一樣）
    COUNT_SECONDS = COUNT_STEPS.length * COUNT_STEP_SECONDS, // 倒數總秒數
    CLEAR_SECONDS = 2.2, // 「第○關完成」停留的秒數
    FINAL_SECONDS = 3, // 最後一關完成後，亮片飄落幾秒再出現成功卡片
    SEED_RELEASE_RATE = 20; // 蒲公英：每秒飄走幾顆
  const LAST_LEVEL = LEVELS.length - 1; // 最後一關的索引
  const EARPHONE_SECONDS = 1; // 手勢完成後量環境音的秒數（和手、花移到中間的動畫一起）
  // 吹氣感應燈的位置（右側），左側是進度欄（HTML，見 css/blow.css）
  const SENSOR = { x: 1430, y: 560 };

  // ================= 遊戲狀態 =================
  let mode = "intro", // intro 說明頁 / game 遊戲中
    phase = "", // mudra 手勢預備 / earphone 量環境音（不顯示文字） / trial 試吹 / count 倒數 / play 關卡中 / clear 關卡完成 / done 全部完成
    phaseStart = 0,
    level = 0,
    skipMudra = false; // 測試用：跳過手勢偵測
  // 手上的花：flowerNow 目前的花、flowerPrev 正在淡出的花、flowerSwitchAt 換花的時間
  let flowerNow = null,
    flowerPrev = null,
    flowerSwitchAt = -9;
  // 蓮花：bloom 畫面上的綻放程度（慢慢追上 bloomTarget）
  let bloom = 0,
    bloomTarget = 0,
    prevBloom = 1; // 淡出中的上一朵蓮花的綻放程度
  // puffs 這一關吹到幾口；seedQueue 蒲公英還要飄走幾顆；releaseCarry 累積的飄走進度
  let puffs = 0,
    seedQueue = 0,
    releaseCarry = 0;
  // 試吹：trialBlowAt 聽到吹氣的時間（還沒聽到為 null）、trialPeak 試吹時最大的音量
  let trialBlowAt = null,
    trialPeak = -100;

  // 切換畫面（intro 說明頁 / game 遊戲中）
  // 說明頁本身由 xiuxingFrame 顯示和淡出，這裡只切換遊戲畫面上的提示文字和進度欄
  function show(nextMode) {
    mode = nextMode;
    $("sGame").hidden = nextMode !== "game";
    $("sidePanel").hidden = true;
    hideCountdown();
  }
  // 更新畫面上方的提示文字（內容沒變就不動 DOM）
  let lastPromptKey = "";
  function setPrompt(main, sub) {
    const key = main + "|" + sub;
    if (key === lastPromptKey) return;
    lastPromptKey = key;
    const el = $("prompt");
    el.innerHTML = "";
    el.append(main);
    if (sub) {
      const small = document.createElement("small");
      small.textContent = sub;
      el.append(small);
    }
  }
  // 全螢幕倒數：顯示目前這一步（吸氣 → 3 → 2 → 1），換了才重新播放放大淡入的動畫
  let lastCountText = "";
  function showCountdown(text) {
    const overlay = $("countdown");
    if (!overlay.classList.contains("on")) {
      overlay.classList.add("on");
      overlay.setAttribute("aria-hidden", "false");
    }
    if (text === lastCountText) return;
    lastCountText = text;
    const numberEl = $("countNum");
    numberEl.textContent = text;
    numberEl.classList.toggle("word", isNaN(Number(text))); // 「吸氣」是文字，用比較小的字級
    numberEl.classList.remove("pop");
    void numberEl.offsetWidth; // 讓瀏覽器重新計算，動畫才能再播一次
    numberEl.classList.add("pop");
  }
  // 關掉全螢幕倒數（淡出）
  function hideCountdown() {
    const overlay = $("countdown");
    overlay.classList.remove("on");
    overlay.setAttribute("aria-hidden", "true");
    lastCountText = "";
  }

  // 左側進度欄：吹了幾口（數字亮起）、一行說明
  let lastSideKey = "";
  function updateSidePanel(label, total, done, note) {
    const panel = $("sidePanel");
    if (panel.hidden) panel.hidden = false;
    const key = label + "|" + total + "|" + done + "|" + note;
    if (key !== lastSideKey) {
      lastSideKey = key;
      $("sideLabel").textContent = label;
      const count = $("sideCount");
      count.innerHTML = "";
      for (let i = 0; i < total; i++) {
        const span = document.createElement("span");
        span.textContent = String(i + 1);
        if (i < done) span.className = "on";
        count.append(span);
      }
      $("sideNote").textContent = note;
    }
  }

  // 換上新的花（舊的花淡出、新的花淡入）
  function switchFlower(kind, t) {
    if (flowerNow === kind) return;
    flowerPrev = flowerNow;
    flowerNow = kind;
    flowerSwitchAt = t;
    prevBloom = bloom;
    if (kind === "dandelion") resetSeeds(t);
  }
  // 開始遊戲：重設所有狀態並開啟鏡頭與麥克風
  function startGame() {
    initAudio();
    show("game");
    const t = now();
    phase = "mudra";
    phaseStart = t;
    level = 0;
    skipMudra = false;
    flowerNow = flowerPrev = null;
    flowerSwitchAt = -9;
    bloom = bloomTarget = 0;
    seeds = [];
    seedQueue = 0;
    airDots = [];
    mudra.since = null;
    mic.blowAbove = DEFAULT_BLOW_ABOVE_FLOOR_DB;
    mic.calibration = [];
    lastPromptKey = "";
    lastSideKey = "";
    setPrompt(MUDRA_TITLE, MUDRA_HINT);
    updateBar();
    startDevices();
  }
  // 全部完成：交給共用的結束畫面（休行成功、結束休行／查看圖鑑），並記錄到圖鑑
  // 遊戲已經結束，順便關掉鏡頭和麥克風
  function finishGame() {
    window.XiuxingFrame.complete();
    stopDevices();
  }
  // 暫停（共用的暫停鈕、Esc、打開設定視窗時）：時間停住，不讀麥克風、不推進關卡
  function pauseGame() {
    if (pausedAt === null) pausedAt = performance.now();
    keyBlow = pointerBlow = false;
  }
  // 繼續：把暫停的時間扣掉，從暫停的地方接下去
  function resumeGame() {
    if (pausedAt === null) return;
    pausedTotal += performance.now() - pausedAt;
    pausedAt = null;
  }
  // 開始某一關：先倒數 3 2 1
  function startLevel(index, t) {
    const kind = LEVELS[index].kind;
    level = index;
    phase = "count";
    phaseStart = t;
    puffs = 0;
    resetPuff();
    switchFlower(LEVELS[index].flower, t);
    if (kind !== "dandelion") bloom = bloomTarget = 0; // 從花苞開始
  }
  // 這一關完成
  function clearLevel(t) {
    phase = "clear";
    phaseStart = t;
    const titles = ["第一關完成", "第二關完成"];
    setPrompt(titles[level], level < LAST_LEVEL ? "休息一下，準備下一關" : "");
    const info = LEVELS[level];
    updateSidePanel(SIDE_LABEL, info.puffs, info.puffs, "");
  }
  // 左側進度欄的標題
  const SIDE_LABEL = "吹了幾口";

  // ================= 遊戲流程 =================
  // 依時間推進遊戲階段
  function stepGame(t, dt) {
    const since = t - phaseStart;
    if (phase === "mudra") stepMudra(t);
    else if (phase === "earphone") {
      // 手和花移到中間的這一秒偷偷量環境音，不顯示文字；只有麥克風還沒允許時才提醒
      setPrompt("", mic.ready || mic.failed ? "" : "請按「允許」開啟麥克風");
      if (since >= EARPHONE_SECONDS && (mic.ready || mic.failed)) {
        finishCalibration();
        if (mic.failed) $("msg").textContent = "麥克風沒開：按住空白鍵代替吹氣";
        if (mic.ready) {
          phase = "trial";
          phaseStart = t;
          trialBlowAt = null;
          trialPeak = -100;
        } else startLevel(0, t);
      }
    } else if (phase === "trial") stepTrial(t);
    else if (phase === "count") {
      const info = LEVELS[level];
      // 依序出現：吸氣 → 3 → 2 → 1，每個停留 COUNT_STEP_SECONDS 秒
      const stepIndex = Math.min(COUNT_STEPS.length - 1, Math.floor(since / COUNT_STEP_SECONDS));
      setPrompt("", ""); // 倒數時上方提示先清空，交給全螢幕倒數
      showCountdown(COUNT_STEPS[stepIndex]);
      updateSidePanel(SIDE_LABEL, info.puffs, 0, "一口一口輕輕吹");
      if (since >= COUNT_SECONDS) {
        phase = "play";
        phaseStart = t;
        hideCountdown();
      }
    } else if (phase === "play") {
      stepPuffLevel(t, dt);
    } else if (phase === "clear") {
      // 前兩關：停一下就進下一關；最後一關：亮片飄一會兒再出現成功卡片
      if (level < LAST_LEVEL && since >= CLEAR_SECONDS) startLevel(level + 1, t);
      else if (level === LAST_LEVEL && since >= FINAL_SECONDS) {
        phase = "done";
        phaseStart = t;
        $("sidePanel").hidden = true;
        finishGame();
      }
    }
    // 蒲公英：排隊中的種子一顆顆飄走
    releaseCarry += dt * SEED_RELEASE_RATE;
    while (releaseCarry >= 1) {
      releaseCarry -= 1;
      if (seedQueue <= 0) {
        releaseCarry = 0;
        break;
      }
      const next = nextSeed();
      if (next) releaseSeed(next);
      seedQueue = next ? seedQueue - 1 : 0;
    }
    // 蓮花的綻放程度慢慢追上目標
    bloom += (bloomTarget - bloom) * (1 - Math.exp(-dt / 0.5));
    updateBar();
  }

  // 手勢預備：擺出蓮花手、拿起耳機，手勢維持一秒
  const MUDRA_TITLE = "擺出蓮花手，拿起耳機！";
  const MUDRA_HINT = "拇指和食指輕輕捏在一起，像說明圖的手勢";
  function stepMudra(t) {
    const held = mudraHeld(t);
    let sub = MUDRA_HINT;
    if (cameraFailed) sub = "鏡頭沒開也沒關係：點一下畫面繼續";
    else if (held > 0) sub = "很好，保持住…";
    else if (mudra.handSeen) sub = "拇指和食指再靠近一點";
    setPrompt(MUDRA_TITLE, sub);
    if (held >= MUDRA_HOLD || skipMudra) {
      phase = "earphone";
      phaseStart = t;
      switchFlower(LEVELS[0].flower, t);
    }
  }

  // 試吹：請玩家對著耳機輕輕吹一下，依這次的音量決定「有在吹」的門檻
  function stepTrial(t) {
    const since = t - phaseStart;
    const testing = keyBlow || pointerBlow;
    const heard = testing || mic.dbSmooth - mic.floorDb >= TRIAL_DETECT_DB;
    if (trialBlowAt === null) {
      setPrompt(
        "對著耳機輕輕吹一下",
        since > 6 ? "耳機麥克風再靠近嘴巴一點" : "試試看，讓遊戲認識你的吹氣聲",
      );
      if (heard) {
        trialBlowAt = t;
        trialPeak = mic.dbSmooth;
      } else if (since > TRIAL_TIMEOUT) {
        // 等太久沒聽到：用預設門檻繼續，並提醒檢查麥克風
        $("msg").textContent = "沒聽到吹氣聲：請確認用的是耳機的麥克風";
        startLevel(0, t);
      }
      return;
    }
    trialPeak = Math.max(trialPeak, mic.dbSmooth);
    setPrompt("對著耳機輕輕吹一下", "聽到了，很好～");
    if (t - trialBlowAt >= TRIAL_LISTEN_SECONDS) {
      if (!testing) applyTrial(trialPeak);
      $("msg").textContent = "";
      startLevel(0, t);
    }
  }

  // 蒲公英關、蓮花關：每吹到一口，種子飄走一批／花打開一些，吹滿口數就過關
  function stepPuffLevel(t, dt) {
    const info = LEVELS[level];
    setPrompt(info.task);
    if (trackPuff(t, dt)) {
      puffs++;
      if (info.kind === "dandelion") {
        // 每一口送走一批種子，最後一口把剩下的全部送走
        const left = seedsLeft() - seedQueue;
        seedQueue += puffs >= info.puffs ? left : Math.ceil(left / (info.puffs - puffs + 1));
      } else bloomTarget = puffs / info.puffs;
      if (puffs >= info.puffs) {
        clearLevel(t);
        return;
      }
    }
    // 這一口吹太久時，在左側提醒先吸口氣
    const note = puffTooLong(t) ? "先吸一口氣，再吹下一口" : blow.blowing && puffSpent ? "吹到了～" : "一口一口輕輕吹";
    updateSidePanel(SIDE_LABEL, info.puffs, puffs, note);
  }

  // 更新底部進度條：每關平分，關卡內依吹到的口數前進
  function updateBar() {
    const info = LEVELS[level];
    let progress = 0,
      text = info.name;
    if (phase === "play") progress = (level + puffs / info.puffs) / LEVELS.length;
    else if (phase === "count") progress = level / LEVELS.length;
    else if (phase === "clear") {
      progress = (level + 1) / LEVELS.length;
      if (level === LAST_LEVEL) text = "休行成功";
    } else if (phase === "done") {
      progress = 1;
      text = "休行成功";
    } else text = "準備中";
    // 共用進度列：以 0..1 表示進度（這一關不計時，所以底部不顯示秒數）
    window.XiuxingFrame.setProgress(Math.round(progress * 200) / 200, {
      duration: 1,
      count: 0,
      goal: 1,
    });
    if ($("barText").textContent !== text) $("barText").textContent = text;
  }

  // ================= 每一幀的繪製 =================
  const canvas = $("cv"),
    ctx = canvas.getContext("2d");
  // 說明頁左側的解說動畫畫布：放進共用說明頁的動畫框 [S5]（見 XiuxingFrame.init）
  const introCanvas = document.createElement("canvas"),
    introCtx = introCanvas.getContext("2d");
  introCanvas.className = "introCanvas";
  introCanvas.setAttribute("aria-label", "蓮花手捏著蓮花，吹氣時花一開一合");
  // 原本說明頁插畫在 1920×1080 設計稿上的範圍（蓮花手、花頭和往上飄的氣流），畫到小畫布時只取這一塊
  const INTRO_REGION = { x: 130, y: 80, w: 620, h: 860 };
  // 讓畫布解析度符合實際顯示大小
  function fit(c) {
    const rect = c.getBoundingClientRect(),
      dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(rect.width * dpr),
      h = Math.round(rect.height * dpr);
    if (w && h && (c.width !== w || c.height !== h)) {
      c.width = w;
      c.height = h;
    }
  }
  let lastFrameAt = now();
  // 每一幀：清空畫面並依目前畫面繪製
  function frame() {
    const t = now(),
      dt = Math.min(0.05, t - lastFrameAt);
    lastFrameAt = t;
    fit(canvas);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height); // 背景漸層由 CSS 負責
    const k = Math.min(canvas.width / DESIGN_W, canvas.height / DESIGN_H);
    ctx.setTransform(
      k,
      0,
      0,
      k,
      (canvas.width - DESIGN_W * k) / 2,
      (canvas.height - DESIGN_H * k) / 2,
    );
    if (mode === "intro") drawIntroCanvas(t, dt);
    else if (mode === "game") {
      // 暫停時不讀麥克風、不推進關卡，畫面停在原地（dt 為 0）
      if (!isPaused()) {
        readMic(t, dt);
        stepGame(t, dt);
      }
      drawGame(t, dt);
    }
    requestAnimationFrame(frame);
  }
  // 說明頁的小畫布：把 INTRO_REGION 這一塊等比放進畫布正中間，再畫說明動畫
  function drawIntroCanvas(t, dt) {
    fit(introCanvas);
    const c = introCtx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, introCanvas.width, introCanvas.height);
    const k = Math.min(introCanvas.width / INTRO_REGION.w, introCanvas.height / INTRO_REGION.h);
    c.setTransform(
      k,
      0,
      0,
      k,
      (introCanvas.width - INTRO_REGION.w * k) / 2 - INTRO_REGION.x * k,
      (introCanvas.height - INTRO_REGION.h * k) / 2 - INTRO_REGION.y * k,
    );
    drawIntro(t, dt);
  }

  // 說明頁：三階段動畫，跟著下方的步驟文字切換（xiuxingFrame 的 onStep 通知目前第幾步）
  // 1 手擺出蓮花手：只有手，拇指和食指捏合處有一圈薄荷色光暈在呼吸
  // 2 一口一口吹氣：花莖和花苞出現，氣流一陣一陣吹向花苞，花苞跟著輕輕晃
  // 3 花會慢慢綻放：繼續一口一口吹，花瓣慢慢打開，開滿後撒亮片
  const INTRO_STEP_TIMES = [3200, 3800, 5000]; // 每一步停留毫秒數（傳給 xiuxingFrame 的 stepTimes）
  const INTRO_PINCH = [396, 412]; // 主圖座標：拇指和食指捏住花莖的地方
  const INTRO_PUFF = { on: 0.7, off: 0.55 }; // 示範吹氣的節奏：吹 0.7 秒、停 0.55 秒
  let introStep = 0,
    introStepAt = now();
  function setIntroStep(index) {
    introStep = index;
    introStepAt = now();
  }
  function drawIntro(t, dt) {
    const since = t - introStepAt;
    const puffT = since % (INTRO_PUFF.on + INTRO_PUFF.off);
    const puffing = introStep > 0 && puffT < INTRO_PUFF.on;
    // 花莖和花頭：第一步淡出、第二步起淡入
    const flowerAlpha = introStep === 0 ? 1 - ease(since / 0.4) : introStep === 1 ? ease(since / 0.6) : 1;
    // 綻放程度：第三步在約 3.6 秒內慢慢開滿
    const introBloom = introStep === 2 ? ease(since / 3.6) : 0;
    const flutter = puffing ? Math.sin(t * 9) * (introStep === 1 ? 0.03 : 0.012) : 0;
    const [headX, headY] = toScreen(INTRO_PLACE, HELD_HEAD[0], HELD_HEAD[1]);
    drawAir(introCtx, dt, headX, headY, puffing);
    drawHeld(introCtx, INTRO_PLACE, flowerAlpha, () => {
      if (flowerAlpha > 0) drawHeldLotus(introCtx, introBloom, flowerAlpha, flutter);
    });
    if (introStep === 0) drawIntroPinch(t, since);
    if (introBloom > 0.95) glitter(introCtx, t, headX, headY - 20, 380, 340, 0.5, 0.9);
  }
  // 第一步：捏合處的呼吸光暈，提示「拇指和食指捏在一起」
  function drawIntroPinch(t, since) {
    const [x, y] = toScreen(INTRO_PLACE, INTRO_PINCH[0], INTRO_PINCH[1]);
    const pulse = (Math.sin(t * 3) + 1) / 2;
    const c = introCtx;
    c.save();
    c.globalAlpha = ease(since / 0.5) * (0.45 + pulse * 0.4);
    c.strokeStyle = MINT;
    c.shadowColor = MINT;
    c.shadowBlur = 14;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, y, 22 + pulse * 8, 0, TAU);
    c.stroke();
    c.restore();
  }

  // 遊戲中主圖的位置：手勢預備時只有手放大在中間，量環境音時移到正中間並淡入花
  function gamePlace(t) {
    if (phase === "mudra") return MUDRA_PLACE;
    if (phase !== "earphone") return GAME_PLACE;
    const k = ease((t - phaseStart) / 0.9);
    return {
      x: lerp(MUDRA_PLACE.x, GAME_PLACE.x, k),
      y: lerp(MUDRA_PLACE.y, GAME_PLACE.y, k),
      s: lerp(MUDRA_PLACE.s, GAME_PLACE.s, k),
    };
  }

  // 遊戲畫面
  function drawGame(t, dt) {
    const listening = phase === "play" || phase === "count" || phase === "trial";
    const blowing = listening && blow.blowing;
    const place = gamePlace(t);
    const [headX, headY] = toScreen(GAME_PLACE, HELD_HEAD[0], HELD_HEAD[1]);
    drawAir(ctx, dt, headX, headY, blowing);
    // 花：舊的花頭淡出、新的花頭淡入；花莖兩種花共用
    const sinceSwitch = t - flowerSwitchAt;
    const prevAlpha = flowerPrev ? 1 - ease(sinceSwitch / 0.6) : 0,
      nowAlpha = flowerPrev ? ease((sinceSwitch - 0.6) / 0.6) : ease(sinceSwitch / 0.8);
    const stemAlpha = !flowerNow ? 0 : flowerPrev ? 1 : nowAlpha;
    const flutter = blowing ? Math.sin(t * 11) * 0.02 : 0;
    drawHeld(ctx, place, stemAlpha, () => {
      if (flowerPrev === "lotus") drawHeldLotus(ctx, prevBloom, prevAlpha);
      if (flowerPrev === "dandelion") drawHeldDandelion(ctx, t, prevAlpha, 0);
      if (flowerNow === "lotus") drawHeldLotus(ctx, bloom, nowAlpha, flutter);
      if (flowerNow === "dandelion") drawHeldDandelion(ctx, t, nowAlpha, blowing ? 0.6 : 0);
    });
    drawFlyingSeeds(ctx, dt);
    if (phase === "mudra") drawMudraHold(t);
    if (listening) drawSensor(t, blowing);
    // 最後一關完成：亮片飄落
    if ((phase === "clear" && level === LAST_LEVEL) || phase === "done")
      glitter(ctx, t, headX, headY, 640, 560, phase === "done" ? 1 : ease((t - phaseStart) / 0.8), 1.4);
    if (DEBUG) drawDebug();
  }

  // 手勢預備：手下方的細長進度條，手勢維持越久填得越滿
  function drawMudraHold(t) {
    const held = clamp(mudraHeld(t) / MUDRA_HOLD);
    const width = 260,
      left = 960 - width / 2,
      top = 860;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(242,242,240,.14)";
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.lineTo(left + width, top);
    ctx.stroke();
    if (held > 0) {
      ctx.strokeStyle = MINT;
      ctx.beginPath();
      ctx.moveTo(left, top);
      ctx.lineTo(left + width * held, top);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 吹氣感應燈：有感應到吹氣時亮起薄荷色，沒有時是一圈細線
  function drawSensor(t, blowing) {
    const { x, y } = SENSOR;
    ctx.save();
    if (blowing) {
      ctx.fillStyle = MINT;
      ctx.shadowColor = MINT;
      ctx.shadowBlur = 26;
      ctx.beginPath();
      ctx.arc(x, y, 30 + Math.sin(t * 8) * 2, 0, TAU);
      ctx.fill();
    } else {
      ctx.strokeStyle = "rgba(242,242,240,.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 30, 0, TAU);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `350 22px "ZevHeiTC-N Web","PingFang TC",sans-serif`;
    ctx.fillStyle = blowing ? MINT : "rgba(242,242,240,.55)";
    ctx.fillText(blowing ? "感應到吹氣" : "等待吹氣", x, y + 66);
    ctx.restore();
  }

  // 除錯：顯示麥克風數值（網址加 ?debug）
  function drawDebug() {
    ctx.save();
    ctx.font = "18px monospace";
    ctx.fillStyle = "rgba(242,242,240,.7)";
    const lines = [
      `音量 ${mic.dbSmooth.toFixed(1)} dBFS`,
      `環境 ${mic.floorDb.toFixed(1)} dBFS`,
      `吹氣門檻 ${blowLine().toFixed(1)}`,
      `吹氣中 ${blow.blowing ? "是" : "否"}`,
      `麥克風 ${micLabel || "（未知）"}`,
    ];
    lines.forEach((line, i) => ctx.fillText(line, 80, 180 + i * 26));
    ctx.restore();
  }

  // ================= 接上共用的開始／結束畫面（xiuxingFrame.js） =================
  // 說明頁的文字維持這一關原本的內容（共用 GAMES.lotus 的文案不同，所以在這裡另外傳入）
  // 結束畫面、查看圖鑑、暫停、重新開始都由共用框架處理
  window.XiuxingFrame.init({
    game: "lotus", // 圖鑑 id，不能改
    intro: {
      ...window.XiuxingFrame.GAMES.lotus,
      title: "拈花吹草", // [S7]
      intro:
        "生活忙亂，心也跟著浮躁。這關學佛祖擺出蓮花手，輕輕吹一口氣，找回心平氣和。", // [S2]
      steps: ["手擺出蓮花手，拿起耳機", "對著耳機一口一口輕輕吹氣", "花會慢慢綻放"], // [S6]
      howto: [
        "手擺出蓮花手，拿起耳機放到嘴巴前面。跟著畫面輕輕吹氣，一口一口吹，花會慢慢綻放。一口氣不用吹太久，輕輕吹一下就好！兩關都完成，就算休行成功。",
      ], // [S8]
      cam: "需要開啟鏡頭和麥克風：請按「允許」開啟鏡頭和麥克風", // [S9]
      stepTimes: INTRO_STEP_TIMES,
      visual: introCanvas, // [S5] 三階段示範動畫（drawIntro 畫在這張畫布上，跟著步驟切換）
    },
    onStep: setIntroStep,
    onStart: startGame,
    onPause: pauseGame,
    onResume: resumeGame,
  });


  // 測試輸入：手勢預備時點一下畫面＝跳過手勢；遊戲中按住滑鼠＝吹氣
  $("stage").addEventListener("pointerdown", (e) => {
    if (mode !== "game" || isPaused() || e.target.closest("button")) return;
    if (phase === "mudra") skipMudra = true;
    else pointerBlow = true;
  });
  window.addEventListener("pointerup", () => (pointerBlow = false));
  window.addEventListener("pointercancel", () => (pointerBlow = false));
  // 測試輸入：按住空白鍵＝吹氣
  window.addEventListener("keydown", (e) => {
    // 按鈕上的空白鍵、暫停／設定視窗打開時不攔截
    if (e.code !== "Space" || document.activeElement.tagName === "BUTTON" || document.querySelector("dialog[open]")) return;
    e.preventDefault();
    if (mode === "game" && phase === "mudra" && !e.repeat) skipMudra = true;
    keyBlow = true;
  });
  window.addEventListener("keyup", (e) => {
    if (e.code === "Space") keyBlow = false;
  });
  // 提供給除錯用的介面
  window.__blow = {
    state: () => ({ mode, phase, level, puffs, bloom, blowing: blow.blowing, mic: { floorDb: mic.floorDb, db: mic.dbSmooth, line: blowLine() } }),
    startGame,
    sprites,
  };
  requestAnimationFrame(frame);

  // ================= 鏡頭與麥克風 =================
  let micLabel = ""; // 目前使用的麥克風名稱
  let cameraFailed = false, // 鏡頭開不了（沒有鏡頭或不允許）時，點一下畫面就能繼續
    devicesStarting = false,
    cameraOn = false,
    devicesStopped = false; // 已經結束：不再偵測
  const openStreams = []; // 開啟過的鏡頭、麥克風串流（結束時一起關掉）
  // 遊戲結束時關掉鏡頭和麥克風、停止偵測迴圈
  function stopDevices() {
    devicesStopped = true;
    if (navigator.mediaDevices && navigator.mediaDevices.removeEventListener) {
      navigator.mediaDevices.removeEventListener("devicechange", handleDeviceChange);
    }
    openStreams.forEach((stream) => stream.getTracks().forEach((track) => track.stop()));
    openStreams.length = 0;
    mic.ready = false;
    $("camDot").classList.remove("seen");
    $("micDot").classList.remove("seen");
    $("camText").textContent = "鏡頭已關閉";
    $("micText").textContent = "麥克風已關閉";
  }
  // 要求鏡頭和麥克風權限：先一起要，失敗再分開要（只有其中一個能用也可以玩）
  async function requestStream(constraints) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      openStreams.push(stream); // 記下來，結束時才關得掉
      if (devicesStopped) stopDevices(); // 權限視窗還開著時遊戲就結束了
      return stream;
    } catch (err) {
      console.warn("無法開啟", constraints, err);
      return null;
    }
  }
  const VIDEO_OPTIONS = { width: 640, height: 480, facingMode: "user" };
  // 關掉瀏覽器的回音消除、降噪、自動增益，吹氣的聲音才不會被濾掉
  const AUDIO_OPTIONS = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
  async function startDevices() {
    if (devicesStarting || (cameraOn && mic.ready)) return;
    devicesStarting = true;
    const msg = $("msg");
    msg.textContent = "請按「允許」開啟鏡頭和麥克風";
    let stream = await requestStream({ video: VIDEO_OPTIONS, audio: AUDIO_OPTIONS });
    if (!stream) {
      const videoStream = await requestStream({ video: VIDEO_OPTIONS });
      const audioStream = await requestStream({ audio: AUDIO_OPTIONS });
      stream = new MediaStream([
        ...(videoStream ? videoStream.getVideoTracks() : []),
        ...(audioStream ? audioStream.getAudioTracks() : []),
      ]);
    }
    let audioTracks = stream.getAudioTracks();
    const videoTracks = stream.getVideoTracks();
    // 系統預設的麥克風不是耳機時，自動換成耳機的麥克風
    if (audioTracks.length && !mic.ready) audioTracks = await preferEarphoneMic(audioTracks);
    if (audioTracks.length && !mic.ready) startMic(new MediaStream(audioTracks));
    else if (!audioTracks.length) {
      mic.failed = true;
      $("micText").textContent = "麥克風未開啟";
    }
    if (videoTracks.length && !cameraOn) await startCamera(new MediaStream(videoTracks));
    else if (!videoTracks.length) {
      cameraFailed = true;
      $("camText").textContent = "鏡頭未開啟";
    }
    msg.textContent =
      cameraFailed && mic.failed
        ? "鏡頭和麥克風都沒開：請按「允許」後重新整理"
        : cameraFailed
          ? "鏡頭沒開：點一下畫面繼續"
          : mic.failed
            ? "麥克風沒開：按住空白鍵代替吹氣"
            : "";
    devicesStarting = false;
  }

  // 名稱看起來像耳機的麥克風（AirPods、藍牙耳機、有線耳麥、Mac 接耳機孔的「外接麥克風」…）
  const EARPHONE_NAME =
    /airpods|beats|buds|headset|headphone|earphone|earbud|hands-free|handsfree|bluetooth|external|外接|耳機|耳机|耳麦|耳麥|藍牙|蓝牙/i;
  // 電腦內建、鏡頭、手機接力的麥克風：有其他選擇時不用
  const BUILTIN_NAME =
    /built-?in|internal|macbook|imac|內建|内建|facetime|webcam|camera|攝影機|相機|iphone|ipad|microphone array|麥克風陣列|麦克风阵列/i;
  // 虛擬音訊裝置（會議軟體、錄音工具）：收不到真的吹氣聲，永遠不選
  const VIRTUAL_NAME = /virtual|teams|zoom|blackhole|loopback|soundflower|camo|obs|krisp|虛擬|虚拟/i;
  // Chrome 的 default／communications 只是「指向某支麥克風」的別名，不算一支真的裝置
  const isAliasDevice = (device) => device.deviceId === "default" || device.deviceId === "communications";

  // 從接著的麥克風裡挑最適合的：耳機 > 其他外接麥克風 > 內建；回傳 null 表示維持現在這支
  async function pickPreferredMic(currentLabel) {
    if (EARPHONE_NAME.test(currentLabel) && !BUILTIN_NAME.test(currentLabel)) return null;
    const inputs = (await navigator.mediaDevices.enumerateDevices()).filter(
      (device) =>
        device.kind === "audioinput" && !isAliasDevice(device) && device.label && !VIRTUAL_NAME.test(device.label),
    );
    const earphone = inputs.find((device) => EARPHONE_NAME.test(device.label) && !BUILTIN_NAME.test(device.label));
    if (earphone) return earphone.label === currentLabel ? null : earphone;
    // 沒有認得出的耳機，但現在用的是內建麥克風：改用其他外接的（例如名稱是品牌型號的藍牙耳機）
    if (!BUILTIN_NAME.test(currentLabel)) return null;
    const external = inputs.find((device) => !BUILTIN_NAME.test(device.label));
    return external && external.label !== currentLabel ? external : null;
  }

  // 目前的麥克風不是耳機、但有接著耳機時，改用耳機的麥克風；換不成功就沿用原本的
  async function preferEarphoneMic(audioTracks) {
    try {
      const target = await pickPreferredMic(audioTracks[0].label || "");
      if (!target) return audioTracks;
      const earphoneStream = await requestStream({ audio: { ...AUDIO_OPTIONS, deviceId: { exact: target.deviceId } } });
      if (!earphoneStream) return audioTracks;
      audioTracks.forEach((track) => track.stop()); // 關掉原本的麥克風
      return earphoneStream.getAudioTracks();
    } catch (err) {
      console.warn("找耳機麥克風失敗", err);
      return audioTracks;
    }
  }

  // 遊戲中才接上（或拔掉）耳機：接上就換成耳機麥克風；正在用的麥克風被拔掉就換回系統預設
  let micSwitching = false;
  async function handleDeviceChange() {
    if (devicesStopped || micSwitching || !mic.ready || !mic.stream) return;
    micSwitching = true;
    try {
      const currentTrack = mic.stream.getAudioTracks()[0];
      const currentEnded = !currentTrack || currentTrack.readyState === "ended";
      const target = await pickPreferredMic(currentEnded ? "" : currentTrack.label || "");
      if (!target && !currentEnded) return;
      const audio = target ? { ...AUDIO_OPTIONS, deviceId: { exact: target.deviceId } } : AUDIO_OPTIONS;
      const newStream = await requestStream({ audio });
      if (!newStream || devicesStopped) return;
      mic.stream.getTracks().forEach((track) => track.stop());
      startMic(newStream);
    } catch (err) {
      console.warn("切換麥克風失敗", err);
    } finally {
      micSwitching = false;
    }
  }
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
    navigator.mediaDevices.addEventListener("devicechange", handleDeviceChange);
  }

  // 開啟麥克風分析：只分析、不播放出來（換麥克風時會重新接上）
  function startMic(stream) {
    initAudio();
    if (!audioCtx) {
      mic.failed = true;
      return;
    }
    if (mic.source) mic.source.disconnect(); // 換麥克風：先拔掉舊的
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 2048;
    source.connect(analyser);
    mic.stream = stream;
    mic.source = source;
    mic.analyser = analyser;
    mic.timeData = new Float32Array(analyser.fftSize);
    mic.ready = true;
    mic.failed = false;
    // 頁尾顯示目前用的是哪一支麥克風（耳機沒被選到時一看就知道）
    const track = stream.getAudioTracks()[0];
    micLabel = track && track.label ? track.label.replace(/\s*\(.*\)\s*$/, "") : "";
    $("micText").textContent = micLabel
      ? "麥克風：" + (micLabel.length > 16 ? micLabel.slice(0, 16) + "…" : micLabel)
      : "麥克風已開啟";
    $("micText").title = micLabel;
    $("micDot").classList.add("seen");
  }

  // 開啟鏡頭並載入 MediaPipe 手部偵測，持續判斷蓮花手勢
  async function startCamera(stream) {
    try {
      const video = $("video");
      video.srcObject = stream;
      await video.play();
      $("msg").textContent = "休息一下，馬上就好";
      const vision =
        await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14");
      const fileset = await vision.FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm",
      );
      const landmarker = await vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        },
        runningMode: "VIDEO",
        numHands: 2,
        // 調低信心門檻（預設 0.5）：手在畫面邊緣、比較小或光線暗時也偵測得到
        minHandDetectionConfidence: 0.3,
        minHandPresenceConfidence: 0.3,
        minTrackingConfidence: 0.3,
      });
      cameraOn = true;
      $("camText").textContent = "鏡頭已開啟";
      let lastVideoTime = -1;
      const loop = () => {
        if (devicesStopped) return; // 遊戲結束後停止偵測迴圈
        if (video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;
          const result = landmarker.detectForVideo(video, performance.now());
          const hands = result.landmarks || [];
          const t = now();
          mudra.handSeen = hands.length > 0;
          $("camDot").classList.toggle("seen", mudra.handSeen);
          // 任一隻手擺出蓮花手勢就算；短暫偵測不到（0.6 秒內）不會重新計時
          if (hands.some(isLotusMudra)) {
            if (mudra.since === null) mudra.since = t;
            mudra.lastSeen = t;
          } else if (t - mudra.lastSeen > 0.6) mudra.since = null;
        }
        requestAnimationFrame(loop);
      };
      loop();
    } catch (err) {
      cameraFailed = true;
      $("camText").textContent = "鏡頭未開啟";
      console.error(err);
    }
  }
})();
