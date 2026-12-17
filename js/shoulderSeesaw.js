(() => {
  "use strict";
  const config = {
    levels: [
      { name: "第一關", total: 6, interval: [2, 3], limit: 1, message: "小小負擔，成功卸下！" },
      { name: "第二關", total: 8, interval: [1.5, 2.5], limit: 1, message: "別想賴在我肩上！" },
      { name: "第三關", total: 10, interval: [.8, 1.5], limit: 3, message: "今日重擔已卸下。" },
    ],
    pose: { stable: 1.3, jitter: .035, raise: .075, release: .032, smoothing: .085, tilt: .14 },
    shake: { detach: .085, advanceAfter: 5, reaction: .55 },
    motion: {
      pivotY: 810, scale: 1.26, crop: 38, tilt: 10, bounce: 32,
      // SVG 原圖座標：距中線的水平距離，以及 01、02、03 各姿勢的肩線高度。
      anchors: [
        { x: 92, y: [378, 376, 368] },
        { x: 114, y: [395, 387, 373] },
        { x: 125, y: [409, 395, 378] },
      ],
    },
    vision: "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14",
    model: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
    // 圖版內各姿態的取樣範圍，以原稿 1920 × 1080 表示。
    objects: {
      leaf: { hits: 1, fall: 2.2, size: 87, src: "img/shoulderSeesaw/葉子.svg",
        contact: [.97, .88, .91, .91],
        frames: [[110, 60, 400, 634], [655, 308, 390, 624], [1230, 230, 302, 244], [1430, 529, 308, 230]] },
      petal: { hits: 1, fall: 2.65, size: 62, contact: [.92], src: "img/shoulderSeesaw/petal.svg" },
      bird: { hits: 2, fall: 1.55, size: 120, src: "img/shoulderSeesaw/鳥.svg",
        contact: [.66, .72, .72],
        frames: [[60, 270, 412, 630], [480, 149, 680, 645], [1170, 264, 690, 523]] },
    },
    tones: { light: [587, 880], bird: [784, 1047, 1319] },
  };
  const $ = id => document.getElementById(id);
  const video = $("camera"), scene = $("scene").querySelector("canvas");
  const hud = document.querySelector(".gameMain");
  const motion = config.motion, thresholds = config.pose;
  const sides = [0, 1], sign = i => i === 0 ? -1 : 1;
  const clamp = x => Math.max(0, Math.min(1, x));
  const randomSide = () => Math.floor(Math.random() * 2);
  const assets = {};
  let phase = "intro", paused = false, time = 0, elapsed = 0, last = 0, frameId;
  let level, generated, cleared, delay, nextSide, types, items = [], labels = [], again = 0;
  let pendingDrops = 0;
  let tracker, stream, sound, session = 0, videoTime = -1, lastPose = 0;
  let baseline, sample, stableTime, tracked = false;
  const lift = [0, 0], armed = [false, false];

  function loadArt() {
    return Promise.all(Object.entries(config.objects).map(async ([key, spec]) => {
      const image = new Image();
      if (spec.frames) { image.width = 1920; image.height = 1080; }
      image.src = spec.src;
      await image.decode();
      if (!spec.frames) { assets[key] = [image]; return; }
      const sheet = document.createElement("canvas");
      sheet.width = 1920; sheet.height = 1080;
      sheet.getContext("2d").drawImage(image, 0, 0, 1920, 1080);
      assets[key] = spec.frames.map(([x, y, w, h]) => {
        const sprite = document.createElement("canvas");
        sprite.width = w; sprite.height = h;
        sprite.getContext("2d").drawImage(sheet, x, y, w, h, 0, 0, w, h);
        if (key === "leaf") {
          const tint = sprite.getContext("2d");
          tint.globalCompositeOperation = "source-atop";
          tint.fillStyle = "rgba(193, 220, 202, .42)";
          tint.fillRect(0, 0, w, h);
        }
        return sprite;
      });
    }));
  }

  // 共用音效音量控制短促的柔和鐘聲。
  function chime(bird) {
    if (!sound) return;
    const output = XiuxingFrame.effectOutput(sound);
    config.tones[bird ? "bird" : "light"].forEach((hz, index) => {
      const start = sound.currentTime + index * .075;
      const osc = sound.createOscillator(), gain = sound.createGain();
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(.13, start + .015);
      gain.gain.exponentialRampToValueAtTime(.0001, start + .48);
      osc.connect(gain).connect(output);
      osc.start(start); osc.stop(start + .5);
    });
  }

  function hint(text, detail) {
    if ($("hint").textContent !== text) $("hint").textContent = text;
    if ($("roundHeading").textContent !== detail) $("roundHeading").textContent = detail;
  }

  function resetTracking() {
    baseline = sample = null;
    stableTime = 0;
    tracked = false;
    lift.fill(0);
    Object.assign(pose, { angle: 0, spin: 0, y: 0, speed: 0 });
    armed.fill(false);
  }

  // 未翻轉的影像中 11 是玩家左肩，在鏡像舞台中對應畫面左半部。
  function measure(points) {
    const visible = i => points?.[i] && (points[i].visibility ?? 1) > .55;
    if (![0, 2, 5, 11, 12].every(visible)) return null;
    const ratio = video.videoWidth / video.videoHeight;
    const span = Math.abs(points[11].x - points[12].x) * ratio;
    if (span < .16 || [11, 12].some(i => points[i].x < .01 || points[i].x > .99 || points[i].y > .98)) return null;
    const center = (a, b, key) => (points[a][key] + points[b][key]) / 2;
    const hips = visible(23) && visible(24) && center(23, 24, "y") < 1;
    const nose = points[0], midX = center(11, 12, "x");
    return {
      span, nose: nose.y, hip: hips ? center(23, 24, "y") : null,
      lean: (nose.x - midX) * ratio / span,
      torso: hips ? (midX - center(23, 24, "x")) * ratio / span : null,
      roll: (points[2].y - points[5].y) / Math.max(.01, Math.abs(points[2].x - points[5].x) * ratio),
      shoulders: [points[11].y, points[12].y],
    };
  }

  function track(points, dt) {
    const m = measure(points);
    if (!m) {
      tracked = false;
      armed.fill(false);
      if (!baseline) resetTracking();
      return;
    }
    tracked = true;
    if (!baseline) {
      if (!sample || Math.abs(m.span / sample.span - 1) > .08 ||
          sides.some(i => Math.abs(m.shoulders[i] - sample.shoulders[i]) > m.span * thresholds.jitter)) {
        sample = m;
        stableTime = 0;
      }
      const weight = dt / (stableTime + dt || 1);
      for (const key of ["span", "nose", "lean", "roll", "hip", "torso"]) {
        if (m[key] !== null && sample[key] !== null) sample[key] += (m[key] - sample[key]) * weight;
      }
      for (const i of sides) sample.shoulders[i] += (m.shoulders[i] - sample.shoulders[i]) * weight;
      stableTime += dt;
      if (stableTime >= thresholds.stable) baseline = sample;
      return;
    }

    // 頭部和髖部一起位移時扣除整體平移；半身鏡頭看不到髖部則以鼻尖為準。
    const hasHips = m.hip !== null && baseline.hip !== null;
    const shift = hasHips ? .55 * (m.nose - baseline.nose) + .45 * (m.hip - baseline.hip) : m.nose - baseline.nose;
    const tilted = Math.abs(m.roll - baseline.roll) > thresholds.tilt ||
      Math.abs(m.lean - baseline.lean) > thresholds.tilt ||
      (hasHips && Math.abs(m.torso - baseline.torso) > thresholds.tilt);
    const rises = sides.map(i => (baseline.shoulders[i] + shift - m.shoulders[i]) / m.span);
    const leaning = tilted || (Math.min(...rises) < -.055 && Math.max(...rises) > .045);
    const alpha = 1 - Math.exp(-dt / thresholds.smoothing);
    sides.forEach(i => {
      const value = leaning ? 0 : clamp(rises[i] / thresholds.raise);
      lift[i] += (value - lift[i]) * alpha;
      if (leaning) armed[i] = false;
      else if (rises[i] <= thresholds.release && lift[i] < .45) armed[i] = true;
      else if (armed[i] && lift[i] >= .85 && rises[i] >= thresholds.raise) {
        armed[i] = false;
        if (phase === "playing") shrug(i, rises[i]);
      }
    });
  }

  function progress() {
    const total = config.levels[level].total;
    XiuxingFrame.setProgress(cleared, { duration: total, count: level + 1, goal: config.levels.length });
    $("seconds").textContent = cleared + " / " + total;
    $("repetitions").textContent = (level + 1) + " / " + config.levels.length;
  }

  function beginLevel(index) {
    level = index;
    const spec = config.levels[level];
    generated = cleared = again = pendingDrops = 0;
    items = []; labels = [];
    delay = .35;
    nextSide = randomSide();
    types = Array.from({ length: spec.total }, (_, i) => ["leaf", "petal", "bird"][i % (level ? 3 : 2)]);
    for (let i = types.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [types[i], types[j]] = [types[j], types[i]];
    }
    phase = "playing";
    hint("放鬆雙肩", "等物件落在肩上，再抬起同側肩膀");
    hud.hidden = false;
    $("countdown").hidden = true;
    progress();
  }

  function occupants(side) {
    return items.filter(o => o.side === side && o.state !== "leaving" && o.state !== "removed");
  }

  function spawn() {
    const spec = config.levels[level];
    const counts = sides.map(i => occupants(i).length);
    // 提前掉落只放寬前兩關的同時在場限制，仍保留每側三個停靠點。
    const early = pendingDrops > 0;
    const limit = early ? motion.anchors.length : spec.limit;
    if (!early && !level && counts.some(Boolean)) return;
    let side = level === 1 ? nextSide : randomSide();
    if (counts[side] >= limit && (early || level === 2)) side = 1 - side;
    if (counts[side] >= limit) return;
    if (early) pendingDrops--;
    const type = types[generated++];
    const slots = occupants(side).map(o => o.slot);
    const slot = motion.anchors.findIndex((_, index) => !slots.includes(index));
    items.push({ type, side, slot, state: "falling", age: 0, hits: 0, seed: Math.random() * 6,
      variant: Math.floor(Math.random() * assets[type].length) });
    nextSide = 1 - side;
    const [min, max] = spec.interval;
    delay = min + Math.random() * (max - min);
  }

  function shrug(side, rise) {
    let amount = 0, bird = false;
    for (const o of occupants(side)) {
      if (o.state !== "landed" && o.state !== "reacting") continue;
      o.age = 0;
      // 每次有效聳肩只計一次。輕抬先回饋，第五次仍未掉落才預支下一件。
      o.hits++;
      const release = o.hits > config.shake.advanceAfter ||
        (o.hits >= config.objects[o.type].hits && rise >= config.shake.detach);
      if (!release) {
        if (o.hits === config.shake.advanceAfter && generated + pendingDrops < types.length) {
          pendingDrops++;
        }
        o.state = "reacting";
        again = 1.1;
      } else {
        o.state = "leaving";
        o.origin = perch(o);
        // 把脫離瞬間的向上速度帶入拋物線，左右方向始終朝外。
        const spin = pose.spin * Math.PI / 180;
        o.boost = Math.min(150, Math.max(0, -pose.speed - spin * o.origin[0]));
        o.outward = Math.min(100, Math.abs(spin) * 64 + o.boost * .32);
        amount++;
        bird ||= o.type === "bird";
      }
    }
    if (!amount) return;
    cleared += amount;
    labels.push({ side, amount, age: 0 });
    chime(bird);
    progress();
  }

  function updateItems(dt) {
    const spec = config.levels[level];
    delay -= dt;
    again -= dt;
    if ((pendingDrops || delay <= 0) && generated < spec.total) spawn();
    for (const o of items) {
      o.age += dt;
      if ((o.state === "falling" && o.age >= config.objects[o.type].fall) ||
          (o.state === "reacting" && o.age >= config.shake.reaction)) {
        o.state = "landed";
        o.age = 0;
      }
      if (o.state === "leaving" && o.age >= .95) o.state = "removed";
    }
    items = items.filter(o => o.state !== "removed");
    labels.forEach(l => l.age += dt);
    labels = labels.filter(l => l.age < 1);
    if (generated === spec.total && cleared === spec.total && !items.length) {
      phase = "between";
      elapsed = 0;
      hint("放鬆雙肩", spec.message);
      return;
    }
    const busy = sides.map(i => occupants(i).some(o => o.state !== "falling"));
    if (again > 0 && busy.some(Boolean)) {
      hint("再抬一次", "先放下肩膀，再快速往上抬");
    } else if (busy[0] || busy[1]) {
      const title = busy[0] && busy[1] ? "抬起雙肩" : busy[0] ? "抬起左肩" : "抬起右肩";
      const hasBird = items.some(o => o.type === "bird" && (o.state === "landed" || o.state === "reacting"));
      hint(title, hasBird ? "小鳥要抖兩次，每次抬肩後先放鬆" : "保持身體直立，快速聳肩再放鬆");
    } else {
      hint("放鬆雙肩", "等物件落在肩上，再抬起同側肩膀");
    }
  }

  const pose = { angle: 0, spin: 0, y: 0, speed: 0 };
  const characterTop = motion.pivotY + motion.crop - 494.54 * motion.scale;
  const character = document.createElementNS("http://www.w3.org/2000/svg", "g");
  let armFrame = 0;

  async function mountCharacter(canvas) {
    const svg = document.createElementNS(character.namespaceURI, "svg");
    svg.setAttribute("viewBox", `0 0 ${canvas.width} ${canvas.height}`);
    svg.setAttribute("preserveAspectRatio", "xMidYMax meet");
    svg.setAttribute("aria-hidden", "true");
    character.classList.add("shrugMonkey");
    character.style.setProperty("--pivotY", motion.pivotY + "px");
    svg.append(character);
    canvas.before(svg);

    // 三張 SVG 等寬、底緣略有差異，以同一個上緣與中線定位。
    const width = 449.69 * motion.scale;
    const height = 494.54 * motion.scale;
    await Promise.all(["01", "02", "03"].map(async (number, index) => {
      const image = document.createElementNS(svg.namespaceURI, "image");
      image.setAttribute("x", (canvas.width - width) / 2);
      image.setAttribute("y", characterTop);
      image.setAttribute("width", width);
      image.setAttribute("height", height);
      image.setAttribute("preserveAspectRatio", "xMidYMin meet");
      image.setAttribute("href", `img/shoulderSeesaw/character-motion-${number}-glow-arms-back.svg`);
      image.style.visibility = index === 0 ? "visible" : "hidden";
      character.append(image);
      await image.decode();
    }));
  }

  function updateArmFrame() {
    // 使用既有平滑抬肩量；升降門檻分開，每次最多跨一格，不影響計分。
    const amount = tracked ? Math.max(...lift) : 0;
    let next = armFrame;
    if (armFrame === 0 && amount >= .38) next = 1;
    else if (armFrame === 1 && amount >= .8) next = 2;
    else if (armFrame === 2 && amount <= .64) next = 1;
    else if (armFrame === 1 && amount <= .22) next = 0;
    if (next === armFrame) return;
    character.children[armFrame].style.visibility = "hidden";
    character.children[next].style.visibility = "visible";
    armFrame = next;
  }

  function animatePose(dt) {
    const tilt = motion.tilt * (lift[0] - lift[1]);
    const jump = -motion.bounce * Math.min(...lift);
    // 固定最大積分步長，低幀率時仍能平順回彈。
    while (dt > 0) {
      const h = Math.min(dt, 1 / 120);
      pose.spin += ((tilt - pose.angle) * 340 - pose.spin * 24) * h;
      pose.speed += ((jump - pose.y) * 440 - pose.speed * 23) * h;
      pose.angle += pose.spin * h;
      pose.y += pose.speed * h;
      dt -= h;
    }
  }

  function perch(o) {
    const anchor = motion.anchors[o.slot];
    const x = sign(o.side) * anchor.x * motion.scale;
    const y = characterTop + anchor.y[armFrame] * motion.scale - motion.pivotY;
    const angle = pose.angle * Math.PI / 180;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    return [x * cos - y * sin, motion.pivotY + pose.y + x * sin + y * cos];
  }

  function drawObject(g, o) {
    const bird = o.type === "bird", petal = o.type === "petal";
    const spec = config.objects[o.type], dir = sign(o.side);
    let [x, y] = perch(o);
    let angle = 0, flap = false, opacity = 1;
    if (o.state === "falling") {
      const t = clamp(o.age / spec.fall), sway = Math.sin(t * 9 + o.seed);
      // 繞過頭部再靠近肩膀，最後一段收斂至動態停靠點。
      const drift = bird ? 345 : 130 + sway * 67 + (petal ? Math.cos(t * 17) * 36 : 0);
      x += dir * ((1 - t) * drift + Math.sin(Math.PI * t) * 124);
      y = bird ? y - (1 - t) * 378 : -14 + (y + 14) * t;
      angle = bird ? 0 : (1 - t) * (petal ? 7 : sway * .92);
      flap = bird;
    } else if (o.state === "reacting") {
      const t = o.age / config.shake.reaction;
      const wobble = Math.sin(t * Math.PI * 4) * (1 - t);
      y -= Math.sin(t * Math.PI) * (bird ? 28 : 18);
      x += wobble * 7;
      angle = wobble * .23;
      flap = bird;
    } else if (o.state === "leaving") {
      const t = clamp(o.age / .95);
      x = o.origin[0] + dir * ((310 + o.outward) * t + (petal ? Math.sin(t * 10) * 26 : 0));
      y = o.origin[1] - o.boost * t * (1 - t) - (bird ? 320 * t : 208 * Math.sin(t * Math.PI) - 65 * t);
      opacity = 1 - t * t;
      flap = bird;
      angle = bird ? 0 : dir * t * (petal ? 7 : 3.5);
    } else if (petal) angle = Math.sin(time * 2 + o.seed) * .1;
    const index = bird ? (flap ? 1 + Math.floor(time * 10) % 2 : 0) : o.variant;
    const sprite = assets[o.type][index];
    const scale = .76 * spec.size / Math.max(sprite.width, sprite.height);
    const w = sprite.width * scale, h = sprite.height * scale;
    g.save();
    g.translate(x, y); g.rotate(angle);
    if (bird) {
      g.scale(o.state === "leaving" ? -dir : dir, 1);
      // 外側肩線較陡，讓尾羽朝外，避開底部進度條。
      if (!flap) g.rotate(-.22 * (o.slot + 1));
    }
    g.globalAlpha = opacity;
    g.shadowColor = petal ? "#efbed077" : "#e2efe855"; g.shadowBlur = 12;
    // 用各格的實際接觸高度定位，避免鳥尾與圖檔留白把物件墊高。
    g.drawImage(sprite, -w / 2, -h * spec.contact[index], w, h);
    g.restore();
  }

  function draw(canvas, objects) {
    const g = canvas.getContext("2d");
    g.setTransform(1, 0, 0, 1, canvas.width / 2, 0);
    g.clearRect(-canvas.width / 2, 0, canvas.width, canvas.height);
    updateArmFrame();
    character.style.setProperty("--tilt", pose.angle + "deg");
    character.style.setProperty("--jump", pose.y + "px");
    objects.forEach(o => drawObject(g, o));
    g.save();
    g.font = '400 30px "ZevHeiTC-N Web", sans-serif';
    g.textAlign = "center"; g.fillStyle = "#c6e8d9";
    for (const l of labels) {
      g.globalAlpha = 1 - l.age;
      g.fillText("負擔 −" + l.amount, sign(l.side) * 299, 410 - l.age * 94);
    }
    g.restore();
  }

  function releaseCamera() {
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    video.srcObject = null;
    tracker?.close();
    tracker = null;
  }

  function reset() {
    session++;
    releaseCamera();
    level = generated = cleared = delay = 0;
    progress();
    phase = "intro";
    paused = false;
    hint("面向鏡頭", "讓頭部和兩側肩膀都入鏡");
    items = []; labels = [];
    elapsed = time = again = pendingDrops = 0;
    videoTime = -1;
    resetTracking();
    hud.hidden = $("countdown").hidden = true;
    $("gameIntroStatus").textContent = "請按「允許」開啟鏡頭";
    $("start").disabled = $("menuToggle").disabled = false;
    XiuxingFrame.showStart();
  }

  async function start() {
    if (phase !== "intro") return;
    // 倒數與鏡頭初始化並行，校準完成後不再重播倒數。
    phase = "countdown";
    elapsed = 0;
    last = performance.now();
    resetTracking();
    $("count").textContent = "3";
    $("count-progress").value = 0;
    $("countdown").hidden = false;
    XiuxingFrame.enterPlay();
    const token = ++session;
    $("start").disabled = $("menuToggle").disabled = true;
    const status = $("gameIntroStatus");
    try {
      if (window.AudioContext) {
        sound ||= new AudioContext();
        sound.resume().catch(() => {});
      }
      status.textContent = "請按「允許」開啟鏡頭";
      const camera = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false,
      });
      if (token !== session) { camera.getTracks().forEach(t => t.stop()); return; }
      stream = camera;
      video.srcObject = camera;
      await video.play();
      status.textContent = "正在準備肩膀偵測…";
      const vision = await import(config.vision + "/vision_bundle.mjs");
      const files = await vision.FilesetResolver.forVisionTasks(config.vision + "/wasm");
      if (token !== session) return;
      const model = await vision.PoseLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: config.model, delegate: "CPU" },
        runningMode: "VIDEO", numPoses: 1,
      });
      if (token !== session) { model.close(); return; }
      tracker = model;
      camera.getVideoTracks()[0].addEventListener("ended", () => {
        if (token !== session || !stream) return;
        reset();
        $("gameIntroStatus").textContent = "鏡頭已中斷，請重新開啟";
      }, { once: true });
      lastPose = performance.now();
    } catch (error) {
      if (token !== session) return;
      reset();
      status.textContent = error.name === "NotAllowedError" ? "請允許使用鏡頭後再試一次" : "無法啟動，請確認鏡頭與網路後重試";
    } finally {
      if (token === session) $("start").disabled = $("menuToggle").disabled = false;
    }
  }

  function update(now, dt) {
    if (tracker && video.readyState >= 2 && videoTime !== video.currentTime && now - lastPose >= 33) {
      videoTime = video.currentTime;
      const result = tracker.detectForVideo(video, now);
      track(result.landmarks[0], Math.min(.15, (now - lastPose) / 1000));
      lastPose = now;
    }
    if (tracker && now - lastPose > 500) track(null, 0);
    if (phase === "countdown") {
      elapsed += dt;
      $("count").textContent = Math.max(1, 3 - Math.floor(elapsed));
      $("count-progress").value = elapsed;
      if (elapsed < 3) return;
      $("countdown").hidden = true;
      phase = "calibrate";
    }
    if (!tracker) {
      hint(stream ? "面向鏡頭" : "開啟鏡頭", stream ? "讓頭部和兩側肩膀都入鏡" : "請在瀏覽器中按「允許」");
      return;
    }
    if (!tracked && phase !== "between") {
      hint("面向鏡頭", "讓頭部和兩側肩膀都入鏡");
      return;
    }
    if (phase === "calibrate") {
      if (!baseline) {
        hint("放鬆雙肩", "坐直並保持不動，讓鏡頭確認肩膀位置");
        return;
      }
      beginLevel(0);
    }
    if (phase === "playing") updateItems(dt);
    else if (phase === "between") {
      elapsed += dt;
      if (elapsed >= 1.5) {
        if (level + 1 < config.levels.length) beginLevel(level + 1);
        else {
          phase = "done";
          releaseCamera();
          XiuxingFrame.complete();
        }
      }
    }
  }

  function frame(now) {
    frameId = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000);
    last = now;
    if (paused || document.hidden || phase === "done") return;
    if (phase === "intro") return;
    time += dt;
    try {
      update(now, dt);
    } catch (error) {
      console.error(error);
      reset();
      $("gameIntroStatus").textContent = "偵測中斷，請重新開啟鏡頭";
      return;
    }
    animatePose(dt);
    draw(scene, items);
  }

  function resume() {
    paused = false;
    last = lastPose = performance.now();
    sound?.resume().catch(() => {});
  }

  XiuxingFrame.init({
    game: "shrug",
    screens: {},
    intro: {
      ...XiuxingFrame.GAMES.shrug,
      intro: "",
      steps: ["小鳥、葉子、花瓣隨機落在肩膀上。", "抬起對應的肩膀，放鬆後再抬一次。", "小鳥要抖兩次才會飛走！"],
      howto: ["小鳥、落葉和花朵都把你的肩膀當成休息的地方了！動一動肩膀，把這些不速之客通通抖掉，順便卸下一身疲憊。"],
    },
    onStart: start,
    onPause() { paused = true; sound?.suspend().catch(() => {}); },
    onResume: resume,
    onReset: reset,
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) sound?.suspend().catch(() => {});
    else if (!paused) resume();
  });
  window.addEventListener("pagehide", () => {
    session++;
    cancelAnimationFrame(frameId);
    releaseCamera();
    sound?.close();
    sound = null;
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) { reset(); frameId = requestAnimationFrame(frame); }
  });
  document.addEventListener("DOMContentLoaded", async () => {
    $("start").disabled = true;
    try {
      await Promise.all([loadArt(), mountCharacter(scene)]);
      $("start").disabled = false;
      frameId = requestAnimationFrame(frame);
    } catch {
      $("gameIntroStatus").textContent = "插畫載入失敗，請重新整理頁面";
    }
  });
})();
