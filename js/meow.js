/* =========================================================
   喵手回春（招財手腕）：主程式  meow.html / css/meow.css / img/meow/
   - 用 canvas 畫招財貓（img/meow/meowGlow.svg，依圖層拆成尾巴、身體、左右手）、荷葉節奏圈與金幣（招到一下掉一枚）
   - 用 MediaPipe 手部偵測（CDN 載入）判斷手腕前後動作
   - 流程：說明頁 → 招財貓出現（等鏡頭準備好）→ 練習回合 → 節奏遊戲（第一、二關招財貓揮一小節、玩家回一小節；第三關輪流協奏；每關換手）→ 休行成功
   - 說明頁、暫停／設定視窗、結束畫面、圖鑑都交給共用的 xiuxingFrame.js（遊戲 id：cat）
     說明頁的文字在檔案最下面的 XiuxingFrame.init()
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
  // 五種粉彩主色
  const PASTELS = ["#ECC8D6", "#EDE0B4", "#C3E3DF", "#C6D8EA", "#CFC6E6"];
  // clamp 限制在 0..1；ease 平滑曲線
  const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const ease = (t) => {
    t = clamp(t);
    return t * t * (3 - 2 * t);
  };
  const easeOut = (t) => {
    t = clamp(t);
    return 1 - Math.pow(1 - t, 3);
  };
  // 固定種子的亂數，讓每次畫面一致
  let seed = 17;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // 目前時間（秒）：暫停時時間停在暫停的那一刻，繼續後扣掉暫停的長度，
  // 整首歌的節拍、判定時間都跟著一起停，不用另外處理
  let pausedAt = null,
    pausedTotal = 0;
  const now = () => ((pausedAt ?? performance.now()) - pausedTotal) / 1000;
  const isPaused = () => pausedAt !== null;

  // ================= 圖片：讀入 SVG，依圖層拆開後預先繪製成點陣圖 =================
  // 招財貓只有一張圖 img/meow/meowGlow.svg，裡面的圖層有名字（尾巴、右手、左手…），
  // 讀進來後拆成「尾巴、身體、右手、左手」四塊分別預先繪製，左右手才能各自招手
  // SVG 內有光暈與顆粒濾鏡，每幀直接畫太耗效能，所以載入後先畫到離屏畫布上
  // 注意：要用 Live Server 開啟（直接雙擊 html 檔時瀏覽器不允許讀取 SVG 檔內容）
  const CAT_SRC = "img/meow/meowGlow.svg";
  const CAT_PAD = 40; // 原圖 viewBox 剛好貼齊圖形，外光暈會被切掉，所以四周各多留一些
  const CAT_SCALE = 1.28; // 貓咪 SVG 單位 → 設計稿單位（和舊圖在畫面上一樣大）
  const CAT_CENTER = [196, 196]; // 貓咪的中心點（SVG 單位，以頭為準，尾巴不算）
  // 各部位的圖層名稱（SVG 裡 g 的 id）
  const TAIL_IDS = ["尾巴"];
  const PAW_IDS = {
    right: ["右手-掌", "右手", "右手-小片", "右手-2"], // 畫面右邊那隻手（對應你的右手）
    left: ["左手-掌", "左手", "左手-小片", "左手-2"], // 畫面左邊那隻手（對應你的左手）
  };
  const HAT_ID = "頭頂深色帽"; // 頭頂的深色半圓帽：整隻貓只有這裡會變色
  // 招手時的支點：手肘（手臂最下面）；尾巴的支點：接在身體上的位置
  const PAW_PIVOT = { right: [258, 298], left: [132, 298] };
  const TAIL_PIVOT = [115, 305];
  // 每一塊要保留的範圍（SVG 單位，含光暈）
  const PART_REGION = {
    body: { x: -CAT_PAD, y: -CAT_PAD, w: 335.31 + CAT_PAD * 2, h: 375.11 + CAT_PAD * 2 },
    tail: { x: -35, y: 195, w: 180, h: 170 },
    right: { x: 200, y: 190, w: 110, h: 140 },
    left: { x: 82, y: 190, w: 110, h: 140 },
  };
  const sprites = {}; // 預先繪製好的部位：{ canvas, region }
  let hatPath = null; // 帽子的形狀（從 SVG 讀出來）

  // 從整張 SVG 刪掉 removeIds 裡的圖層（keepOnly 為 true 時反過來：只留下這些圖層），畫成點陣圖
  function renderCatPart(svgRoot, ids, keepOnly, region, scale) {
    const root = svgRoot.cloneNode(true);
    const named = [...root.querySelectorAll("g[data-name][filter]")]; // 有名字的圖層（外層的整體濾鏡不算）
    for (const element of named) {
      const listed = ids.includes(element.id);
      if (listed !== keepOnly) element.remove();
    }
    const view = PART_REGION.body;
    root.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`);
    root.setAttribute("width", view.w);
    root.setAttribute("height", view.h);
    const blob = new Blob([new XMLSerializer().serializeToString(root)], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(region.w * scale);
        canvas.height = Math.ceil(region.h * scale);
        canvas
          .getContext("2d")
          .drawImage(image, (view.x - region.x) * scale, (view.y - region.y) * scale, view.w * scale, view.h * scale);
        URL.revokeObjectURL(url);
        resolve({ canvas, region });
      };
      image.onerror = reject;
      image.src = url;
    });
  }
  // 載入招財貓並拆成四塊
  async function loadCat() {
    try {
      const text = await (await fetch(CAT_SRC)).text();
      const svg = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
      const hat = svg.querySelector(`[id="${HAT_ID}"] path`);
      if (hat) hatPath = new Path2D(hat.getAttribute("d"));
      const movable = [...TAIL_IDS, ...PAW_IDS.right, ...PAW_IDS.left];
      await Promise.all([
        renderCatPart(svg, movable, false, PART_REGION.body, 2).then((s) => (sprites.body = s)),
        renderCatPart(svg, TAIL_IDS, true, PART_REGION.tail, 2).then((s) => (sprites.tail = s)),
        renderCatPart(svg, PAW_IDS.right, true, PART_REGION.right, 2).then((s) => (sprites.right = s)),
        renderCatPart(svg, PAW_IDS.left, true, PART_REGION.left, 2).then((s) => (sprites.left = s)),
      ]);
    } catch (err) {
      console.error("招財貓圖片載入失敗：請用 Live Server 開啟網頁（直接開啟檔案無法讀取 SVG）", err);
    }
  }
  loadCat();

  // ================= 說明頁第一步：人物學招財貓舉手（img/meow/meowPose.svg） =================
  // 拆成「身體（含頭、胸前的手）」和「舉起的手」兩塊，舉起的手以手肘為軸抬起、招手
  const POSE_SRC = "img/meow/meowPose.svg";
  const POSE_PAD = 40; // 外光暈留白
  const POSE_ARM_IDS = ["左手舉起", "前臂內側線"];
  const POSE_ELBOW = [70, 395]; // 舉起那隻手的手肘（SVG 單位）
  const POSE_REGION = { x: -POSE_PAD, y: -POSE_PAD, w: 455.86 + POSE_PAD * 2, h: 596.31 + POSE_PAD * 2 };
  const poseSprites = {};
  function renderPosePart(svgRoot, armOnly) {
    const root = svgRoot.cloneNode(true);
    for (const element of [...root.querySelectorAll("g[data-name][filter]")])
      if (POSE_ARM_IDS.includes(element.id) !== armOnly) element.remove();
    const view = POSE_REGION;
    root.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`);
    root.setAttribute("width", view.w);
    root.setAttribute("height", view.h);
    const blob = new Blob([new XMLSerializer().serializeToString(root)], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(view.w * 2);
        canvas.height = Math.ceil(view.h * 2);
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas);
      };
      image.onerror = reject;
      image.src = url;
    });
  }
  async function loadPose() {
    try {
      const text = await (await fetch(POSE_SRC)).text();
      const svg = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
      [poseSprites.body, poseSprites.arm] = await Promise.all([renderPosePart(svg, false), renderPosePart(svg, true)]);
      if (introStep === 0) introStepAt = now(); // 圖載好才從頭播第一步的舉手動畫
    } catch (err) {
      console.error("人物圖片載入失敗：請用 Live Server 開啟網頁（直接開啟檔案無法讀取 SVG）", err);
    }
  }
  loadPose();

  // ================= 繪圖：招財貓 =================
  // 畫貓的一塊；arm 為招手彎曲程度 0..1（只影響手）、tail 為尾巴擺動角度（只影響尾巴）
  function drawCatPart(c, name, alpha, arm = 0, tail = 0) {
    const sprite = sprites[name];
    if (!sprite || alpha <= 0) return;
    const { region } = sprite;
    c.save();
    c.globalAlpha = alpha;
    if (PAW_PIVOT[name] && arm > 0) {
      // 往前招手：手以手肘為軸朝觀看者彎折（稍微壓縮並往下沉）
      const [px, py] = PAW_PIVOT[name];
      c.translate(px, py);
      c.translate(0, 8 * arm);
      c.scale(1 + 0.05 * arm, 1 - 0.36 * arm);
      c.translate(-px, -py);
    }
    if (name === "tail" && tail) {
      // 搖尾巴：以尾巴根部為支點轉動
      c.translate(TAIL_PIVOT[0], TAIL_PIVOT[1]);
      c.rotate(tail);
      c.translate(-TAIL_PIVOT[0], -TAIL_PIVOT[1]);
    }
    c.drawImage(sprite.canvas, region.x, region.y, region.w, region.h);
    c.restore();
  }
  // 在 (cx,cy) 以縮放 s 畫出招財貓
  // state：{arm 招手程度, hand 哪一隻手在招（right / left，換手時直接換另一隻手招）, alpha 透明度,
  //         tail 尾巴擺動角度, tilt 歪頭角度, hatColor 帽子顏色, hatAlpha 帽子上色程度 0..1}
  const CAT_BALANCE = 16; // 貓尾巴那一側比較重，整隻貓往另一側挪一點讓重心平衡
  const TAIL_SWING = 0.22, // 跟著節拍搖尾巴的最大角度（弧度，約 12 度）
    TAIL_IDLE = 0.1, // 沒有節拍時慢慢搖的角度
    TAIL_IDLE_PERIOD = 2.4; // 沒有節拍時搖一個來回的秒數
  // 尾巴的擺動角度：蓮葉上的播放點在走時，每一拍擺向一邊（跟著節拍左右搖）；其他時候慢慢輕輕地搖
  function tailSwing(t, lane) {
    if (lane && t >= lane.start && t < lane.end) return TAIL_SWING * Math.sin(Math.PI * ((t - lane.start) / lane.beat));
    return TAIL_IDLE * Math.sin((t / TAIL_IDLE_PERIOD) * TAU);
  }
  function drawCat(c, cx, cy, s, state) {
    const alpha = state.alpha ?? 1,
      arm = state.arm || 0,
      hand = state.hand || "right";
    c.save();
    c.translate(cx, cy);
    if (state.tilt) c.rotate(state.tilt);
    c.scale(s * CAT_SCALE, s * CAT_SCALE);
    c.translate(-CAT_CENTER[0], -CAT_CENTER[1]);
    c.imageSmoothingQuality = "high";
    drawCatPart(c, "tail", alpha, 0, state.tail || 0); // 尾巴在身體後面
    drawCatPart(c, "body", alpha);
    if (hatPath && state.hatColor && state.hatAlpha > 0) {
      // 用純色蓋在原本的深色帽上，帶一點柔光
      c.save();
      c.globalAlpha = alpha * clamp(state.hatAlpha);
      c.fillStyle = state.hatColor;
      c.shadowColor = state.hatColor;
      c.shadowBlur = 10;
      c.fill(hatPath);
      c.restore();
    }
    // 兩隻手都舉著，只有目前那一隻手在招
    drawCatPart(c, "left", alpha, hand === "left" ? arm : 0);
    drawCatPart(c, "right", alpha, hand === "right" ? arm : 0);
    c.restore();
  }
  // 一次招手：快速往前彎，再慢慢回來（dt 為距離招手開始的秒數）
  function wave(dt) {
    if (dt < 0 || dt > 0.62) return 0;
    return dt < 0.16 ? ease(dt / 0.16) : 1 - ease((dt - 0.16) / 0.46);
  }

  // ================= 繪圖：亮片與拉門 =================
  // 招財貓周圍緩緩飄落的白色亮片：會閃爍的四角星光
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
  // ================= 財富：招到一下掉一枚錢，從畫面上方掉到蓮葉的左右兩側 =================
  const COIN_COLOR = "#EDE0B4"; // 金幣只用一種顏色，面額用大小區分
  const COIN_THICK = 9; // 疊起來時每枚的厚度
  // 面額：快拍掉小錢、一般的拍子掉中錢（radius 半徑、value 加多少財運）
  const COIN_TYPES = {
    small: { radius: 18, value: 1 },
    medium: { radius: 26, value: 2 },
  };
  // 是否把金幣疊起來：true 疊在地上；false 掉到地上後就淡出消失（覺得太亂時改成 false）
  const COIN_STACKING = true;
  // 蓮葉左右各四疊；weight 越大那一疊長得越高（左右刻意不對稱，看起來高低錯落）
  const COIN_STACKS = [
    { x: 1322, weight: 0.7 },
    { x: 1388, weight: 1 },
    { x: 1454, weight: 0.75 },
    { x: 1520, weight: 0.4 }, // 右邊
    { x: 598, weight: 0.6 },
    { x: 532, weight: 1 },
    { x: 466, weight: 0.8 },
    { x: 400, weight: 0.35 }, // 左邊
  ];
  const COIN_FLOOR = 880; // 地面高度
  const COIN_START_Y = 120; // 從導覽列下方開始掉（淡入）
  const COIN_GRAVITY = 1500;
  let coins = []; // 每枚錢：{ start 開始掉落的時間, index 第幾枚, type 面額 }
  // 掉一枚錢，回傳這枚的面額（加到財運）
  function dropCoin(type = "medium") {
    coins.push({ start: now(), index: coins.length, type });
    return COIN_TYPES[type].value;
  }
  // 預先算好每一枚金幣落在哪裡：單數放右邊、雙數放左邊，
  // 每次放到「目前高度 ÷ weight」最小的那一疊，讓各疊依比例慢慢長高
  function buildCoinSlots(total) {
    const heights = COIN_STACKS.map(() => 0),
      slots = [];
    for (let i = 0; i < total; i++) {
      const side = i % 2 === 0 ? [0, 1, 2, 3] : [4, 5, 6, 7];
      let best = side[0];
      for (const k of side)
        if (heights[k] / COIN_STACKS[k].weight < heights[best] / COIN_STACKS[best].weight) best = k;
      const jitter = (((i * 37) % 5) - 2) * 1.2; // 每枚稍微左右偏一點，不會太整齊
      const height = COIN_STACKING ? heights[best] : 0;
      slots.push({ x: COIN_STACKS[best].x + jitter, y: COIN_FLOOR - height * COIN_THICK });
      heights[best]++;
    }
    return slots;
  }
  const COIN_SLOTS = buildCoinSlots(80);
  // 第 index 枚金幣疊好時的位置
  function coinSlot(index) {
    return COIN_SLOTS[index % COIN_SLOTS.length];
  }
  // 正面的錢（掉落中，左右翻轉）：一個色塊，中間方孔
  function drawCoinFace(c, x, y, flip, type) {
    const { radius } = COIN_TYPES[type];
    const hole = radius * 0.27;
    c.save();
    c.translate(x, y);
    c.scale(flip, 1);
    c.fillStyle = COIN_COLOR;
    c.beginPath();
    c.arc(0, 0, radius, 0, TAU);
    c.rect(-hole, -hole, hole * 2, hole * 2);
    c.fill("evenodd");
    c.restore();
  }
  // 疊好的錢（側面）：一枚就是一個圓角色塊，寬度跟著面額
  function drawCoinSlab(c, x, y, type) {
    const { radius } = COIN_TYPES[type];
    c.fillStyle = COIN_COLOR;
    c.beginPath();
    c.roundRect(x - radius, y - COIN_THICK + 1.5, radius * 2, COIN_THICK - 3, 3);
    c.fill();
  }
  // 畫所有金幣：掉落中是正面（左右翻轉），落地後疊成側面；不堆疊時落地後淡出
  function drawCoins(c, t) {
    coins = coins.filter((coin) => COIN_STACKING || t - coin.start < 3);
    for (const coin of coins) {
      const slot = coinSlot(coin.index),
        k = t - coin.start;
      const fallY = COIN_START_Y + 0.5 * COIN_GRAVITY * k * k;
      if (fallY < slot.y) {
        c.save();
        c.globalAlpha = ease(k / 0.2); // 一開始淡入
        drawCoinFace(c, slot.x, fallY, Math.max(0.2, Math.abs(Math.cos(k * 7))), coin.type);
        c.restore();
      } else if (COIN_STACKING) {
        drawCoinSlab(c, slot.x, slot.y, coin.type);
      } else {
        // 不堆疊：落地後停一下再淡出
        const landedAt = Math.sqrt((2 * (slot.y - COIN_START_Y)) / COIN_GRAVITY);
        c.save();
        c.globalAlpha = 1 - ease((k - landedAt - 0.3) / 0.6);
        drawCoinSlab(c, slot.x, slot.y, coin.type);
        c.restore();
      }
    }
  }

  // ================= 音效（第一次點擊後才啟動） =================
  // 音量由共用的設定視窗「音效」滑桿控制：所有聲音都接到 XiuxingFrame.effectOutput()
  let audioCtx = null;
  // 音效的輸出端（經過共用音量控制後才到喇叭）
  const effectOut = () => window.XiuxingFrame.effectOutput(audioCtx);
  // 建立或喚醒音訊環境
  function initAudio() {
    try {
      audioCtx =
        audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) {
      audioCtx = null;
    }
  }
  // 播放單音：freq 頻率、dur 長度、type 波形、vol 音量、delay 延遲
  function tone(freq, dur, type = "sine", vol = 0.12, delay = 0) {
    if (!audioCtx) return;
    const t = audioCtx.currentTime + delay,
      osc = audioCtx.createOscillator(),
      gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(effectOut());
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }
  // 木魚聲：一小段帶通濾波的雜音加上短促的木頭共鳴
  function woodBlock(freq, vol) {
    if (!audioCtx) return;
    const t = audioCtx.currentTime,
      length = Math.floor(audioCtx.sampleRate * 0.05);
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate),
      data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++)
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 4);
    const source = audioCtx.createBufferSource(),
      filter = audioCtx.createBiquadFilter(),
      gain = audioCtx.createGain();
    source.buffer = buffer;
    filter.type = "bandpass";
    filter.frequency.value = freq;
    filter.Q.value = 6;
    gain.gain.value = vol * 4;
    source.connect(filter).connect(gain).connect(effectOut());
    source.start(t);
    tone(freq, 0.09, "sine", vol);
  }
  // 磬（頌缽）聲：基音加上不和諧的泛音，長長地餘韻
  function singingBowl(freq, vol) {
    tone(freq, 3.2, "sine", vol);
    tone(freq * 2.76, 2.2, "sine", vol * 0.35);
    tone(freq * 5.4, 1.2, "sine", vol * 0.12);
  }
  // ---- 背景節拍：每拍一聲輕輕的木魚、每小節第一拍加一聲低低的鼓；每一句開頭敲一聲磬 ----
  // 低鼓：音高很快往下掉的低音（像大鼓的「咚」）
  function lowDrum(vol = 0.14) {
    if (!audioCtx) return;
    const t = audioCtx.currentTime,
      osc = audioCtx.createOscillator(),
      gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.22);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    osc.connect(gain).connect(effectOut());
    osc.start(t);
    osc.stop(t + 0.36);
  }
  const beatSound = (isDownbeat) => {
    woodBlock(isDownbeat ? 620 : 820, isDownbeat ? 0.05 : 0.03);
    if (isDownbeat) lowDrum();
  };
  const phraseSound = () => singingBowl(220, 0.05);
  // ---- 五聲音階：每一拍用不同音高（宮商角徵羽），對應五個粉彩色（PASTELS 的順序） ----
  const CALL_PITCHES = [1047, 1175, 1319, 1568, 1760];
  // 招財貓招手：那一拍的音高（風鈴聲）
  const catCallSound = (pitch) => {
    tone(CALL_PITCHES[pitch % 5], 0.9, "sine", 0.05);
    tone(CALL_PITCHES[pitch % 5] * 2.76, 0.4, "sine", 0.01);
  };
  // 你招對了：回應同一個音高，再疊上一層高八度的音（剛好時再多一點清亮的泛音）
  const hitSound = (pitch, perfect) => {
    const f = CALL_PITCHES[pitch % 5];
    tone(f, 0.7, "sine", 0.045);
    tone(f * 2, 0.45, "sine", perfect ? 0.03 : 0.018);
    if (perfect) tone(f * 2.76, 0.3, "sine", 0.012);
  };
  const missSound = () => tone(196, 0.3, "sine", 0.06);
  const bell = () => singingBowl(330, 0.06);

  // ================= 節奏設定 =================
  // 鏡頭偵測的延遲補償（秒）；鍵盤／點擊測試不補償
  const CAMERA_LATENCY = 0.1;
  // 判定範圍（秒）：寬鬆設定，重點是跟上節奏（節奏變豐富了，但判定寬度維持不變）
  const WINDOW_PERFECT = 0.15,
    WINDOW_GOOD = 0.3;
  // 兩次動作至少間隔幾秒（避免一次動作被算兩次）
  const MOTION_GAP = 0.22;
  // ---- 節奏型態庫 ----
  // beats：一小節 4 拍裡第幾拍出手（0.5 是半拍）
  // duets：協奏，兩小節 8 拍裡招財貓（cat）和你（you）輪流揮（每次隨機用其中一種）
  const RHYTHMS = {
    slowSlowSlow: { name: "慢慢慢", beats: [0, 1, 2] }, // 均勻的三下
    slowSlowRestSlow: { name: "慢慢停慢", beats: [0, 1, 3] }, // 中間空一拍
    slowSlowQuickQuick: { name: "慢慢快快", beats: [0, 1, 2, 2.5] },
    quickQuickSlowSlow: { name: "快快慢慢", beats: [0, 0.5, 1, 2] },
    quickQuickSlowQuick: { name: "快快慢快", beats: [0, 0.5, 1, 2.5] }, // 慢的那一下拉長半拍，最後一下落在半拍上
    duet: {
      name: "協奏",
      duets: [
        { cat: [0, 1, 4, 5], you: [2, 3, 6, 7] }, // 貓兩下、你兩下
        { cat: [0, 2, 4, 6], you: [1, 3, 5, 7] }, // 貓一下、你一下
      ],
    },
  };
  // 三個關卡：bpm 速度、hand 這關建議用哪隻手（只是提醒，不影響得分）、rhythms 這關的節奏型態（每回合隨機抽一種）
  const LEVELS = [
    { name: "第一關", bpm: 76, hand: "右手", rhythms: ["slowSlowSlow", "slowSlowRestSlow"] },
    { name: "第二關", bpm: 80, hand: "左手", rhythms: ["slowSlowQuickQuick", "quickQuickSlowSlow"] },
    {
      name: "第三關",
      bpm: 76,
      hand: "右手",
      rhythms: ["quickQuickSlowQuick", "duet"],
      hint: "有快有慢，還要和招財貓輪流揮！",
    },
  ];
  // 每關幾個回合（每回合：招財貓揮一小節、你回一小節；協奏是兩小節輪流）
  const ROUNDS_PER_LEVEL = 3;
  // 換手段落的長度（小節），放在每次建議用手改變的時候
  const SWAP_BARS = 2;
  // 練習回合：用第一關的速度，招財貓揮三下、你跟著揮三下（不計分）
  const PRACTICE_RHYTHM = "slowSlowSlow",
    PRACTICE_PASS = 2,
    PRACTICE_MAX_TRIES = 2;
  // 招財貓與你的顏色：貓是暖金色、你是薄荷色（時間軸、手的提示都用同一套顏色）；招對之後換成那一拍音高的粉彩色
  const NOTE_BG = "#141517", // 和背景中央接近的深灰（拍子圓圈的底色）
    CAT_COLOR = "#EDE0B4",
    PLAYER_COLOR = "#BFE5DF";

  // 這一關各回合要用的節奏型：每一種都會出現，而且不會連續兩回合一樣
  function pickRhythms(names, rounds) {
    const order = names.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    while (order.length < rounds) {
      const last = order[order.length - 1];
      const choices = names.filter((name) => name !== last);
      order.push(choices[Math.floor(Math.random() * choices.length)]);
    }
    return order.slice(0, rounds);
  }
  // 把一組出手的拍子整理好：at 第幾拍、pitch 第幾個音、coin 掉哪一種錢
  // 前後只隔半拍的是「快」，掉小面額；一般的拍子掉中面額
  function shapeBeats(beats) {
    const list = beats.map((at) => ({ at })).sort((a, b) => a.at - b.at);
    return list.map((n, i) => {
      const prev = list[i - 1],
        next = list[i + 1];
      const quick = (next && next.at - n.at <= 0.5) || (prev && n.at - prev.at <= 0.5);
      return { ...n, pitch: i % 5, coin: quick ? "small" : "medium" };
    });
  }
  // 招財貓那一段：出手的位置、時間、音高
  function catBeats(beats, start, beat, slotOffset) {
    return {
      catSlots: beats.map((n) => slotOffset + n.at),
      catTimes: beats.map((n) => start + n.at * beat),
      catPitches: beats.map((n) => n.pitch),
    };
  }
  // 你要揮的拍子
  function playerBeats(beats, start, beat, slotOffset, practice) {
    return beats.map((n) => ({
      time: start + n.at * beat,
      slot: slotOffset + n.at,
      result: null,
      pitch: n.pitch,
      coin: n.coin,
      practice,
    }));
  }
  // 一個回合：一般節奏型是「招財貓一小節 → 你一小節」，協奏是兩小節輪流
  function buildRound(rhythmName, t, levelIndex, beat, hand, practice = false) {
    const rhythm = RHYTHMS[rhythmName],
      bar = beat * 4,
      base = { level: levelIndex, beat, hand, rhythm: rhythm.name, practice };
    if (rhythm.duets) {
      const duet = rhythm.duets[Math.floor(Math.random() * rhythm.duets.length)];
      // 協奏：貓和你的拍子排在一起算音高，聽起來是一條輪流接下去的旋律
      const all = shapeBeats([...duet.cat, ...duet.you]);
      const mine = (list) => all.filter((n) => list.includes(n.at));
      return [
        {
          kind: "duet",
          start: t,
          end: t + bar * 2,
          ...base,
          ...catBeats(mine(duet.cat), t, beat, 0),
          notes: playerBeats(mine(duet.you), t, beat, 0, practice),
        },
      ];
    }
    const beats = shapeBeats(rhythm.beats);
    return [
      { kind: "call", start: t, end: t + bar, ...base, ...catBeats(beats, t, beat, 0) },
      { kind: "resp", start: t + bar, end: t + bar * 2, ...base, notes: playerBeats(beats, t + bar, beat, 4, practice) },
    ];
  }

  // 依目前時間排出整首歌的段落：count 關卡開頭、call 貓示範、resp 換你、duet 協奏、swap 換手
  // 每個段落都記錄 hand（建議用手），有貓要揮的段落記錄 catTimes，你要揮的段落記錄 notes
  function buildSong(startTime) {
    const segments = [];
    let t = startTime;
    LEVELS.forEach((level, levelIndex) => {
      const beat = 60 / level.bpm,
        bar = beat * 4,
        hand = level.hand;
      const prevHand = levelIndex > 0 ? LEVELS[levelIndex - 1].hand : hand;
      if (hand !== prevHand) {
        segments.push({ kind: "swap", start: t, end: t + bar * SWAP_BARS, level: levelIndex, beat, hand, handFrom: prevHand });
        t += bar * SWAP_BARS;
      }
      segments.push({ kind: "count", start: t, end: t + bar, level: levelIndex, beat, hand });
      t += bar;
      for (const rhythmName of pickRhythms(level.rhythms, ROUNDS_PER_LEVEL)) {
        const round = buildRound(rhythmName, t, levelIndex, beat, hand);
        segments.push(...round);
        t = round[round.length - 1].end;
      }
    });
    return segments;
  }
  // 練習回合：一小節預備＋招財貓一小節＋你一小節
  function buildPractice(startTime) {
    const level = LEVELS[0],
      beat = 60 / level.bpm,
      bar = beat * 4;
    return [
      { kind: "count", start: startTime, end: startTime + bar, level: 0, beat, hand: level.hand, practice: true },
      ...buildRound(PRACTICE_RHYTHM, startTime + bar, 0, beat, level.hand, true),
    ];
  }
  // 一首歌裡要你揮的總次數
  const countNotes = (segments) =>
    segments.reduce((sum, seg) => sum + (seg.notes && !seg.practice ? seg.notes.length : 0), 0);

  // ================= 遊戲狀態 =================
  let mode = "intro",
    phase = "",
    phaseStart = 0;
  // catAppearAt 招財貓開始出現的時間；greetReadyAt 鏡頭準備好、開始倒數進入練習的時間
  let catAppearAt = -9,
    greetReadyAt = 0;
  // songKind：practice 練習 / main 正式；practiceTries 已練習幾次；justPracticed 練習結果（pass 有跟上 / tried 練完了），正式第一小節要說一句
  let song = [],
    songKind = "main",
    songStart = 0,
    songEnd = 0,
    segmentIndex = -1,
    totalNotes = 1;
  let practiceTries = 0,
    justPracticed = false,
    mainStart = 0,
    mainEnd = 1;
  let lastBeatKey = "",
    playedCallNotes = new Set();
  let wealth = 0,
    combo = 0,
    bestCombo = 0,
    counts = { perfect: 0, good: 0, miss: 0 };
  // hatIndex：帽子目前的顏色（-1 為還沒變色），hatShown：帽子上色的淡入程度
  let catWaves = [],
    hatIndex = -1,
    hatShown = 0,
    missAt = -9,
    lastMotionAt = -9;
  // popups 跳出的文字
  let popups = [];
  // 手的感應提示：handVisible 鏡頭是否看到手、handPulseAt 最近一次偵測到揮手的時間
  let handVisible = false,
    handPulseAt = -9;

  // 切換畫面（intro 說明頁 / game 遊戲中）
  // 說明頁本身由 xiuxingFrame 顯示和淡出，這裡只切換遊戲畫面上的提示文字
  function show(nextMode) {
    mode = nextMode;
    $("sGame").hidden = nextMode !== "game";
    $("msg").textContent = "";
  }
  // 更新畫面上方的提示文字
  function setPrompt(main, sub) {
    lastStepKey = "";
    const el = $("prompt");
    el.innerHTML = "";
    el.append(main);
    if (sub) {
      const small = document.createElement("small");
      small.textContent = sub;
      el.append(small);
    }
  }
  // 步驟提示：「招財貓 1 2 3」「換你 1 2 3」，已完成的數字亮起
  let lastStepKey = "";
  function setStepPrompt(main, total, done) {
    const key = main + "_" + total + "_" + done;
    if (key === lastStepKey) return;
    setPrompt(main);
    lastStepKey = key;
    const small = document.createElement("small");
    small.className = "steps-count";
    for (let i = 0; i < total; i++) {
      const span = document.createElement("span");
      span.textContent = String(i + 1);
      if (i < done) span.className = "on";
      small.append(span);
    }
    $("prompt").append(small);
  }
  // 更新底部進度條、財運與連擊（練習回合不算進度）
  function updateBar(t) {
    let progress = 0;
    if (phase === "greet") progress = 0;
    else if (phase === "song" && songKind === "practice") progress = 0.06;
    else if (phase === "song")
      progress = 0.06 + 0.94 * clamp((t - mainStart) / (mainEnd - mainStart));
    else progress = 1;
    // 共用進度列：以 0..1 表示進度（這一關不計時，所以底部不顯示秒數）
    window.XiuxingFrame.setProgress(Math.round(progress * 200) / 200, {
      duration: 1,
      count: 0,
      goal: 1,
    });
    $("wealth").textContent =
      combo >= 2 ? `財運 ${wealth}・連擊 ${combo}` : `財運 ${wealth}`;
  }
  // 開始遊戲：重設所有狀態並開啟鏡頭
  function startGame() {
    initAudio();
    show("game");
    phase = "greet";
    phaseStart = now();
    catAppearAt = phaseStart;
    greetReadyAt = 0;
    song = [];
    songKind = "main";
    segmentIndex = -1;
    playedCallNotes = new Set();
    lastBeatKey = "";
    practiceTries = 0;
    justPracticed = false;
    wealth = 0;
    combo = 0;
    bestCombo = 0;
    counts = { perfect: 0, good: 0, miss: 0 };
    catWaves = [];
    hatIndex = -1;
    hatShown = 0;
    missAt = -9;
    popups = [];
    coins = [];
    handPulseAt = -9;
    comboShown = 0;
    hitFlashAt = -9;
    setPrompt("跟著招財貓揮手", "鏡頭準備好就開始練習");
    startCamera();
  }
  // 全部完成：交給共用的結束畫面（休行成功、結束休行／查看圖鑑），並記錄到圖鑑
  // 遊戲已經結束，順便關掉鏡頭
  function finishGame() {
    window.XiuxingFrame.complete();
    stopCamera();
  }
  // 暫停（共用的暫停鈕、Esc、打開設定視窗時）：時間停住、音效暫停
  function pauseGame() {
    if (pausedAt === null) pausedAt = performance.now();
    if (audioCtx) audioCtx.suspend();
  }
  // 繼續：把暫停的時間扣掉，節拍從暫停的地方接下去
  function resumeGame() {
    if (pausedAt !== null) {
      pausedTotal += performance.now() - pausedAt;
      pausedAt = null;
    }
    if (audioCtx) audioCtx.resume();
  }

  // 結束的時間（蓮葉淡出、金閃閃都從這個時間算起）
  let finishAt = 0;
  const FINISH_FADE = 0.6, // 蓮葉淡出秒數
    FINISH_GLITTER_AT = 0.6; // 第幾秒開始下金閃閃（蓮葉淡出之後）
  // 遊戲畫面版面：招財貓在正中間，蓮葉節奏圈在貓的後面
  const GAME_CAT = { x: 960, y: 637, s: 0.82 };
  const LOTUS = { x: 960, y: 622, r: 262 }; // 蓮葉要明顯比貓大一圈
  // 判定文字的位置：固定在蓮葉上方正中間（上方提示文字和蓮葉之間），不會和拍子、蓮葉疊在一起
  function judgePos() {
    return [LOTUS.x, LOTUS.y - LOTUS.r - 42];
  }
  // 在畫面上跳出一段文字（判定結果、連擊等）
  function popup(text, color, x, y, size = 46) {
    popups = popups.filter((p) => p.x !== x || p.y !== y); // 同一位置只留最新的一個，避免文字疊在一起
    popups.push({ text, color, x, y, size, start: now() });
  }

  // ================= 輸入：手腕動作 =================
  // 偵測到一次手腕動作（鏡頭傳入左右手），測試時也可按空白鍵或點擊畫面（hand 為 null）
  function onWristMotion(hand) {
    const t = now();
    // 暫停中（或還在說明頁）不判定
    if (mode !== "game" || isPaused() || t - lastMotionAt < MOTION_GAP) return;
    lastMotionAt = t;
    handPulseAt = t;
    pingCamDot();
    if (!hand) testInputUsed = true; // 點擊／空白鍵測試
    // 你揮的時候招財貓不動，只判定節奏
    if (phase === "song") judgeMotion(hand ? t - CAMERA_LATENCY : t);
  }
  // 找出最接近的還沒判定的拍子，給「剛好／早了／晚了」
  function judgeMotion(inputTime) {
    let bestNote = null,
      bestDiff = Infinity;
    for (const seg of song) {
      if (!seg.notes || seg.end < inputTime - 1 || seg.start > inputTime + 1)
        continue;
      for (const note of seg.notes) {
        const diff = inputTime - note.time;
        if (note.result || Math.abs(diff) > WINDOW_GOOD) continue;
        if (Math.abs(diff) < Math.abs(bestDiff)) {
          bestDiff = diff;
          bestNote = note;
        }
      }
    }
    if (!bestNote) return; // 不在拍子上的多餘動作不扣分（休息用的遊戲，保持寬鬆）
    const isPerfect = Math.abs(bestDiff) <= WINDOW_PERFECT;
    bestNote.result = isPerfect ? "perfect" : "good";
    const color = PASTELS[bestNote.pitch % PASTELS.length]; // 這一拍音高對應的粉彩色
    hitFlashAt = now();
    hitFlashColor = color;
    if (!bestNote.practice) {
      // 正式回合才計分、掉錢（面額看拍子種類）、帽子換成這一拍的顏色
      counts[bestNote.result]++;
      wealth += dropCoin(bestNote.coin);
      combo++;
      bestCombo = Math.max(bestCombo, combo);
      hatIndex = bestNote.pitch % PASTELS.length;
    }
    hitSound(bestNote.pitch, isPerfect);
    if (isPerfect) {
      popup("剛好！", color, ...judgePos(), 28);
    } else {
      popup(
        bestDiff < 0 ? "早了一點" : "晚了一點",
        "#f2f2f0",
        ...judgePos(),
        28,
      );
    }
    if (combo > 0 && combo % 5 === 0 && !bestNote.practice) bell(); // 每連擊 5 下響一聲（數字在頁尾）
  }
  // 偵測到動作時，讓鏡頭狀態圓點閃一下
  function pingCamDot() {
    const dot = $("camDot");
    dot.classList.remove("ping");
    void dot.offsetWidth;
    dot.classList.add("ping");
  }

  // ================= 遊戲流程 =================
  // 依時間推進遊戲階段：招財貓出現 → 練習 → 節奏遊戲 → 完成
  function stepGame(t) {
    if (phase === "greet") {
      // 鏡頭準備好之後才說明練習，再過一下子開始（避免鏡頭還在載入就開始打拍子）
      if (!greetReadyAt && t - phaseStart > 1.6 && (cameraOn || cameraFailed || testInputUsed)) {
        greetReadyAt = t;
        setPrompt("跟著招財貓揮手", "先練習一次：看牠揮，再換你跟著揮");
      }
      if (greetReadyAt && t - greetReadyAt > 2.6) startSong(t, "practice");
    } else if (phase === "song") {
      updateSong(t);
    } else if (phase === "finish" && t - phaseStart > 5) {
      phase = "done";
      phaseStart = t;
      finishGame();
    }
    hatShown += ((hatIndex >= 0 ? 1 : 0) - hatShown) * 0.15; // 帽子顏色平滑淡入
    updateBar(t);
  }
  // 開始一段歌：practice 練習回合 / main 正式三關
  function startSong(t, kind) {
    phase = "song";
    songKind = kind;
    song = kind === "practice" ? buildPractice(t) : buildSong(t);
    songStart = t;
    songEnd = song[song.length - 1].end;
    segmentIndex = -1;
    lastBeatKey = "";
    playedCallNotes = new Set();
    if (kind === "practice") practiceTries++;
    else {
      totalNotes = countNotes(song);
      mainStart = t;
      mainEnd = songEnd;
    }
  }
  // 節奏遊戲每一幀：換段落、背景節拍、貓的示範、漏拍判定
  function updateSong(t) {
    if (t >= songEnd) {
      endSong(t);
      return;
    }
    const index = song.findIndex((seg) => t >= seg.start && t < seg.end);
    if (index < 0) return;
    const seg = song[index];
    if (index !== segmentIndex) {
      segmentIndex = index;
      enterSegment(seg);
    }
    // 背景節拍（每半拍檢查一次），並在拍點更新提示文字
    const halfBeat = Math.floor((t - seg.start) / (seg.beat / 2));
    const beatKey = index + "_" + halfBeat;
    if (beatKey !== lastBeatKey) {
      lastBeatKey = beatKey;
      if (halfBeat % 2 === 0) {
        const beatNumber = halfBeat / 2;
        beatSound(beatNumber % 4 === 0);
        if (seg.kind === "call" && beatNumber === 0) phraseSound();
        if (seg.kind === "count") updateCountPrompt(seg, index, beatNumber);
        if (seg.kind === "swap") {
          if (beatNumber < 4)
            setPrompt(
              `${LEVELS[seg.level - 1].name}完成`,
              "做得好！手腕有沒有熱起來了？",
            );
          else
            setPrompt("換手敲", `招財貓換手了，你也換${seg.hand}，節拍不停喔`);
        }
      }
    }
    // 步驟數字：招財貓揮過幾下／你揮過幾下
    // 招財貓揮完最後一下（進入休息拍）就提早顯示「換你」，讓玩家來得及準備
    const nextSeg = song[index + 1];
    const catFinished =
      seg.kind === "call" && t >= seg.catTimes[seg.catTimes.length - 1] + seg.beat * 0.35;
    if (seg.kind === "call" && catFinished && nextSeg && nextSeg.kind === "resp")
      setStepPrompt(respTitle(nextSeg), nextSeg.notes.length, 0);
    else if (seg.kind === "call")
      setStepPrompt(
        seg.practice ? "先看招財貓" : "招財貓",
        seg.catTimes.length,
        seg.catTimes.filter((time) => t >= time).length,
      );
    if (seg.kind === "resp")
      setStepPrompt(
        respTitle(seg),
        seg.notes.length,
        seg.notes.filter((note) => note.result).length,
      );
    if (seg.kind === "duet")
      setStepPrompt(
        "輪流揮",
        seg.notes.length,
        seg.notes.filter((note) => note.result).length,
      );
    // 貓示範：拍子到了就揮手並響鈴（協奏時只在貓的拍子揮）
    if (seg.catTimes) {
      seg.catTimes.forEach((time, i) => {
        const key = index + "_" + i;
        if (!playedCallNotes.has(key) && t >= time) {
          playedCallNotes.add(key);
          catWaves.push(t - 0.1);
          catCallSound(seg.catPitches[i]);
        }
      });
    }
    // 漏拍：超過判定範圍還沒動作（鏡頭有延遲，多等一點）
    for (const s of song) {
      if (!s.notes || s.start > t) continue;
      for (const note of s.notes) {
        if (
          !note.result &&
          t > note.time + WINDOW_GOOD + CAMERA_LATENCY + 0.05
        ) {
          note.result = "miss";
          missSound();
          if (!note.practice) {
            counts.miss++;
            combo = 0;
          }
          missAt = t;
          popup("漏拍", "#8a8a86", ...judgePos(), 28);
        }
      }
    }
  }
  // 輪到你時的標題
  const respTitle = (seg) => (seg.practice ? "換你！照剛剛的揮" : "換你");
  // 每關開頭那一小節的提示文字
  function updateCountPrompt(seg, index, beatNumber) {
    const level = LEVELS[seg.level];
    if (seg.practice) {
      setPrompt(
        practiceTries > 1 ? "再練習一次" : "練習一下",
        "先看招財貓揮三下，蓮葉上的圓圈收起來時換你揮",
      );
    } else if (justPracticed && seg.level === 0 && beatNumber < 2) {
      if (justPracticed === "pass")
        setPrompt("很好，就是這樣！", "正式開始囉，財運要進門了");
      else setPrompt("沒關係，邊玩邊熟悉", "正式開始囉，圓圈收起來的時候揮");
    } else if (
      seg.level > 0 &&
      song[index - 1] &&
      song[index - 1].kind !== "swap" &&
      beatNumber < 2
    ) {
      // 上一段是你的回合（沒有換手段落）時，前兩拍先說「第 X 關完成」
      setPrompt(`${LEVELS[seg.level - 1].name}完成`, "做得好，下一關要開始囉");
    } else if (level.hint) {
      setPrompt(level.name, level.hint);
    } else {
      setPrompt(level.name, `先看招財貓揮，再換你用${level.hand}跟著揮`);
    }
  }
  // 進入新段落時要做的事
  function enterSegment(seg) {
    if (seg.kind === "swap") bell(); // 提示文字在每拍更新時處理
  }
  // 一段歌結束：練習回合看有沒有跟上，正式回合就計算評價
  function endSong(t) {
    if (songKind === "practice") {
      const hits = song[song.length - 1].notes.filter(
        (note) => note.result === "perfect" || note.result === "good",
      ).length;
      if (hits >= PRACTICE_PASS || practiceTries >= PRACTICE_MAX_TRIES) {
        justPracticed = hits >= PRACTICE_PASS ? "pass" : "tried";
        startSong(t, "main");
      } else startSong(t, "practice");
      return;
    }
    phase = "finish";
    phaseStart = t;
    finishAt = t;
    setPrompt(
      `${LEVELS[LEVELS.length - 1].name}完成！`,
      "財運都敲進門了，手腕有沒有輕鬆一點？",
    );
    bell();
  }
  // ================= 每一幀的繪製 =================
  const canvas = $("cv"),
    ctx = canvas.getContext("2d"),
    stageCtx = ctx; // 遊戲畫布的另一個名字（drawLotus 裡的 ctx 會指到要畫的那一張畫布）
  // 說明頁左側的解說動畫畫布：放進共用說明頁的動畫框 [S5]（見最下面的 XiuxingFrame.init）
  const introCanvas = document.createElement("canvas"),
    introCtx = introCanvas.getContext("2d");
  introCanvas.className = "introCanvas";
  introCanvas.setAttribute("aria-label", "招財貓示範揮手節奏");
  // 原本說明頁插畫在 1920×1080 設計稿上的範圍（招財貓、蓮葉和下方圖例），畫到小畫布時只取這一塊
  const INTRO_REGION = { x: 195, y: 250, w: 540, h: 580 };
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
  // 每一幀：清空畫面並依目前畫面繪製
  function frame() {
    const t = now();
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
    if (mode === "intro") drawIntroCanvas(t);
    else if (mode === "game") {
      if (!isPaused()) stepGame(t); // 暫停時畫面停在原地
      drawGame(t);
    }
    requestAnimationFrame(frame);
  }
  // 說明頁的小畫布：把 INTRO_REGION 這一塊等比放進畫布正中間，再畫說明動畫
  function drawIntroCanvas(t) {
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
    drawIntro(t);
  }
  // 說明頁：三階段動畫，跟著下方的步驟文字切換（xiuxingFrame 的 onStep 通知目前第幾步）
  // 1 學招財貓舉起手：人物把手抬起來，輕輕招手
  // 2 招財貓先揮一段：蓮葉節奏圈＋招財貓揮三拍（金色點亮起）
  // 3 換你揮回去：蓮葉亮起薄荷色，圓圈收起來時揮，每揮一下蓮葉閃一次、帽子變色
  // 第 2、3 步沿用同一條 8 拍時間軸，第 3 步從「換你」那一刻接下去
  const INTRO_BEAT = 0.8,
    INTRO_LOOP = INTRO_BEAT * 10; // 8 拍示範＋2 拍停頓
  const INTRO_CAT = { x: 465, y: 527, s: 0.64 },
    INTRO_LOTUS = { x: 465, y: 512, r: 222 };
  const INTRO_START = INTRO_BEAT * 0.5, // 第一拍的時間
    INTRO_YOUR_TURN = INTRO_START + 4 * INTRO_BEAT - 0.3; // 換你的時間（第 3 步從這裡開始）
  const INTRO_STEP_TIMES = [3200, Math.round(INTRO_YOUR_TURN * 1000), Math.round((INTRO_LOOP - INTRO_YOUR_TURN) * 1000)];
  const INTRO_POSE = { x: 465, y: 540, s: 0.78 }; // 人物的中心位置與縮放（設計稿座標）
  let introStep = 0,
    introStepAt = now();
  function setIntroStep(index) {
    introStep = index;
    introStepAt = now();
  }
  function drawIntro(t) {
    const since = t - introStepAt;
    if (introStep === 0) {
      drawIntroPose(t, since);
      return;
    }
    const u = Math.min(INTRO_LOOP - 0.001, (introStep === 1 ? 0 : INTRO_YOUR_TURN) + since),
      start = INTRO_START;
    // 從第一步換過來時，蓮葉和招財貓淡入
    const fadeIn = introStep === 1 ? ease(since / 0.5) : 1;
    const catSlots = [0, 1, 2],
      catTimes = catSlots.map((slot) => start + slot * INTRO_BEAT);
    const notes = [4, 5, 6].map((slot) => {
      const time = start + slot * INTRO_BEAT;
      return { slot, time, result: u >= time ? "perfect" : null };
    });
    // 換你的時候蓮葉亮起，每揮一下閃一次
    const yourTurn = u >= start + 4 * INTRO_BEAT - 0.3 && u < start + 8 * INTRO_BEAT;
    let sincePulse = 9;
    for (const note of notes) if (u >= note.time) sincePulse = u - note.time;
    const lane = { start, end: start + 8 * INTRO_BEAT, beat: INTRO_BEAT, catSlots, catTimes, notes };
    layerAlpha = fadeIn; // 借用蓮葉圖層的整體透明度做淡入，畫完再還原
    drawLotus(
      u,
      lane,
      INTRO_LOTUS,
      yourTurn,
      sincePulse,
      introCtx,
    );
    layerAlpha = 1;
    // 招財貓只在自己的拍子揮手；你揮到幾下，帽子就換幾次顏色
    let arm = 0;
    for (const time of catTimes) arm = Math.max(arm, wave(u - time));
    const hits = notes.filter((note) => note.result).length;
    let hatAlpha = hits > 0 ? 1 : 0;
    if (u > INTRO_LOOP - 0.6) hatAlpha *= 1 - ease((u - (INTRO_LOOP - 0.6)) / 0.6);
    drawCat(introCtx, INTRO_CAT.x + CAT_BALANCE * (INTRO_CAT.s / GAME_CAT.s), INTRO_CAT.y, INTRO_CAT.s, {
      arm,
      tail: tailSwing(u, lane),
      hatColor: PASTELS[Math.max(0, hits - 1)],
      hatAlpha,
      alpha: fadeIn,
    });
  }
  // 第一步：人物舉起手——手臂先從放下的角度抬起來，接著以手肘為軸輕輕招手
  function drawIntroPose(t, since) {
    if (!poseSprites.body) return;
    const c = introCtx;
    const raise = easeOut(since / 0.9);
    const beckon = since > 1 ? Math.sin((since - 1) * TAU * 0.9) * 0.06 : 0;
    const angle = -0.5 * (1 - raise) + beckon;
    c.save();
    c.globalAlpha = ease(since / 0.5);
    c.translate(INTRO_POSE.x, INTRO_POSE.y);
    c.scale(INTRO_POSE.s, INTRO_POSE.s);
    c.translate(-455.86 / 2, -596.31 / 2);
    c.drawImage(poseSprites.body, POSE_REGION.x, POSE_REGION.y, POSE_REGION.w, POSE_REGION.h);
    c.translate(POSE_ELBOW[0], POSE_ELBOW[1]);
    c.rotate(angle);
    c.translate(-POSE_ELBOW[0], -POSE_ELBOW[1]);
    c.drawImage(poseSprites.arm, POSE_REGION.x, POSE_REGION.y, POSE_REGION.w, POSE_REGION.h);
    c.restore();
  }
  // 目前時間軸要顯示的 8 拍：「貓一小節＋你一小節」或「協奏兩小節」；不在其中時回傳 null
  // 回傳 { start 第一拍時間, beat 一拍幾秒, catSlots 貓揮的位置, catTimes, notes 你要揮的拍子 }
  function currentLane() {
    const seg = song[segmentIndex];
    if (!seg) return null;
    if (seg.kind === "duet")
      return {
        start: seg.start,
        end: seg.end,
        beat: seg.beat,
        catSlots: seg.catSlots,
        catTimes: seg.catTimes,
        notes: seg.notes,
      };
    const call =
      seg.kind === "call"
        ? seg
        : seg.kind === "resp"
          ? song[segmentIndex - 1]
          : null;
    const resp =
      seg.kind === "resp"
        ? seg
        : seg.kind === "call"
          ? song[segmentIndex + 1]
          : null;
    if (!call || !resp) return null;
    return {
      start: call.start,
      end: resp.end,
      beat: call.beat,
      catSlots: call.catSlots,
      catTimes: call.catTimes,
      notes: resp.notes,
    };
  }
  // 招財貓目前用哪一隻手招：right 畫面右邊那隻（對應你的右手）、left 畫面左邊那隻（對應你的左手）
  // 換手段落的第 5 拍直接換另一隻手（兩隻手都舉著，不用轉身）
  function catHand(t) {
    const toSide = (hand) => (hand === "左手" ? "left" : "right");
    if (phase !== "song" || songKind !== "main") return "right";
    const seg = song[segmentIndex];
    if (!seg) return "right";
    if (seg.kind !== "swap") return toSide(seg.hand);
    return t < seg.start + seg.beat * 4 ? toSide(seg.handFrom) : toSide(seg.hand);
  }
  let catTail = 0; // 招財貓尾巴目前的擺動角度
  // 連擊光效：連續招對越多下，招財貓後面的光越亮（comboShown 平滑追上目標）
  const COMBO_FULL = 8; // 連擊幾下時光效最強
  let comboShown = 0;
  // 招對的那一下：蓮葉閃一下那一拍的粉彩色
  let hitFlashAt = -9,
    hitFlashColor = PLAYER_COLOR;
  // 招財貓後面的柔光：顏色是最近招對那一拍的粉彩色，連擊越多越亮、越大
  function drawComboGlow(c, x, y, strength) {
    if (strength <= 0.01) return;
    const r = 240 + 120 * strength;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    const hex = hitFlashColor;
    g.addColorStop(0, hexAlpha(hex, 0.32 * strength));
    g.addColorStop(0.55, hexAlpha(hex, 0.12 * strength));
    g.addColorStop(1, hexAlpha(hex, 0));
    c.save();
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
    c.restore();
  }
  // #RRGGBB 加上透明度
  function hexAlpha(hex, alpha) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`;
  }
  // 遊戲畫面：蓮葉節奏圈（後）、招財貓（前）、判定文字與金幣
  function drawGame(t) {
    const finished = phase === "finish" || phase === "done";
    const hand = catHand(t);
    const cx = GAME_CAT.x + CAT_BALANCE, // 往尾巴的另一側挪一點
      cy = GAME_CAT.y,
      s = GAME_CAT.s;
    // 蓮葉：看到手時帶一點半透明薄荷色、每次揮手閃一下；結束時淡出
    const lane = phase === "song" ? currentLane() : null;
    catTail += (tailSwing(t, lane) - catTail) * 0.25; // 平滑地切換「跟著節拍搖」和「慢慢搖」
    layerAlpha = finished ? 1 - ease((t - finishAt) / FINISH_FADE) : 1;
    comboShown += (Math.min(1, combo / COMBO_FULL) - comboShown) * 0.08;
    if (layerAlpha > 0) drawComboGlow(ctx, cx, cy - 30, comboShown * layerAlpha);
    if (layerAlpha > 0) drawLotus(t, lane, LOTUS, cameraOn && handVisible, t - handPulseAt);
    layerAlpha = 1;
    // 招財貓慢慢淡入出現
    const appear = ease((t - catAppearAt) / 1.6);
    if (appear > 0.05) {
      catWaves = catWaves.filter((w) => t - w < 1);
      let arm = 0;
      for (const w of catWaves) arm = Math.max(arm, wave(t - w));
      // 只在招財貓的段落跟著節拍輕輕彈一下；輪到你的時候貓保持不動
      let bounce = 0;
      const seg = song[segmentIndex];
      if (phase === "song" && seg && (seg.kind === "call" || seg.kind === "count" || seg.kind === "swap"))
        bounce = 1 - easeOut(((t - seg.start) % seg.beat) / (seg.beat * 0.5));
      // 漏拍時歪頭晃一下
      const sinceMiss = t - missAt,
        tilt = sinceMiss < 0.8 ? 0.09 * Math.sin(sinceMiss * 16) * (1 - sinceMiss / 0.8) : 0;
      if (finished) arm = Math.max(arm, wave(((t - phaseStart) % 1.6) - 0.2));
      drawCat(ctx, cx, cy, s * (0.92 + 0.08 * appear) * (1 + 0.012 * bounce), {
        arm,
        alpha: appear,
        tail: catTail,
        tilt,
        hand,
        hatColor: hatIndex >= 0 ? PASTELS[hatIndex] : null,
        hatAlpha: hatShown,
      });
      // 結束：蓮葉淡出後開始下金閃閃
      if (finished)
        glitter(ctx, t, cx, cy - 40, 640, 640, 0.6 * ease((t - finishAt - FINISH_GLITTER_AT) / 0.6), 1);
      // 連擊超過一半時，招財貓周圍開始飄亮片，連擊越多越明顯
      else if (comboShown > 0.5)
        glitter(ctx, t, cx, cy - 40, 560, 560, 0.5 * (comboShown - 0.5) * 2, 0.8);
    }
    drawPopups(t);
    drawCoins(ctx, t);
  }
  // 蓮葉節奏圈：8 拍排成一圈，從上方的缺口開始順時針走一圈
  // 金色小點是招財貓揮手的位置，薄荷色圓圈是你要揮手的位置（協奏時兩種交錯出現）
  // lane 為 null 時只畫空的蓮葉（關卡開頭、換手段落）
  let layerAlpha = 1; // 蓮葉圖層的整體透明度（結束時淡出）
  const LOTUS_BEATS = 8,
    LOTUS_TILT = 0.17; // 蓮葉整體順時針轉一點點（約 10 度），缺口不會正對上方，看起來比較自然
  // 第 slot 拍在圓上的角度（從上方缺口開始順時針）
  // slot 可以是小數：播放點用「已經過了幾拍」算角度，和拍子圓點用同一套算法，所以播放點碰到圓點的那一刻就是那一拍
  function lotusAngle(slot) {
    return -Math.PI / 2 + LOTUS_TILT + ((slot + 0.5) / LOTUS_BEATS) * TAU;
  }
  // 蓮葉上某個角度、某個半徑的位置
  function lotusPoint(layout, angle, radius) {
    return [layout.x + Math.cos(angle) * radius, layout.y + Math.sin(angle) * radius];
  }
  // ---- 荷葉圖：專案共用的 img/collection/lily*.png（720×692，葉子填滿整張圖） ----
  // grey 平常、mint 看到手；招對時疊上那一拍音高的粉彩色荷葉（PASTELS 的五個顏色各對應一張）
  const LEAF_SRC = {
    grey: "img/collection/lily.png",
    mint: "img/collection/lilyMint.png",
    "#ECC8D6": "img/collection/lilyPink.png",
    "#EDE0B4": "img/collection/lilyButter.png",
    "#C3E3DF": "img/collection/lilyMint.png",
    "#C6D8EA": "img/collection/lilySky.png",
    "#CFC6E6": "img/collection/lilyLav.png",
  };
  const LEAF_CENTER = [360, 346], // 荷葉在原圖裡的中心（像素）
    LEAF_RADIUS = 345, // 荷葉在原圖裡的平均半徑（像素）
    LEAF_SIZE = 1.12, // 荷葉半徑是節奏圈半徑的幾倍（拍子圓點落在葉面上，不會超出葉緣）
    LEAF_ALPHA = 0.32; // 荷葉的透明度（太亮會蓋過白色的招財貓）
  const leafImages = {};
  for (const [key, src] of Object.entries(LEAF_SRC)) {
    const image = new Image();
    image.src = src;
    leafImages[key] = image;
  }
  // 在 (cx,cy) 畫荷葉，大小以節奏圈半徑 r 為準
  function drawLeaf(c, key, cx, cy, r, opacity) {
    const image = leafImages[key];
    if (!image || !image.complete || !image.naturalWidth || opacity <= 0) return;
    const k = (r * LEAF_SIZE) / LEAF_RADIUS;
    c.save();
    c.globalAlpha = opacity;
    c.drawImage(image, cx - LEAF_CENTER[0] * k, cy - LEAF_CENTER[1] * k, image.naturalWidth * k, image.naturalHeight * k);
    c.restore();
  }
  // layout：{ x, y 中心, r 半徑 }；seen 是否看到手（蓮葉帶薄荷色）；sincePulse 距離上次揮手的秒數
  // target：要畫在哪個畫布（預設是遊戲畫布；說明頁傳入左側的小畫布）
  function drawLotus(t, lane, layout, seen, sincePulse, target) {
    const ctx = target || stageCtx;
    const { x: cx, y: cy, r } = layout;
    const pointAt = (angle, radius) => lotusPoint(layout, angle, radius);
    const alpha = (value) => layerAlpha * value; // 所有透明度都乘上整體透明度（結束時淡出）
    ctx.save();
    // 葉面：專案共用的荷葉圖（圖鑑同一組），維持原圖的角度不旋轉
    // 看到手時是薄荷色荷葉、沒看到時是灰色荷葉；揮手時亮一下
    const top = -Math.PI / 2 + LOTUS_TILT; // 節奏圈的起點（播放點從這裡出發）
    const flash = sincePulse < 0.4 ? 1 - sincePulse / 0.4 : 0;
    drawLeaf(ctx, seen ? "mint" : "grey", cx, cy, r, alpha(LEAF_ALPHA + (seen ? 0.12 * flash : 0)));
    // 招對的那一下：荷葉淡淡換成那一拍音高的粉彩色（只在遊戲中，說明頁不畫）
    const sinceHit = now() - hitFlashAt;
    if (!target && sinceHit < 0.5) drawLeaf(ctx, hitFlashColor, cx, cy, r, alpha(0.4 * (1 - sinceHit / 0.5)));
    // 節奏圈：拍子圓點所在的一整圈細圓線（沒有缺口）
    ctx.globalAlpha = alpha(1);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.strokeStyle = seen ? "rgba(191,229,223,.45)" : "rgba(242,242,240,.22)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // 揮手時從葉緣往外擴散一圈
    if (sincePulse < 0.7) {
      const k = sincePulse / 0.7;
      ctx.globalAlpha = alpha(0.5 * (1 - k));
      ctx.strokeStyle = PLAYER_COLOR;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 6 + 20 * easeOut(k), 0, TAU); // 只擴散一點點，不碰到判定文字和圖例
      ctx.stroke();
      ctx.globalAlpha = alpha(1);
    }
    // 招對的那一下：節奏圈亮一圈那一拍的粉彩色
    if (!target && sinceHit < 0.5) {
      ctx.globalAlpha = alpha(0.7 * (1 - sinceHit / 0.5));
      ctx.strokeStyle = hitFlashColor;
      ctx.lineWidth = 3;
      ctx.shadowColor = hitFlashColor;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = alpha(1);
    }
    // 圖例：蓮葉下方，「貓」「你」
    ctx.font = `350 20px "ZevHeiTC-N Web","PingFang TC",sans-serif`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    const legendY = cy + r + 42;
    ctx.fillStyle = CAT_COLOR;
    ctx.beginPath();
    ctx.arc(cx - 50, legendY, 5, 0, TAU);
    ctx.fill();
    ctx.fillText("貓", cx - 36, legendY);
    ctx.strokeStyle = PLAYER_COLOR;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx + 12, legendY, 9, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = PLAYER_COLOR;
    ctx.beginPath();
    ctx.arc(cx + 12, legendY, 2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PLAYER_COLOR;
    ctx.fillText("你", cx + 28, legendY);
    if (!lane) {
      ctx.restore();
      return;
    }
    // 播放點：沿著葉緣（和拍子圓點同一圈）順時針走，走過的地方留下亮一點的弧線
    // 播放點碰到圓點的那一刻就是那一拍：金色是招財貓揮，薄荷色是你揮
    if (t >= lane.start && t < lane.end) {
      const angle = lotusAngle((t - lane.start) / lane.beat);
      ctx.strokeStyle = "rgba(242,242,240,.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, top, Math.max(top, angle));
      ctx.stroke();
      const [px, py] = pointAt(angle, r);
      ctx.fillStyle = "#f2f2f0";
      ctx.shadowColor = "rgba(255,255,255,.9)";
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, TAU);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    // 拍子到的瞬間放大一下
    const pulseAt = (noteTime) => 1 + 0.35 * Math.max(0, 1 - Math.abs(t - noteTime) / 0.15);
    // 招財貓的拍子：小小的金色實心點（還沒揮時淡一點），和你的大圓圈一眼就分得出來
    lane.catSlots.forEach((slot, i) => {
      const noteTime = lane.catTimes[i];
      const [x, y] = pointAt(lotusAngle(slot), r);
      ctx.beginPath();
      ctx.arc(x, y, 6.5 * pulseAt(noteTime), 0, TAU);
      ctx.fillStyle = CAT_COLOR;
      ctx.globalAlpha = alpha(t >= noteTime ? 1 : 0.45);
      ctx.fill();
      ctx.globalAlpha = alpha(1);
    });
    // 你的拍子：大的薄荷色粗圓圈（中間一個小點、帶光暈），揮到變成那一拍音高的粉彩色實心；播放點接近時慢慢變亮
    lane.notes.forEach((note) => {
      const [x, y] = pointAt(lotusAngle(note.slot), r);
      const pastel = note.pitch !== undefined ? PASTELS[note.pitch % PASTELS.length] : PLAYER_COLOR;
      let fill = null,
        stroke = PLAYER_COLOR;
      if (note.result === "perfect") {
        fill = pastel;
        stroke = pastel;
      } else if (note.result === "good") {
        fill = pastel;
        stroke = pastel;
        ctx.globalAlpha = alpha(0.45);
      } else if (note.result === "miss") {
        fill = "#2a2a28";
        stroke = "#5a5a56";
      }
      const radius = 17 * pulseAt(note.time);
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, TAU);
      ctx.fillStyle = NOTE_BG; // 先蓋住底下的葉緣線，圓圈看起來比較乾淨
      ctx.fill();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      const ahead = (note.time - t) / lane.beat;
      const nearing = !note.result && ahead > 0 && ahead <= 1 ? 1 - ahead : note.result ? 1 : 0;
      ctx.globalAlpha = alpha(0.55 + 0.45 * nearing);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 3.5;
      if (!note.result) {
        ctx.shadowColor = PLAYER_COLOR;
        ctx.shadowBlur = 6 + 12 * nearing; // 播放點接近時光暈變亮
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      // 中間的小點：提醒「這一下是你」
      if (!note.result) {
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, TAU);
        ctx.fillStyle = PLAYER_COLOR;
        ctx.fill();
      }
      ctx.globalAlpha = alpha(1);
    });
    ctx.restore();
  }
  // 跳出的文字：固定在原位，出現時輕輕放大再縮回，最後淡出
  function drawPopups(t) {
    popups = popups.filter((p) => t - p.start < 1.1);
    ctx.save();
    ctx.textAlign = "center";
    for (const p of popups) {
      const k = (t - p.start) / 1.1;
      ctx.globalAlpha = 1 - ease((k - 0.6) / 0.4);
      ctx.fillStyle = p.color;
      ctx.font = `500 ${p.size * (1 + 0.15 * (1 - easeOut(k * 4)))}px "ZevHeiTC-N Web","PingFang TC",sans-serif`;
      ctx.shadowColor = "rgba(255,255,255,.35)";
      ctx.shadowBlur = 18;
      ctx.textBaseline = "middle";
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.restore();
  }

  // ================= 接上共用的開始／結束畫面（xiuxingFrame.js） =================
  // 說明頁的文字維持這一關原本的內容（共用 GAMES.cat 的文案不同，所以在這裡另外傳入）
  // 結束畫面、查看圖鑑、暫停、重新開始、音量都由共用框架處理
  window.XiuxingFrame.init({
    game: "cat", // 圖鑑 id，不能改
    intro: {
      ...window.XiuxingFrame.GAMES.cat,
      title: "喵手回春", // [S7]
      intro:
        "滑鼠用一整天，手腕又痠又僵。讓我們跟著招財貓敲敲財運門，活動手腕，順便把財運敲進來。", // [S2]
      steps: ["學招財貓舉起手", "招財貓先揮一段", "換你跟著節奏揮回去"], // [S6]
      howto: [
        "招財貓先揮一段，換你用手腕照著同樣的節奏揮回去。看遊戲裡的蓮葉：金色是招財貓、薄荷色是你，圓圈收起來的那一刻就揮。開始前會先練習一次，招財貓換手時你也跟著換手，第三關要和招財貓輪流揮！三關都完成＝休行成功！",
      ], // [S8]
      cam: "需要開啟鏡頭：請按「允許」開啟鏡頭", // [S9]
      stepTimes: INTRO_STEP_TIMES,
      visual: introCanvas, // [S5] 三階段示範動畫（drawIntro 畫在這張畫布上，跟著步驟切換）
    },
    onStep: setIntroStep,
    onStart: startGame,
    onPause: pauseGame,
    onResume: resumeGame,
  });


  // 隱藏的測試輸入：點擊畫面或按空白鍵
  $("stage").addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return;
    onWristMotion(null);
  });
  window.addEventListener("keydown", (e) => {
    if (
      e.code === "Space" &&
      !e.repeat &&
      document.activeElement.tagName !== "BUTTON" &&
      !document.querySelector("dialog[open]") // 暫停／設定視窗打開時不攔截空白鍵
    ) {
      e.preventDefault();
      onWristMotion(null);
    }
  });
  // 提供給除錯用的介面
  window.__maneki = {
    state: () => ({
      mode,
      phase,
      songKind,
      wealth,
      combo,
      counts: { ...counts },
      t: now(),
      song,
    }),
    motion: onWristMotion,
    startGame,
  };
  requestAnimationFrame(frame);

  // ================= 鏡頭：偵測手腕往前、往後彎 =================
  let cameraFailed = false, // 鏡頭開不了（沒有鏡頭或不允許）時，遊戲照樣進行（可用空白鍵或點擊測試）
    testInputUsed = false, // 是否用過點擊／空白鍵測試
    cameraOn = false,
    cameraStarting = false,
    cameraStream = null, // 鏡頭串流（結束時關掉）
    cameraStopped = false; // 已經結束：不再偵測
  // 遊戲結束時關掉鏡頭、停止偵測迴圈
  function stopCamera() {
    cameraStopped = true;
    if (cameraStream) cameraStream.getTracks().forEach((track) => track.stop());
    cameraStream = null;
    $("camDot").classList.remove("seen");
    $("camText").textContent = "鏡頭已關閉";
  }
  // 開啟鏡頭並載入 MediaPipe 手部偵測，持續判斷手腕動作
  async function startCamera() {
    if (cameraOn || cameraStarting) return;
    cameraStarting = true;
    const msg = $("msg");
    try {
      msg.textContent = "請按「允許」開啟鏡頭";
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
      });
      cameraStream = stream;
      // 鏡頭還在載入時遊戲就結束了：直接關掉
      if (cameraStopped) {
        stopCamera();
        return;
      }
      const video = $("video");
      video.srcObject = stream;
      await video.play();
      msg.textContent = "休息一下，馬上就好";
      const vision =
        await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14");
      const fileset = await vision.FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm",
      );
      const landmarker = await vision.HandLandmarker.createFromOptions(
        fileset,
        {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
          },
          runningMode: "VIDEO",
          numHands: 2,
        },
      );
      cameraOn = true;
      msg.textContent = "";
      $("camText").textContent = "鏡頭已開啟";
      let lastVideoTime = -1;
      // 每隻手的追蹤資料：依手腕位置配對（左右手標籤會在幀與幀之間跳動，不能拿來當識別）
      const tracks = [];
      const loop = () => {
        if (cameraStopped) return; // 遊戲結束後停止偵測迴圈
        if (video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;
          const result = landmarker.detectForVideo(video, performance.now());
          const hands = (result.landmarks || []).map((lm, i) => {
            const dist = (a, b) =>
              Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y);
            const palmWidth = dist(5, 17) || 1e-3;
            const handedness = (result.handedness || result.handednesses || [])[
              i
            ];
            return {
              lm,
              palmWidth,
              bend: (lm[0].y - lm[12].y) / palmWidth,
              x: lm[0].x,
              y: lm[0].y,
              label:
                handedness && handedness[0]
                  ? handedness[0].categoryName
                  : "hand",
            };
          });
          handVisible = hands.length > 0; // 給畫面上的手的感應提示使用
          $("camDot").classList.toggle("seen", hands.length > 0);
          const frameTime = performance.now() / 1000,
            matched = new Set();
          for (const h of hands) {
            // 找位置最接近、這一幀還沒配對過的追蹤資料，找不到就新增一筆
            let track = null,
              nearest = 0.3;
            for (const candidate of tracks) {
              const d = Math.hypot(candidate.x - h.x, candidate.y - h.y);
              if (!matched.has(candidate) && d < nearest) {
                nearest = d;
                track = candidate;
              }
            }
            if (!track) {
              track = {
                x: h.x,
                y: h.y,
                top: h.bend,
                low: h.bend,
                prev: null,
                move: 0,
                votes: {},
                lastSeen: frameTime,
              };
              tracks.push(track);
            }
            matched.add(track);
            track.x = h.x;
            track.y = h.y;
            track.lastSeen = frameTime;
            // 左右手標籤：最近幾幀投票，取票數最多的
            for (const key in track.votes) track.votes[key] *= 0.9;
            track.votes[h.label] = (track.votes[h.label] || 0) + 1;
            const handLabel = Object.keys(track.votes).reduce((a, b) =>
              track.votes[a] >= track.votes[b] ? a : b,
            );
            // 手腕往前彎：指尖往手腕方向下降（bend 變小）；往後彎時 bend 再上升
            track.top = Math.max(h.bend, track.top - 0.01);
            track.low = Math.min(h.bend, track.low + 0.01);
            let hit = track.top - h.bend > 0.45 || h.bend - track.low > 0.45;
            if (track.prev) {
              let moved = 0;
              for (const j of [0, 8, 12, 16])
                moved += Math.hypot(
                  h.lm[j].x - track.prev[j].x,
                  h.lm[j].y - track.prev[j].y,
                );
              track.move = track.move * 0.88 + moved / 4 / h.palmWidth;
            }
            track.prev = h.lm;
            if (track.move > 1.1) hit = true; // 或是任何明顯的手部移動也算
            if (hit) {
              track.top = track.low = h.bend;
              track.move = 0;
              onWristMotion(handLabel);
            }
          }
          // 超過 0.6 秒沒看到的手才移除（短暫偵測不到不會讓累積的動作歸零）
          for (let i = tracks.length - 1; i >= 0; i--)
            if (frameTime - tracks[i].lastSeen > 0.6) tracks.splice(i, 1);
        }
        requestAnimationFrame(loop);
      };
      loop();
    } catch (err) {
      cameraFailed = true;
      msg.textContent = "鏡頭沒開喵～請按「允許」後重新整理";
      $("camText").textContent = "鏡頭未開啟";
      console.error(err);
      setTimeout(() => {
        if (msg.textContent.startsWith("鏡頭沒開")) msg.textContent = "";
      }, 6000);
    }
    cameraStarting = false;
  }
})();
