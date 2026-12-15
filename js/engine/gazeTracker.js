/* =====================================================================
   視線追蹤（GazeTracker）
   用鏡頭 + MediaPipe Face Landmarker 估計「眼睛正在看螢幕的哪裡」。

   怎麼估：
   1. 每一幀取虹膜在眼眶裡的位置（左右、上下）、眼球轉動的表情係數、頭的角度和位置
   2. 校正時請使用者依序看幾個點，記下「看那個點時的特徵」
   3. 用最小平方法算出「特徵 → 螢幕座標」的對應，之後每一幀就能換算成螢幕上的點
   4. 再用 One Euro 濾波把抖動壓下來（慢慢看時很穩，快速掃視時跟得上）

   限制：一般筆電鏡頭的精準度大約是螢幕寬度的 5～10%，
         校正時頭不要動、光線充足、臉正對鏡頭，準度會好很多。

   用法：
     await GazeTracker.start(videoElement)        // 開鏡頭、載入模型
     GazeTracker.calibrate(points, onPoint)       // 依序看 points（螢幕座標），回傳 Promise
     GazeTracker.gaze                             // { x, y, ok }：目前看的位置（ok=false 代表看不到臉或還沒校正）
     GazeTracker.stop()                           // 關鏡頭
     GazeTracker.recenter([x, y])                 // 快速置中：看著 (x, y) 一下，修正整體偏移
     GazeTracker.onTripleBlink = fn               // 快速眨眼三下時呼叫 fn
   ===================================================================== */
