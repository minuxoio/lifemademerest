(() => {
  /* 下面是程式本體。要改文字請改 neckStretchConfig.js，不用動這裡。 */
  const CFG = window.NECK_CONFIG;
  const T = CFG.text,
    GAME = CFG.game,
    OBJ = CFG.objects,
    KEYS = Object.keys(OBJ);
  const fill = (s, v) =>
    String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");

  const TAU = Math.PI * 2;
  const cv = document.getElementById("stage");
  const ctx = cv.getContext("2d");
  const video = document.getElementById("cam");
  const css = getComputedStyle(document.documentElement);
  const C = {};
  [
    "paper",
    "ink",
    "dot",
    "pink",
    "mint",
    "lemon",
    "sky",
    "lav",
    "on-accent",
    "body",
  ].forEach((k) => (C[k] = css.getPropertyValue("--" + k).trim()));
  C.line = C["on-accent"];
  const DARK = document.documentElement.dataset.theme === "dark";
  const OBJ_HI = "#fffdf8"; // 物件上的亮色（翅膀、色塊錯位露出的白邊）   
  const FONT = css.getPropertyValue("--font-display").trim();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const colOf = (k) => C[OBJ[k].color] || C.lemon;

  const $ = (id) => document.getElementById(id);
  const startEl = $("start"),
    doneEl = $("done"),
    hudBottom = $("hud-bottom"),
    errEl = $("err");
  const sayEl = $("say"),
    countEl = $("count"),
    guestEl = $("guest");
  const knob = $("knob"),
    zl = $("zl"),
    zr = $("zr"),
    zc = $("zc");
  const btnStart = $("btn-start"),
    lotteryEl = $("lottery"),
    resultEl = $("result");

  // ---------- 套用 neckStretchConfig.js 的文字 ----------
  document.title = T.pageTitle;
  document
    .querySelectorAll("[data-t]")
    .forEach((el) => (el.textContent = T[el.dataset.t] ?? ""));
  T.startSteps.forEach((s) => {
    const li = document.createElement("li");
    li.textContent = s;
    $("steps").append(li);
  });

  // ============================================================
  // 物件的畫法（沒放自訂圖片時使用）：黑色粗外框＋錯位的馬卡龍色塊
  // ============================================================
  function shape(g, path, col, lw) {
    g.strokeStyle = C.line;
    g.lineWidth = lw * 2;
    g.lineJoin = "round";
    g.stroke(path);
    g.fillStyle = OBJ_HI;
    g.fill(path);
    g.save();
    g.clip(path);
    g.translate(lw * 1.4, lw * 1.4);
    g.fillStyle = col;
    g.fill(path);
    g.restore();
  }
  // 耳貝（海螺）：開口朝向頭，尾端是圓圓的螺旋，沒有尖角
  function drawShell(g, s, dir, col, lw) {
    g.rotate(-dir * 0.12);
    const p = new Path2D();
    p.ellipse(0, 0, s * 0.42, s * 0.34, 0, 0, TAU);
    const sp = [
      [-0.4, -0.08, 0.22],
      [-0.58, -0.14, 0.14],
      [-0.69, -0.18, 0.08],
    ];
    sp.forEach(([x, y, r]) => {
      p.moveTo(dir * x * s + r * s, y * s);
      p.arc(dir * x * s, y * s, r * s, 0, TAU);
    });
    shape(g, p, col, lw);
    // 螺旋紋
    g.strokeStyle = C.line;
    g.lineWidth = lw * 0.8;
    g.lineCap = "round";
    [
      [-0.4, -0.08, 0.13],
      [-0.58, -0.14, 0.07],
    ].forEach(([x, y, r]) => {
      g.beginPath();
      g.arc(dir * x * s, y * s, r * s, 0, TAU * 0.7);
      g.stroke();
    });
    [-0.12, 0.02].forEach((x) => {
      g.beginPath();
      g.ellipse(dir * x * s, 0, s * 0.08, s * 0.28, 0, -Math.PI / 2, Math.PI / 2, dir < 0);
      g.stroke();
    });
    // 開口
    const m = new Path2D();
    m.ellipse(dir * s * 0.22, s * 0.04, s * 0.17, s * 0.23, 0, 0, TAU);
    g.fillStyle = OBJ_HI;
    g.fill(m);
    g.lineWidth = lw;
    g.stroke(m);
    g.fillStyle = C.pink;
    g.beginPath();
    g.ellipse(dir * s * 0.25, s * 0.06, s * 0.09, s * 0.14, 0, 0, TAU);
    g.fill();
  }
  function drawPhone(g, s, dir, col, lw) {
    g.rotate(-dir * 0.35);
    g.strokeStyle = C.line;
    g.lineWidth = lw * 0.8;
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.ellipse(
        -dir * s * 0.53,
        s * (0.36 + i * 0.09),
        s * 0.08,
        s * 0.05,
        0,
        0,
        TAU,
      );
      g.stroke();
    }
    const p = new Path2D();
    p.roundRect(-s * 0.66, -s * 0.12, s * 1.32, s * 0.26, s * 0.13);
    p.roundRect(-s * 0.74, -s * 0.02, s * 0.42, s * 0.32, s * 0.16);
    p.roundRect(s * 0.32, -s * 0.02, s * 0.42, s * 0.32, s * 0.16);
    shape(g, p, col, lw);
    g.strokeStyle = C.line;
    g.lineWidth = lw * 0.9;
    g.lineCap = "round";
    [-0.53, 0.53].forEach((x) => {
      g.beginPath();
      g.moveTo((x - 0.08) * s, s * 0.1);
      g.lineTo((x + 0.08) * s, s * 0.1);
      g.stroke();
    });
  }
  // 枕頭：四邊微微內凹的軟方塊，中間一道壓痕
  function drawPillow(g, s, dir, col, lw) {
    g.rotate(-dir * 0.14);
    const w = s * 0.62, h = s * 0.32, c = s * 0.12, k = s * 0.06;
    const p = new Path2D();
    p.moveTo(-w + c, -h);
    p.quadraticCurveTo(0, -h + k, w - c, -h);
    p.quadraticCurveTo(w, -h, w, -h + c);
    p.quadraticCurveTo(w - k, 0, w, h - c);
    p.quadraticCurveTo(w, h, w - c, h);
    p.quadraticCurveTo(0, h - k, -w + c, h);
    p.quadraticCurveTo(-w, h, -w, h - c);
    p.quadraticCurveTo(-w + k, 0, -w, -h + c);
    p.quadraticCurveTo(-w, -h, -w + c, -h);
    p.closePath();
    shape(g, p, col, lw);
    g.strokeStyle = C.line;
    g.lineWidth = lw * 0.8;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(-w * 0.45, -h * 0.15);
    g.quadraticCurveTo(0, h * 0.25, w * 0.45, -h * 0.15);
    g.stroke();
  }
  function drawDefault(g, s, dir, col, lw) {
    const p = new Path2D();
    p.arc(0, 0, s * 0.4, 0, TAU);
    shape(g, p, col, lw);
  }
  const DRAW = { phone: drawPhone, pillow: drawPillow, shell: drawShell };

  // 自訂圖片
  const IMG = {},
    IMG_PRESSED = {}; // 被頭靠上去時的圖（config 的 imagePressed）
  KEYS.forEach((k) => {
    const o = OBJ[k];
    if (o.image) {
      const im = new Image();
      im.onload = () => {
        IMG[k] = im;
        drawIcons();
      };
      im.onerror = () =>
        console.warn(
          "[夾一夾] 找不到圖片：" + o.image + "，先用程式畫的版本",
        );
      im.src = o.image;
    }
    if (o.imagePressed) {
      const ip = new Image();
      ip.onload = () => (IMG_PRESSED[k] = ip);
      ip.onerror = () =>
        console.warn("[夾一夾] 找不到圖片：" + o.imagePressed);
      ip.src = o.imagePressed;
    }
  });
  // pressed = true 時，有 imagePressed 就畫壓扁的那張
  function paintObject(g, k, s, dir, pressed) {
    if (IMG[k]) {
      const im = (pressed && IMG_PRESSED[k]) || IMG[k],
        o = OBJ[k];
      const w = s * 1.5 * (o.imageScale || 1),
        h = (w * im.naturalHeight) / im.naturalWidth;
      g.save();
      if (dir < 0 && o.flipOnRight !== false) g.scale(-1, 1);
      g.drawImage(im, -w / 2, s * 0.45 - h, w, h);
      g.restore();
    } else
      (DRAW[k] || drawDefault)(
        g,
        s,
        dir,
        colOf(k),
        Math.max(1.6, s * 0.045),
      );
  }

  // ============================================================
  // 抽籤
  // ============================================================
  const opts = KEYS.map((k) => {
    const d = document.createElement("div");
    d.className = "opt";
    d.style.setProperty("--c", `var(--${OBJ[k].color || "lemon"})`);
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const s = document.createElement("span");
    s.textContent = OBJ[k].label;
    d.append(c, s);
    lotteryEl.append(d);
    return { k, el: d, cv: c };
  });
  function drawIcons() {
    opts.forEach((o) => {
      const g = o.cv.getContext("2d");
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, 128, 128);
      g.translate(64, 62);
      paintObject(g, o.k, 80, 1);
    });
  }
  drawIcons();

  let lotteryTimer = null;
  function runLottery() {
    clearTimeout(lotteryTimer);
    const pick = Math.floor(Math.random() * KEYS.length);
    G.obj = KEYS[pick];
    btnStart.disabled = true;
    btnStart.classList.remove("ready");
    lotteryEl.classList.remove("settled");
    opts.forEach((o) => o.el.classList.remove("lit", "picked"));
    resultEl.textContent = T.lotteryPicking;
    const finish = () => {
      opts.forEach((o, i) => {
        o.el.classList.toggle("picked", i === pick);
        o.el.classList.remove("lit");
      });
      lotteryEl.classList.add("settled");
      resultEl.textContent = fill(T.lotteryResult, {
        name: OBJ[G.obj].label,
      });
      btnStart.disabled = false;
      btnStart.classList.add("ready");
      btnStart.focus();
      burstAt(
        window.innerWidth / 2,
        window.innerHeight / 2,
        colOf(G.obj),
        1,
      );
    };
    if (reduced) {
      finish();
      return;
    }
    // 越來越慢的間隔，最後一格剛好停在抽中的那個
    const delays = [];
    let d = 60;
    while (d < 420) {
      delays.push(d);
      d *= 1.13;
    }
    const n = delays.length;
    let idx =
        (((pick - (n - 1)) % KEYS.length) + KEYS.length) % KEYS.length,
      step = 0;
    const tick = () => {
      opts.forEach((o, i) => o.el.classList.toggle("lit", i === idx));
      if (step === n - 1) {
        lotteryTimer = setTimeout(finish, 380);
        return;
      }
      idx = (idx + 1) % KEYS.length;
      lotteryTimer = setTimeout(tick, delays[step++]);
    };
    lotteryTimer = setTimeout(tick, 500);
  }

  // ============================================================
  // 畫面與噪點場
  // ============================================================
  // 風格：無襯線＋顆粒光暈。人、背景、漣漪、計時圈全部用噪點堆出來，不用網點、不用模糊
  const GR = CFG.grain || {};
  const hexRGB = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const rgba = (h, a) => `rgba(${hexRGB(h).join(",")},${a})`;
  const mkCv = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  // 一整張噪點：每個像素隨機亮或不亮，左下、右上角落比較密（跟共用的 grainRipple 同一套）
  function grainLayer(d0, d1, rgb) {
    const c = mkCv(W, H),
      g = c.getContext("2d"),
      img = g.createImageData(W, H),
      d = img.data,
      R = Math.max(W, H),
      bl = [
        { x: W * 0.03, y: H * 0.98, r: R * 0.47 },
        { x: W * 0.98, y: H * 0.04, r: R * 0.42 },
      ];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let v = 0;
        for (const b of bl) {
          const dx = x - b.x,
            dy = y - b.y;
          v = Math.max(v, 1 - Math.sqrt(dx * dx + dy * dy) / b.r);
        }
        if (Math.random() < d0 + d1 * v * v) {
          const i = (y * W + x) * 4;
          d[i] = rgb[0];
          d[i + 1] = rgb[1];
          d[i + 2] = rgb[2];
          d[i + 3] = 70 + Math.random() * 185;
        }
      }
    g.putImageData(img, 0, 0);
    return c;
  }

  let W, H, DPR, cell, cols, rows, grid, bg, spark, fx, fctx;
  let GS, gw, gh, gCv, gctx, gImg, gBuf, RND;
  const synthC = document.createElement("canvas");
  const sctx = synthC.getContext("2d", { willReadFrequently: true });
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = innerWidth;
    H = innerHeight;
    cv.width = W * DPR;
    cv.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    // 人像遮罩的取樣格（看不到，只是用來決定哪裡有人）
    cell = Math.max(4, Math.min(W, H) / (GR.detail || 120));
    cols = Math.ceil(W / cell) + 1;
    rows = Math.ceil(H / cell) + 1;
    grid = new Float32Array(cols * rows);
    synthC.width = cols;
    synthC.height = rows;
    // 背景：底色＋一層很淡的細噪點
    bg = mkCv(W, H);
    const b = bg.getContext("2d");
    b.fillStyle = C.paper;
    b.fillRect(0, 0, W, H);
    b.globalAlpha = DARK ? 0.12 : 0.16;
    const bgD = GR.bg || [0.024, 0.11];
    b.drawImage(grainLayer(bgD[0], bgD[1], hexRGB(C.ink)), 0, 0);
    // 會被漣漪點亮的那層顆粒
    spark = grainLayer(0.22, 0.16, [255, 255, 255]);
    fx = mkCv(W, H);
    fctx = fx.getContext("2d");
    // 人物、計時圈的噪點緩衝區（每 GS px 一顆）
    GS = Math.max(1, GR.size || 2);
    gw = Math.ceil(W / GS);
    gh = Math.ceil(H / GS);
    gCv = mkCv(gw, gh);
    gctx = gCv.getContext("2d");
    gImg = gctx.createImageData(gw, gh);
    gBuf = new Uint32Array(gImg.data.buffer);
    RND = new Float32Array(gw * gh * 2);
    for (let i = 0; i < RND.length; i++) RND[i] = Math.random();
  }
  let resizeT;
  addEventListener("resize", () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(resize, 150);
  });
  resize();

  // 漣漪：往外擴散的一圈發亮顆粒
  const ripples = [];
  function burstAt(x, y, c, power) {
    if (reduced) return;
    ripples.push({
      x,
      y,
      c,
      t: 0,
      speed: 380 + 260 * power,
      w: 22 + 30 * power,
      a: 0.55 + 0.45 * power,
      life: 1.2 + 0.9 * power,
    });
  }

  // ---------- 姿勢資料 ----------
  const pose = {
    ok: false,
    eL: { x: 0, y: 0 },
    eR: { x: 0, y: 0 },
    aL: { x: 0, y: 0 },
    aR: { x: 0, y: 0 },
    sL: { x: 0, y: 0 },
    sR: { x: 0, y: 0 },
  };
  let tilt = 0; // 正值＝頭往使用者的左肩（畫面左側）歪
  function setPt(p, q, k) {
    p.x = lerp(p.x, q.x, k);
    p.y = lerp(p.y, q.y, k);
  }
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function computeTilt() {
    const rollE = Math.atan2(
      pose.eR.y - pose.eL.y,
      pose.eR.x - pose.eL.x,
    );
    const rollS = Math.atan2(
      pose.sR.y - pose.sL.y,
      pose.sR.x - pose.sL.x,
    );
    return ((rollS - rollE) * 180) / Math.PI;
  }

  // ---------- 鏡頭＋MediaPipe ----------
  let landmarker = null,
    lastVT = -1,
    running = false,
    maskFails = 0,
    useSynth = false;
  const MP =
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
  function cover() {
    const vw = video.videoWidth || 640,
      vh = video.videoHeight || 480;
    // 人物大小與位置（neckStretchConfig.js 的 person）
    const k = (CFG.person && CFG.person.scale) || 1;
    const up = ((CFG.person && CFG.person.moveUp) || 0) * H;
    const s = Math.max(W / vw, H / vh) * k;
    return {
      dw: vw * s,
      dh: vh * s,
      ox: (W - vw * s) / 2,
      oy: (H - vh * s) / 2 - up,
    };
  }
  function onResult(res) {
    const cv_ = cover();
    const toS = (l) => ({
      x: cv_.ox + (1 - l.x) * cv_.dw,
      y: cv_.oy + l.y * cv_.dh,
    });
    // 人像遮罩 → 取樣格
    let maskOK = false;
    const mask = res.segmentationMasks && res.segmentationMasks[0];
    if (mask && !useSynth) {
      try {
        const data = mask.getAsFloat32Array(),
          mw = mask.width,
          mh = mask.height;
        let sum = 0;
        for (let j = 0; j < rows; j++) {
          const my = Math.floor(((j * cell - cv_.oy) / cv_.dh) * mh);
          for (let i = 0; i < cols; i++) {
            const mx = Math.floor((1 - (i * cell - cv_.ox) / cv_.dw) * mw);
            const val =
              mx >= 0 && mx < mw && my >= 0 && my < mh
                ? data[my * mw + mx]
                : 0;
            const k = j * cols + i;
            grid[k] = lerp(grid[k], val, 0.55);
            sum += val;
          }
        }
        maskOK = sum > 20;
      } catch (e) {
        maskOK = false;
      }
    }
    const L = res.landmarks && res.landmarks[0];
    if (
      !L ||
      (L[11].visibility ?? 1) < 0.4 ||
      (L[12].visibility ?? 1) < 0.4
    ) {
      pose.ok = false;
      return;
    }
    // 有偵測到人但遮罩一直是空的 → 改用姿勢點畫出的剪影
    if (!useSynth) {
      maskFails = maskOK ? 0 : maskFails + 1;
      if (maskFails > 25) {
        useSynth = true;
        console.warn("[夾一夾] 人像遮罩無法使用，改用姿勢點剪影");
      }
    }
    const e1 = toS(L[2]),
      e2 = toS(L[5]),
      a1 = toS(L[7]),
      a2 = toS(L[8]),
      s1 = toS(L[11]),
      s2 = toS(L[12]);
    const k = pose.ok ? 0.5 : 1;
    setPt(pose.eL, e1.x < e2.x ? e1 : e2, k);
    setPt(pose.eR, e1.x < e2.x ? e2 : e1, k);
    setPt(pose.aL, a1.x < a2.x ? a1 : a2, k);
    setPt(pose.aR, a1.x < a2.x ? a2 : a1, k);
    setPt(pose.sL, s1.x < s2.x ? s1 : s2, k);
    setPt(pose.sR, s1.x < s2.x ? s2 : s1, k);
    pose.ok = true;
  }
  // 備用剪影：用耳朵、眼睛、肩膀的位置畫出頭和肩
  function synthBody() {
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, cols, rows);
    if (!pose.ok) {
      for (let i = 0; i < grid.length; i++) grid[i] *= 0.8;
      return;
    }
    sctx.setTransform(1 / cell, 0, 0, 1 / cell, 0, 0);
    sctx.fillStyle = "#000";
    const hc = mid(pose.aL, pose.aR),
      ew = Math.max(dist(pose.aL, pose.aR), 20);
    const roll = Math.atan2(pose.eR.y - pose.eL.y, pose.eR.x - pose.eL.x);
    const sm = mid(pose.sL, pose.sR),
      sw = dist(pose.sL, pose.sR);
    sctx.beginPath();
    sctx.ellipse(
      hc.x,
      hc.y - ew * 0.12,
      ew * 0.62,
      ew * 0.78,
      roll,
      0,
      TAU,
    );
    sctx.fill();
    sctx.lineCap = "round";
    sctx.lineWidth = ew * 0.55;
    sctx.strokeStyle = "#000";
    sctx.beginPath();
    sctx.moveTo(hc.x, hc.y + ew * 0.3);
    sctx.lineTo(sm.x, sm.y);
    sctx.stroke();
    sctx.beginPath();
    sctx.ellipse(
      sm.x,
      sm.y + sw * 0.3,
      sw * 0.66,
      sw * 0.34,
      0,
      Math.PI,
      TAU,
    );
    sctx.fill();
    sctx.fillRect(sm.x - sw * 0.66, sm.y + sw * 0.3, sw * 1.32, H);
    const img = sctx.getImageData(0, 0, cols, rows).data;
    for (let i = 0; i < grid.length; i++)
      grid[i] = lerp(grid[i], img[i * 4 + 3] / 255, 0.6);
  }

  async function start() {
    btnStart.disabled = true;
    btnStart.classList.remove("ready");
    btnStart.textContent = T.loading;
    errEl.hidden = true;
    if (window.XiuxingFrame) {
      hudBottom.hidden = false;
      say(T.loading);
    }
    let stream;
    try {
      if (!landmarker) {
        if (
          !navigator.mediaDevices ||
          !navigator.mediaDevices.getUserMedia
        )
          throw new Error("nomedia");
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480, facingMode: "user" },
          audio: false,
        });
        video.srcObject = stream;
        await video.play();
        const vision = await import(MP + "/vision_bundle.mjs");
        const files = await vision.FilesetResolver.forVisionTasks(
          MP + "/wasm",
        );
        // 用 CPU 跑，人像遮罩在各家電腦上比較穩定
        landmarker = await vision.PoseLandmarker.createFromOptions(
          files,
          {
            baseOptions: {
              modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
              delegate: "CPU",
            },
            runningMode: "VIDEO",
            numPoses: 1,
            outputSegmentationMasks: true,
          },
        );
      }
      startEl.hidden = true;
      hudBottom.hidden = false;
      countEl.hidden = false;
      guestEl.hidden = false;
      btnPause.hidden = false;
      guestEl.textContent = fill(T.guestTag, { name: OBJ[G.obj].label });
      guestEl.style.setProperty(
        "--c",
        `var(--${OBJ[G.obj].color || "lemon"})`,
      );
      running = true;
      resetGame();
    } catch (e) {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      landmarker = null;
      errEl.textContent =
        e && e.name === "NotAllowedError" ? T.errDenied : T.errOther;
      errEl.hidden = false;
      btnStart.disabled = false;
      if (window.XiuxingFrame) {
        // 鏡頭／偵測失敗：顯示這頁原本的卡片（有錯誤說明和重試按鈕）
        hudBottom.hidden = true;
        startEl.hidden = false;
      }
      console.error(e);
    }
    btnStart.textContent = T.startButton;
  }

  // ============================================================
  // 遊戲
  // ============================================================
  const LOOK = CFG.objectLook || {};
  const TARGET = GAME.targetDeg,
    HOLD = GAME.holdSeconds,
    TOTAL = GAME.total,
    RETURN = GAME.returnDeg || 10;
  const G = {
    obj: KEYS[0],
    seq: [],
    side: "L",
    reps: 0,
    hold: 0,
    phase: "idle",
    t: 0,
    pop: 0,
    p: 0,
    upright: 0,
    glow: 0,
  };

  // 隨機左右：兩邊次數一樣多，同一邊不會連續超過 maxSameSide 次
  function makeSides() {
    const maxRun = GAME.maxSameSide || 2;
    for (let tries = 0; tries < 200; tries++) {
      const a = [];
      for (let i = 0; i < TOTAL; i++) a.push(i < TOTAL / 2 ? "L" : "R");
      if (TOTAL % 2) a[TOTAL - 1] = Math.random() < 0.5 ? "L" : "R";
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      let run = 1,
        ok = true;
      for (let i = 1; i < a.length; i++) {
        run = a[i] === a[i - 1] ? run + 1 : 1;
        if (run > maxRun) {
          ok = false;
          break;
        }
      }
      if (ok) return a;
    }
    return Array.from({ length: TOTAL }, (_, i) => (i % 2 ? "R" : "L"));
  }
  // 每一輪換不同的字：neckStretchConfig.js 裡寫成 [ "…", "…" ] 清單時，會打亂順序輪流用，用完才會重複
  const decks = {};
  function draw(key, v) {
    const list = Array.isArray(v) ? v.filter((x) => x !== "") : [v];
    if (list.length <= 1) return list[0] ?? "";
    let d = decks[key];
    if (!d || d.src !== v || !d.left.length) {
      const prev = d && d.last;
      const left = list.slice();
      for (let i = left.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [left[i], left[j]] = [left[j], left[i]];
      }
      if (left.length > 1 && left[left.length - 1] === prev)
        [left[0], left[left.length - 1]] = [left[left.length - 1], left[0]];
      d = decks[key] = { src: v, left, last: prev };
    }
    d.last = d.left.pop();
    return d.last;
  }
  function newRoundText() {
    const o = OBJ[G.obj];
    G.txt = {
      ask: draw(G.obj + ".ask", o.ask),
      win: draw(G.obj + ".win", o.win),
      hold: draw("holding", T.holding),
      ret: draw("returnCenter", T.returnCenter),
    };
  }
  function resetGame() {
    G.seq = makeSides();
    Object.assign(G, {
      side: G.seq[0],
      reps: 0,
      hold: 0,
      phase: "ask",
      t: 0,
      pop: 0,
      glow: 0,
    });
    newRoundText();
    doneEl.hidden = true;
    updateCount();
  }
  let moveAcc = 0,
    prevTilt = 0;
  function update(dt) {
    G.pop = Math.min(1, G.pop + dt * 2.2);
    if (pose.ok) tilt = lerp(tilt, computeTilt(), 1 - Math.exp(-dt * 10));
    // 頭動得夠多，就在頭的位置激起一圈小漣漪
    moveAcc += Math.abs(tilt - prevTilt);
    prevTilt = tilt;
    if (moveAcc > 7 && pose.ok) {
      moveAcc = 0;
      const h = mid(pose.eL, pose.eR);
      burstAt(h.x, h.y, C.lav, 0);
    }

    const want = G.side === "L" ? tilt : -tilt;
    G.p = clamp(want / TARGET, 0, 1);
    const side = G.side === "L" ? T.sideLeft : T.sideRight;
    const o = OBJ[G.obj];

    if (G.phase === "ask") {
      if (!pose.ok) {
        G.hold = Math.max(0, G.hold - dt);
        say(T.noBody);
      } else {
        if (want >= TARGET && G.pop > 0.9) G.hold += dt;
        else G.hold = Math.max(0, G.hold - dt * 1.5);
        say(
          G.hold > 0.15
            ? fill(G.txt.hold, { n: Math.ceil(HOLD - G.hold), side })
            : fill(G.txt.ask, { side }),
        );
        if (G.hold >= HOLD) {
          G.phase = "win";
          G.t = 0;
          G.reps++;
          updateCount();
          say(fill(G.txt.win, { side }));
          const a = objAnchor();
          burstAt(a.x, a.y, colOf(G.obj), 1);
        }
      }
    } else if (G.phase === "win") {
      G.t += dt;
      if (G.t > 1.7) {
        if (G.reps >= TOTAL) {
          G.phase = "done";
          showDone();
        } else {
          G.phase = "reset";
          G.upright = 0;
          G.t = 0;
          say(fill(G.txt.ret, { side }));
        }
      }
    } else if (G.phase === "reset") {
      // 回正：頭在「正中區」裡停一下就算，偵測不準時等太久也會自動繼續
      G.t += dt;
      G.upright =
        Math.abs(tilt) < RETURN
          ? G.upright + dt
          : Math.max(0, G.upright - dt * 0.5);
      if (G.upright > 0.3 || G.t > (GAME.returnMaxWait || 4)) {
        G.side = G.seq[G.reps] || "L";
        newRoundText();
        G.phase = "ask";
        G.hold = 0;
        G.pop = 0;
      }
    }
    const zoneW = (1 - TARGET / 30) * 50;
    zl.style.width = zr.style.width = zoneW + "%";
    zc.style.width = (RETURN / 30) * 100 + "%";
    zc.classList.toggle("on", G.phase === "reset");
    knob.style.left = 50 - clamp(tilt / 30, -1, 1) * 50 + "%";
    zl.classList.toggle("on", G.side === "L" && G.phase === "ask");
    zr.classList.toggle("on", G.side === "R" && G.phase === "ask");
  }

  function objAnchor() {
    const sh = G.side === "L" ? pose.sL : pose.sR;
    const sw = dist(pose.sL, pose.sR);
    const size = Math.max(56, sw * 0.27 * (LOOK.size || 1));
    const dir = G.side === "L" ? 1 : -1;
    return { x: sh.x + dir * sw * 0.06, y: sh.y - size * 0.5, size, dir };
  }

  // ============================================================
  // 繪製噪點場：人、漣漪、計時圈全部用一顆顆噪點堆出來
  // （緩衝區在 resize 時建好，每一幀重複使用，避免記憶體越用越多）
  // ============================================================
  const pack = (h, a) => {
    const [r, g, b] = hexRGB(h);
    return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
  };
  let rndOff = 0,
    boilT = 0;
  function drawField() {
    const active = running && pose.ok;
    const objCol = colOf(G.obj);

    // 頭的位置（頭附近的背景顆粒會微微亮起來）
    let hx = 0,
      hy = 0,
      hR = 0;
    if (active) {
      const h = mid(pose.aL, pose.aR);
      hx = h.x;
      hy = h.y;
      hR = Math.max(60, dist(pose.sL, pose.sR) * 0.7);
    }

    // ① 顆粒光暈：漣漪、頭附近的那一圈背景顆粒亮起來，帶上顏色
    if (ripples.length || hR) {
      fctx.globalCompositeOperation = "source-over";
      fctx.clearRect(0, 0, W, H);
      for (const rp of ripples) {
        const R = rp.speed * rp.t,
          band = rp.w * 2.5,
          o = R + band,
          a = (GR.rippleGlow ?? 0.7) * rp.a * (1 - rp.t / rp.life);
        const g = fctx.createRadialGradient(rp.x, rp.y, Math.max(0, R - band), rp.x, rp.y, o);
        g.addColorStop(0, rgba(rp.c, 0));
        g.addColorStop(0.5, rgba(rp.c, a));
        g.addColorStop(1, rgba(rp.c, 0));
        fctx.fillStyle = g;
        fctx.fillRect(rp.x - o, rp.y - o, o * 2, o * 2);
      }
      if (hR) {
        const o = hR * 1.4,
          g = fctx.createRadialGradient(hx, hy, 0, hx, hy, o);
        g.addColorStop(0, rgba(C.ink, GR.headGlow ?? 0.22));
        g.addColorStop(1, rgba(C.ink, 0));
        fctx.fillStyle = g;
        fctx.fillRect(hx - o, hy - o, o * 2, o * 2);
      }
      fctx.globalCompositeOperation = "destination-in";
      fctx.drawImage(spark, 0, 0);
      ctx.drawImage(fx, 0, 0, W, H);
    }

    // 計時圈：夾住的時間越久，染上客人顏色的顆粒越多（畫在人的前面）
    let ring = null;
    if (active && ((G.phase === "ask" && G.pop > 0.9) || G.phase === "win")) {
      const a = objAnchor();
      ring = {
        x: a.x,
        y: a.y,
        r1: a.size * 0.82,
        r2: a.size * 1.12,
        prog: G.phase === "win" ? 1 : clamp(G.hold / HOLD, 0, 1),
      };
    }

    // 噪點會慢慢「沸騰」：每隔一小段時間換一組亂數
    const tNow = performance.now();
    if (!reduced && tNow - boilT > (GR.boil ?? 0.09) * 1000) {
      boilT = tNow;
      rndOff = Math.floor(Math.random() * gw * gh);
    }

    // ② 人物：有人的地方撒噪點，越裡面越密、邊緣自然散開
    const dens = GR.density ?? 0.75,
      fadeAmt = GR.fade ?? 0.6;
    const cBody = hexRGB(C.body),
      cHi = hexRGB(DARK ? OBJ_HI : C.body),
      hiPart = DARK ? 0.85 : 2; // 最亮的那 15% 顆粒用白色，像光
    const pRing = pack(objCol, 255),
      pTrackBg = pack(C.ink, 110),
      pTrackBody = pack(C.paper, 200);
    const invC = GS / cell;
    gBuf.fill(0);
    let idx = 0;
    for (let gy = 0; gy < gh; gy++) {
      const y = gy * GS;
      // 黑底：從頭往下慢慢變稀、融進黑色；白底：越往下越密
      const fade = DARK
        ? 1 - fadeAmt * clamp((y / H - 0.3) / 0.7, 0, 1)
        : 0.72 + 0.28 * (y / H);
      const fy = y / cell,
        j0 = Math.min(rows - 1, fy | 0),
        j1 = Math.min(rows - 1, j0 + 1),
        ty = fy - j0,
        r0 = j0 * cols,
        r1 = j1 * cols;
      const ringRow = ring && Math.abs(y - ring.y) < ring.r2;
      for (let gx = 0; gx < gw; gx++, idx++) {
        const fxx = gx * invC,
          i0 = Math.min(cols - 1, fxx | 0),
          i1 = Math.min(cols - 1, i0 + 1),
          tx = fxx - i0;
        const top = grid[r0 + i0] + (grid[r0 + i1] - grid[r0 + i0]) * tx,
          bot = grid[r1 + i0] + (grid[r1 + i1] - grid[r1 + i0]) * tx,
          m = top + (bot - top) * ty;
        const rnd = RND[idx + rndOff];

        if (ringRow) {
          const dx = gx * GS - ring.x,
            dy = y - ring.y;
          if (dx < ring.r2 && dx > -ring.r2) {
            const d = Math.sqrt(dx * dx + dy * dy);
            if (d > ring.r1 && d < ring.r2) {
              const ang = ((Math.atan2(dx, -dy) + TAU) % TAU) / TAU;
              if (ang <= ring.prog) {
                if (rnd < 0.8) gBuf[idx] = pRing;
              } else if (rnd < 0.2) {
                gBuf[idx] = m > 0.3 ? pTrackBody : pTrackBg;
              }
              continue;
            }
          }
        }

        if (m > 0.03) {
          const p = dens * Math.pow(m, 1.3) * fade;
          if (rnd < p) {
            const q = rnd / p,
              c = q > hiPart ? cHi : cBody,
              a = (110 + 145 * q) | 0;
            gBuf[idx] = ((a << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
          }
        }
      }
    }
    gctx.putImageData(gImg, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(gCv, 0, 0, gw * GS, gh * GS);
    ctx.imageSmoothingEnabled = true;
  }

  function easeBack(t) {
    const c = 1.7;
    t -= 1;
    return 1 + t * t * ((c + 1) * t + c);
  }
  function drawObject() {
    if (!running || !pose.ok || (G.phase !== "ask" && G.phase !== "win"))
      return;
    const { x, y, size, dir } = objAnchor();
    const pop = G.phase === "win" ? 1 : easeBack(G.pop);
    const bob =
      G.phase === "ask" && G.p < 0.5
        ? Math.sin(performance.now() / 240) * size * 0.04
        : 0;
    // 壓扁：頭越靠近越扁；夾住時再加一點抖動
    const amt = LOOK.squash ?? 0.45;
    const jig =
      G.phase === "ask" && G.hold > 0
        ? Math.sin(performance.now() / 55) * 0.03
        : 0;
    const sq = G.phase === "win" ? Math.max(0, 1 - G.t * 3) : G.p;
    ctx.save();
    ctx.translate(x, y + bob + size * 0.4);
    ctx.scale(
      pop * (1 + amt * 0.7 * sq + jig),
      pop * (1 - amt * sq - jig),
    );
    ctx.translate(0, -size * 0.4);
    // 頭靠得夠近（或已經完成）時，換成「被壓住」的圖
    const pressed = G.phase === "win" || G.p > 0.6;
    paintObject(ctx, G.obj, size, dir, pressed);
    ctx.restore();
    if (G.phase === "win")
      bubble(x + dir * size * 0.2, y - size * 1.25, fill(G.txt.win, {}), size);
  }
  function bubble(x, y, text, size) {
    const fs = clamp(size * 0.3, 15, 26);
    ctx.font = `700 ${fs}px ${FONT}`;
    const w = ctx.measureText(text).width + fs * 1.4,
      h = fs * 2;
    const bx = clamp(x - w / 2, 12, W - w - 12),
      by = Math.max(12, y - h);
    const tx = clamp(x, bx + h / 2, bx + w - h / 2);
    const sc = easeBack(Math.min(1, G.t * 5));
    ctx.save();
    ctx.translate(bx + w / 2, by + h);
    ctx.scale(sc, sc);
    ctx.translate(-(bx + w / 2), -(by + h));
    ctx.fillStyle = C.paper;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.roundRect(bx, by, w, h, h / 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(tx, by + h + 9, 4, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(tx + 6, by + h + 18, 2.5, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = C.ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, bx + w / 2, by + h / 2 + 1);
    ctx.restore();
  }

  // ---------- DOM ----------
  let lastSay = "";
  function say(t) {
    if (t !== lastSay) {
      sayEl.textContent = t;
      lastSay = t;
    }
  }
  function updateCount() {
    countEl.textContent = String(G.reps);
    const sm = document.createElement("small");
    sm.textContent = "/" + TOTAL;
    countEl.append(sm);
  }
  function showDone() {
    if (window.XiuxingFrame) {
      XiuxingFrame.complete();
      return;
    }
    $("done-badge").textContent = T.badgePrefix + OBJ[G.obj].badge;
    $("done-title").textContent = fill(T.doneTitle, { total: TOTAL });
    doneEl.hidden = false;
    $("btn-again").focus();
  }
  btnStart.addEventListener("click", start);
  $("btn-again").addEventListener("click", () => {
    running = false;
    G.phase = "idle";
    doneEl.hidden = true;
    hudBottom.hidden = true;
    countEl.hidden = true;
    guestEl.hidden = true;
    $("btn-pause").hidden = true;
    startEl.hidden = false;
    runLottery();
  });

  // ---------- 暫停 ----------
  let paused = false;
  const pauseEl = $("pause"),
    btnPause = $("btn-pause");
  btnPause.setAttribute("aria-label", T.pauseLabel || "暫停");
  btnPause.title = T.pauseLabel || "暫停";
  btnPause.addEventListener("click", () => {
    if (!running || paused) return;
    paused = true;
    pauseEl.hidden = false;
    $("btn-resume").focus();
  });
  $("btn-resume").addEventListener("click", () => {
    paused = false;
    pauseEl.hidden = true;
    last = performance.now();
    btnPause.focus();
  });

  // ---------- 主迴圈 ----------
  let last = performance.now(),
    idleT = 0,
    lastDetect = 0;
  function frame(t) {
    if (paused) {
      last = t;
      requestAnimationFrame(frame);
      return;
    } // 暫停時畫面停住
    // 共同規範的底部進度列：這一下夾住了幾秒、完成幾次
    if (window.XiuxingFrame && running)
      XiuxingFrame.setProgress(G.phase === "win" ? HOLD : G.hold, {
        duration: HOLD,
        count: G.reps,
        goal: TOTAL,
      });
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    // 偵測最多每秒 30 次，避免電腦負擔太重
    if (
      landmarker &&
      video.readyState >= 2 &&
      video.currentTime !== lastVT &&
      t - lastDetect > 32
    ) {
      lastVT = video.currentTime;
      lastDetect = t;
      try {
        landmarker.detectForVideo(video, t, onResult);
      } catch (e) {
        console.error(e);
      }
    }
    if (useSynth) synthBody();
    if (running) update(dt);
    else if ((idleT += dt) > 2.4) {
      idleT = 0;
      burstAt(
        Math.random() * W,
        Math.random() * H,
        Math.random() < 0.5 ? C.lav : C.mint,
        0,
      );
    }
    for (let i = ripples.length - 1; i >= 0; i--) {
      ripples[i].t += dt;
      if (ripples[i].t > ripples[i].life) ripples.splice(i, 1);
    }
    ctx.drawImage(bg, 0, 0, W, H);
    drawField();
    drawObject();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  runLottery();
  if (!window.XiuxingFrame) startEl.hidden = false;

  // 給共用開始／結束畫面呼叫
  window.NeckGame = {
    start: () => {
      if (!G.obj) G.obj = KEYS[Math.floor(Math.random() * KEYS.length)];
      start();
    },
    pause: () => {
      paused = true;
    },
    resume: () => {
      paused = false;
    },
  };
})();