(() => {
  const MP_VER = "0.10.14";
  const MP_URLS = [
    `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}`,
    `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/+esm`,
    `https://unpkg.com/@mediapipe/tasks-vision@${MP_VER}/vision_bundle.mjs`,
  ];
  const MP_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/wasm`;
  const MP_MODEL =
    "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

  // 臉部關鍵點編號（MediaPipe 478 點）
  const EYE_R = { a: 33, b: 133, up: 159, down: 145, iris: 468 }; // 畫面左邊那隻眼睛
  const EYE_L = { a: 362, b: 263, up: 386, down: 374, iris: 473 };

  let video = null,
    stream = null,
    landmarker = null,
    running = false,
    lastVideoTime = -1;
  let feat = null; // 最新一幀的特徵
  let smoothFeat = null;
  let faceSeenAt = 0;
  let model = null; // 校正後的對應係數
  let collecting = null; // 校正中收集樣本用

  const gaze = { x: innerWidth / 2, y: innerHeight / 2, ok: false, raw: null };

  /* ---------- One Euro 濾波：慢的時候很穩、快的時候跟得上 ---------- */
  function oneEuro(minCutoff, beta, dCutoff = 1) {
    let x = null,
      dx = 0,
      t = 0;
    const alpha = (cut, dt) => 1 / (1 + 1 / (2 * Math.PI * cut * dt));
    return (v, now) => {
      if (x === null) {
        x = v;
        t = now;
        return v;
      }
      const dt = Math.max(1e-3, (now - t) / 1000);
      t = now;
      const d = (v - x) / dt;
      dx += alpha(dCutoff, dt) * (d - dx);
      const cut = minCutoff + beta * Math.abs(dx);
      x += alpha(cut, dt) * (v - x);
      return x;
    };
  }
  let fx = oneEuro(0.6, 0.006),
    fy = oneEuro(0.6, 0.006);

  /* ---------- 載入 ---------- */
  async function loadVision() {
    let lastErr;
    for (const url of MP_URLS) {
      try {
        const m = await import(url);
        const lib = m.FaceLandmarker ? m : m.default;
        if (lib && lib.FaceLandmarker) return lib;
      } catch (e) {
        lastErr = e;
        console.warn("載入失敗：", url, e);
      }
    }
    throw lastErr || new Error("找不到 FaceLandmarker");
  }

  async function start(videoEl) {
    video = videoEl;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const e = new Error("這個開啟方式不能用鏡頭（請用 Live Server 開啟）");
      e.name = "NoMediaDevices";
      throw e;
    }
    if (!stream) {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
        audio: false,
      });
      video.srcObject = stream;
      await video.play();
    }
    if (!landmarker) {
      const { FaceLandmarker, FilesetResolver } = await loadVision();
      const fs = await FilesetResolver.forVisionTasks(MP_WASM);
      const opts = (d) => ({
        baseOptions: { modelAssetPath: MP_MODEL, delegate: d },
        runningMode: "VIDEO",
        numFaces: 1,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
      });
      try {
        landmarker = await FaceLandmarker.createFromOptions(fs, opts("GPU"));
      } catch {
        landmarker = await FaceLandmarker.createFromOptions(fs, opts("CPU"));
      }
    }
    running = true;
    requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
    if (video) video.srcObject = null;
  }

  /* ---------- 每一幀：取特徵 ---------- */
  function eyeRatio(lm, e) {
    // 以眼角為基準，量虹膜往左右、上下偏了多少（用眼睛寬度當單位，臉遠近不影響）
    const A = lm[e.a],
      B = lm[e.b],
      I = lm[e.iris];
    const ux = B.x - A.x,
      uy = B.y - A.y,
      w = Math.hypot(ux, uy) || 1e-6;
    const nx = ux / w,
      ny = uy / w;
    const mx = (A.x + B.x) / 2,
      my = (A.y + B.y) / 2;
    const dx = I.x - mx,
      dy = I.y - my;
    const open = Math.hypot(lm[e.up].x - lm[e.down].x, lm[e.up].y - lm[e.down].y) / w;
    return { h: (dx * nx + dy * ny) / w, v: (-dx * ny + dy * nx) / w, open };
  }

  function loop() {
    if (!running) return;
    requestAnimationFrame(loop);
    if (!landmarker || video.readyState < 2 || video.currentTime === lastVideoTime) return;
    lastVideoTime = video.currentTime;
    const now = performance.now();
    let res;
    try {
      res = landmarker.detectForVideo(video, now);
    } catch (e) {
      return;
    }
    const lm = res.faceLandmarks && res.faceLandmarks[0];
    if (!lm || lm.length < 478) {
      if (now - faceSeenAt > 700) gaze.ok = false;
      return;
    }
    faceSeenAt = now;
    const r = eyeRatio(lm, EYE_R),
      l = eyeRatio(lm, EYE_L);
    const bs = {};
    const cats = res.faceBlendshapes && res.faceBlendshapes[0] && res.faceBlendshapes[0].categories;
    if (cats) for (const c of cats) bs[c.categoryName] = c.score;
    const blink = ((bs.eyeBlinkLeft || 0) + (bs.eyeBlinkRight || 0)) / 2 > 0.45 || (r.open + l.open) / 2 < 0.12;
    // 眼球轉動的表情係數（MediaPipe 自己估的看左右上下）
    const lookH = ((bs.eyeLookOutLeft || 0) - (bs.eyeLookInLeft || 0) + (bs.eyeLookInRight || 0) - (bs.eyeLookOutRight || 0)) / 2;
    const lookV = ((bs.eyeLookUpLeft || 0) + (bs.eyeLookUpRight || 0) - (bs.eyeLookDownLeft || 0) - (bs.eyeLookDownRight || 0)) / 2;
    // 頭的角度與位置（4×4 矩陣，直行排列）
    const M = res.facialTransformationMatrixes && res.facialTransformationMatrixes[0] && res.facialTransformationMatrixes[0].data;
    const yaw = M ? M[8] : 0,
      pitch = M ? M[9] : 0,
      tx = M ? M[12] : 0,
      ty = M ? M[13] : 0;
    // 特徵：0 虹膜左右、1 虹膜上下、2 眼睛張開程度（往下看時眼皮會垂）、3 左右轉動係數、4 上下轉動係數、
    //       5 頭左右轉、6 頭上下點、7 頭左右位置、8 頭上下位置
    const raw = [(r.h + l.h) / 2, (r.v + l.v) / 2, (r.open + l.open) / 2, lookH, lookV, yaw, pitch, tx, ty];
    // 輕微平均前後幾幀，壓掉單幀的雜訊
    smoothFeat = smoothFeat ? smoothFeat.map((v, i) => v + (raw[i] - v) * 0.55) : raw;
    feat = { v: smoothFeat.slice(), blink, t: now };
    trackBlinks(blink, now);
    if (collecting && !blink) collecting.push(feat.v.slice());
    if (model && !blink) {
      const p = predict(feat.v);
      gaze.raw = p;
      gaze.x = fx(p[0], now);
      gaze.y = fy(p[1], now);
      gaze.ok = true;
    }
  }

  /* ---------- 校正：特徵 → 螢幕座標 ----------
     左右（x）和上下（y）分開算，各自只用跟它有關的特徵，資料少時比較不會亂猜：
       x ← 虹膜左右、左右轉動係數、頭左右轉、頭左右位置、虹膜左右的平方（邊緣比較不線性）
       y ← 虹膜上下、眼睛張開程度、上下轉動係數、頭上下點、頭上下位置、虹膜上下的平方      */
  const X_FEATS = [0, 3, 5, 7],
    Y_FEATS = [1, 2, 4, 6, 8];
  // 每個特徵的最小尺度（避免校正時幾乎沒變動的特徵被放大成雜訊）
  const FLOOR = [0.02, 0.02, 0.03, 0.05, 0.05, 0.03, 0.03, 1.0, 1.0];
  function rowOf(f, idx, sq, st) {
    const r = [1];
    for (const i of idx) r.push((f[i] - st.mean[i]) / st.sd[i]);
    const z = (f[sq] - st.mean[sq]) / st.sd[sq];
    r.push(z * z * 0.5);
    return r;
  }
  function ridge(rows, ys, lam) {
    const m = rows[0].length;
    const A = Array.from({ length: m }, () => new Array(m).fill(0)),
      b = new Array(m).fill(0);
    rows.forEach((r, k) => {
      for (let i = 0; i < m; i++) {
        b[i] += r[i] * ys[k];
        for (let j = 0; j < m; j++) A[i][j] += r[i] * r[j];
      }
    });
    for (let i = 1; i < m; i++) A[i][i] += lam;
    return solve(A, b);
  }
  function fit(samples) {
    const k = FLOOR.length,
      n = samples.length;
    const mean = new Array(k).fill(0),
      sd = new Array(k).fill(0);
    for (const s of samples) s.f.forEach((v, i) => (mean[i] += v / n));
    for (const s of samples) s.f.forEach((v, i) => (sd[i] += (v - mean[i]) ** 2 / n));
    for (let i = 0; i < k; i++) sd[i] = Math.max(Math.sqrt(sd[i]), FLOOR[i]);
    const st = { mean, sd };
    const lam = Math.max(1, n * 0.01);
    const wx = ridge(samples.map((s) => rowOf(s.f, X_FEATS, 0, st)), samples.map((s) => s.x), lam);
    const wy = ridge(samples.map((s) => rowOf(s.f, Y_FEATS, 1, st)), samples.map((s) => s.y), lam);
    return { st, wx, wy };
  }
  function solve(A, b) {
    const n = b.length;
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]];
      [b[c], b[p]] = [b[p], b[c]];
      const d = A[c][c] || 1e-9;
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = A[r][c] / d;
        for (let j = c; j < n; j++) A[r][j] -= f * A[c][j];
        b[r] -= f * b[c];
      }
    }
    return b.map((v, i) => v / (A[i][i] || 1e-9));
  }
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  function predict(f) {
    return [dot(rowOf(f, X_FEATS, 0, model.st), model.wx) + offset[0], dot(rowOf(f, Y_FEATS, 1, model.st), model.wy) + offset[1]];
  }
  let offset = [0, 0]; // 快速置中時算出來的整體偏移

  /* ---------- 快速眨眼三下 ----------
     一次眨眼 = 閉上後 0.05～0.45 秒內張開；1.8 秒內連續三次就觸發。
     平常自然眨眼大約 3～4 秒一次，所以不太會誤觸。                       */
  let blinkOn = false,
    blinkStart = 0,
    blinkTimes = [],
    onTriple = null;
  function trackBlinks(b, now) {
    if (b && !blinkOn) {
      blinkOn = true;
      blinkStart = now;
    } else if (!b && blinkOn) {
      blinkOn = false;
      const d = now - blinkStart;
      if (d > 50 && d < 450) {
        blinkTimes = blinkTimes.filter((t) => now - t < 1800);
        blinkTimes.push(now);
        if (blinkTimes.length >= 3) {
          blinkTimes = [];
          if (onTriple) onTriple();
        }
      }
    }
  }

  /**
   * 快速置中：請使用者看著 point（螢幕座標）一下，
   * 把「預測的位置」和「實際看的位置」的差距記下來，之後全部扣掉。
   * 頭移動了一點、或整體往某個方向偏時，用這個最快。
   */
  function recenter(point, { settle = 500, collect = 900 } = {}) {
    return new Promise((resolve) => {
      if (!model) return resolve(false);
      const got = [];
      const t0 = performance.now();
      const tick = () => {
        const t = performance.now() - t0;
        if (t > settle && feat && !feat.blink) {
          const p = predict(feat.v);
          got.push([p[0] - offset[0], p[1] - offset[1]]);
        }
        if (t < settle + collect) return requestAnimationFrame(tick);
        if (got.length < 5) return resolve(false);
        const med = (i) => got.map((p) => p[i]).sort((a, b) => a - b)[got.length >> 1];
        offset = [point[0] - med(0), point[1] - med(1)];
        fx = oneEuro(0.6, 0.006);
        fy = oneEuro(0.6, 0.006);
        resolve(true);
      };
      tick();
    });
  }
  // 每個點只留「最穩定」的樣本：去掉眼睛還在移動、眨眼前後那些離中位數太遠的
  function robust(list) {
    if (list.length < 6) return list;
    const med = (arr) => {
      const a = arr.slice().sort((x, y) => x - y);
      return a[a.length >> 1];
    };
    const keep = list.map(() => true);
    for (const i of [0, 1, 2]) {
      const m = med(list.map((f) => f[i]));
      const mad = med(list.map((f) => Math.abs(f[i] - m))) || 1e-6;
      list.forEach((f, j) => {
        if (Math.abs(f[i] - m) > 3 * mad) keep[j] = false;
      });
    }
    const out = list.filter((_, j) => keep[j]);
    return out.length >= 4 ? out : list;
  }

  /**
   * 校正：依序請使用者看 points 裡的每一點。
   * onPoint(i, phase, k)：畫面用來畫目前要看的點；phase = 'settle'（眼睛移過去）或 'collect'（記錄中），k=0~1 進度
   * 回傳 Promise<{ error }>：error 是校正後的平均誤差（像素）
   */
  function calibrate(points, onPoint, { settle = 700, collect = 900 } = {}) {
    return new Promise((resolve) => {
      const samples = [];
      let i = 0;
      const step = () => {
        if (i >= points.length) {
          collecting = null;
          if (samples.length < 30) return resolve({ error: Infinity });
          offset = [0, 0];
          model = fit(samples);
          fx = oneEuro(0.6, 0.006);
          fy = oneEuro(0.6, 0.006);
          let err = 0;
          for (const s of samples) {
            const p = predict(s.f);
            err += Math.hypot(p[0] - s.x, p[1] - s.y);
          }
          return resolve({ error: err / samples.length });
        }
        const p = points[i];
        const t0 = performance.now();
        const tick = () => {
          const t = performance.now() - t0;
          if (t < settle) {
            onPoint(i, "settle", t / settle);
            requestAnimationFrame(tick);
          } else if (t < settle + collect) {
            if (!collecting) collecting = [];
            onPoint(i, "collect", (t - settle) / collect);
            requestAnimationFrame(tick);
          } else {
            robust(collecting || []).forEach((f) => samples.push({ f, x: p[0], y: p[1] }));
            collecting = null;
            i++;
            step();
          }
        };
        tick();
      };
      step();
    });
  }

  window.GazeTracker = {
    recenter,
    set onTripleBlink(fn) {
      onTriple = fn;
    },
    start,
    stop,
    calibrate,
    gaze,
    get calibrated() {
      return !!model;
    },
    get faceVisible() {
      return performance.now() - faceSeenAt < 700;
    },
  };
})();
