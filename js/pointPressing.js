(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const play = $("play"),
    pause = $("pauseToggle"),
    settings = $("menuToggle"),
    video = $("camera"),
    hint = $("hint");
  const captions = ["痘痘冒出來了", "快！消滅它！", "順時針畫圈"];
  const roundNames = ["第一關", "第二關", "第三關"];
  const roundHeading = $("roundHeading");
  // 插畫座標是 monkey.png 寬高的百分比，鏡頭判定使用獨立的臉部特徵點。
  const points = {
    yintang: { name: "印堂穴", location: "眉心", art: [[54, 47]], landmarks: [[168]] },
    chengjiang: { name: "承漿穴", location: "下唇正下方", art: [[54, 73]], landmarks: [[18, 0.04]] },
    yangbai: { name: "陽白穴", location: "眉毛上方", art: [[43, 44], [65, 44]], landmarks: [[105, -0.11], [334, -0.11]] },
    taiyang: { name: "太陽穴", location: "眼尾外側", art: [[36, 49], [72, 49]], landmarks: [[127], [356]] },
    sibai: { name: "四白穴", location: "眼睛正下方", art: [[43, 54], [65, 54]], landmarks: [[145, 0.055], [374, 0.055]] },
    yingxiang: { name: "迎香穴", location: "鼻翼旁", art: [[49, 59], [59, 59]], landmarks: [[98, 0.025], [327, 0.025]] },
    dicang: { name: "地倉穴", art: [[48, 69], [60, 69]], landmarks: [[61, 0, -0.04], [291, 0, 0.04]] },
    quanliao: { name: "顴髎穴", art: [[39, 59], [69, 59]], landmarks: [[123], [352]] },
    jiache: { name: "頰車穴", art: [[42, 70], [66, 70]], landmarks: [[172], [397]] },
  };
  const easyPoints = [points.yintang, points.chengjiang];
  const normalPoints = [points.yangbai, points.taiyang, points.sibai];
  const hardPoints = [points.yingxiang, points.dicang, points.quanliao, points.jiache];

  const clearDoublePoints = [...normalPoints, points.yingxiang];
  // 同一側的插畫位置與鏡頭特徵點一起拆分，避免左右對錯。
  const splitPoints = clearDoublePoints.flatMap((point) =>
    point.art.map((position, index) => ({
      ...point,
      art: [position],
      landmarks: [point.landmarks[index]],
    })),
  );

  function randomPoint(pool) {
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function mixedPair(pool) {
    const [left, right] = [0, 1].map(() => {
      const index = Math.floor(Math.random() * pool.length);
      return pool.splice(index, 1)[0];
    });
    return {
      name: `右側${left.location}＋左側${right.location}`,
      art: [left.art[0], right.art[1]],
      landmarks: [left.landmarks[0], right.landmarks[1]],
    };
  }


  function question(point, type = "normal") {
    return { ...point, type };
  }

  function buildRounds() {
    const doublePool = [...clearDoublePoints];
    return [
      easyPoints.map((point) => question(point)),
      [
        question(randomPoint(normalPoints), "volatile"),
        question(randomPoint(normalPoints), "fleeing"),
      ],
      [
        question(randomPoint(easyPoints), "boss"),
        question(randomPoint(hardPoints), "linked"),
        question(mixedPair(doublePool), "linked"),
        question(randomPoint([...easyPoints, ...splitPoints]), Math.random() < 0.4 ? "lucky" : "normal"),
        question(randomPoint(clearDoublePoints), "fleeing"),
        question(mixedPair(doublePool), "volatile"),
      ],
    ];
  }

  function nextFleeingPoint(point) {
    const pool = round === 1 ? normalPoints : clearDoublePoints;
    return question(randomPoint(pool.filter(
      (candidate) => candidate.name !== point.name,
    )), "fleeing");
  }

  const normalHold = 5;
  const bossFirstHold = 2;
  const holdGrace = 0.35;
  const shortcutWindow = 300;
  let rounds;
  let attempt = 0;
  let currentPoint;
  let requiredHold = normalHold;
  let nextHoldBonus = 0;
  let bossSplit = false;
  let fleeElapsed = 0;
  let offTarget = 0;
  let pendingSkip, waitingForFace = false;

  const acneLayer = $("acneLayer");
  const operationFeedback = $("operationFeedback");
  const operationDots = $("operationDots");
  const operationCount = $("operationCount");
  const operationMessage = $("operationMessage");
  const promptDelay = 400;
  const successFadeTime = 300;
  let previousSample;
  let motionEvidence = [];
  let lastMotion = -Infinity;
  let pendingPrompt;
  let everMoved = false;
  let readySince;

  function resetMotion() {
    previousSample = undefined;
    motionEvidence = [];
    lastMotion = -Infinity;
  }

  function setPrompt(text, tone, now, immediate = false) {
    if (text === operationMessage.textContent) {
      pendingPrompt = undefined;
      return;
    }
    if (pendingPrompt?.text !== text) pendingPrompt = { text, since: now };
    if (!immediate && now - pendingPrompt.since < promptDelay) return;
    operationMessage.textContent = text;
    operationFeedback.dataset.tone = tone;
    pendingPrompt = undefined;
  }

  function createAcne(x, y, type) {
    const target = document.createElement("span");
    target.className = "pp-target";
    target.dataset.state = "waiting";
    target.style.left = `${x}%`;
    target.style.top = `${y}%`;

    const image = document.createElement("img");
    image.src = "./img/pointPressing/monkeyAcne.png";
    image.className = "pp-acne";
    image.dataset.type = type;
    image.alt = "";

    const ring = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    ring.setAttribute("viewBox", "0 0 40 40");
    ring.setAttribute("class", "pp-ring");
    for (const style of ["track", "fill"]) {
      const circle = document.createElementNS(ring.namespaceURI, "circle");
      circle.setAttribute("cx", "20");
      circle.setAttribute("cy", "20");
      circle.setAttribute("r", "18");
      circle.setAttribute("pathLength", "100");
      circle.setAttribute("class", style);
      ring.append(circle);
    }
    target.append(image, ring);
    return target;
  }

  function renderFeedback(states, progress) {
    [...acneLayer.children].forEach((target, index) => {
      target.dataset.state = states[index];
      target.style.setProperty("--progress", progress * 100);
      target.style.setProperty("--acne-scale", Math.max(0.72, acneSize));
      operationDots.children[index].dataset.state = states[index];
    });
    const placed = states.filter((state) => state === "active").length;
    operationCount.textContent = `${placed} / ${states.length}`;
    return placed;
  }

  const countdownLayer = $("prepareLayer");
  const countdownNumber = $("prepareCount");
  const countdownFill = $("prepareFill");
  const countdownSeconds = 3;
  let countdownElapsed = 0;
  let round = 0,
    hold = 0,
    age = 0,
    growth = 0,
    acneSize = 1,
    phase = "idle",
    modal = false,
    last = performance.now(),
    stream,
    hands,
    faceMesh,
    face,
    hand = [],
    faceSeen = 0,
    handSeen = 0,
    starting = false,
    looping = false;
  const bell = document.createElement("audio");
  bell.preload = "auto";
  bell.dataset.audio = "sfx";
  bell.src =
    "./assets/audio/pointPressingBell.mp3";
  document.body.append(bell);
  window.XiuxingFrame?.registerEffect(bell, 1);
  function stopBell() {
    bell.pause();
    bell.currentTime = 0;
  }
  function playBell() {
    stopBell();
    bell.play().catch(() => {});
  }
  const monkey = $("monkey");
  const monkeyDetails = $("monkeyDetails");
  function setExpression(expression) {
    monkeyDetails.dataset.expression = expression;
  }
  function align() {
    const m = monkey,
      r = m.getBoundingClientRect(),
      p = m.parentElement.getBoundingClientRect();
    const ratio = m.naturalWidth / m.naturalHeight;
    const w = ratio > 0 ? Math.min(r.width, r.height * ratio) : r.width;
    const h = ratio > 0 ? w / ratio : r.height;
    Object.assign(monkeyDetails.style, {
      left: r.left - p.left + (r.width - w) / 2 + "px",
      top: r.bottom - p.top - h + "px",
      width: w + "px",
      height: h + "px",
    });
  }
  new ResizeObserver(align).observe(monkey);
  monkey.addEventListener("load", align);
  function updateRoundHeading() {
    roundHeading.textContent = roundNames[round];
  }

  function renderPoint(point) {
    // 所有配對以畫面左到右排序，圓點、插畫及偵測索引使用同一順序。
    const order = point.art.map((_, index) => index).sort((a, b) => point.art[a][0] - point.art[b][0]);
    currentPoint = {
      ...point,
      art: order.map((index) => point.art[index]),
      landmarks: order.map((index) => point.landmarks[index]),
    };
    everMoved = false;
    readySince = undefined;
    hold = age = growth = fleeElapsed = offTarget = 0;
    acneSize = 1;
    resetMotion();
    setExpression("tired");
    hint.textContent = "痘痘出現";
    renderHoldTime();

    const { art, type } = currentPoint;
    acneLayer.replaceChildren(...art.map(([x, y]) => createAcne(x, y, type)));
    const dual = art.length === 2;
    $("gestureLabel").textContent = dual ? "雙指同步畫圈" : "單指畫圈";
    for (const container of [$("gestureIcons"), operationDots]) {
      container.replaceChildren(...art.map(() => {
        const dot = document.createElement("span");
        dot.dataset.state = "waiting";
        return dot;
      }));
    }
    $("gestureType").hidden = operationFeedback.hidden = false;
    renderFeedback(art.map(() => "waiting"), 0);
    setPrompt("請將手移入畫面", "waiting", performance.now(), true);
    align();
  }

  function spawn() {
    stopBell();
    phase = "active";
    updateRoundHeading();
    const point = rounds[round][attempt];
    requiredHold = point.type === "boss" ? bossFirstHold : normalHold - nextHoldBonus;
    nextHoldBonus = 0;
    bossSplit = false;
    renderPoint(point);
  }

  function renderHoldTime() {
    $("seconds").textContent = "00:" + String(
      Math.max(0, Math.ceil(requiredHold - hold)),
    ).padStart(2, "0");
  }

  function updateAttemptProgress() {
    let fraction = hold / requiredHold;
    if (currentPoint.type === "boss") fraction = hold / normalHold;
    if (bossSplit) fraction = (bossFirstHold + hold) / normalHold;
    $("progress").value = round + (attempt + fraction) / rounds[round].length;
  }

  function finishAttempt() {
    phase = "completeAttempt";
    age = 0;
    renderFeedback(currentPoint.art.map(() => "active"), 1);
    [...acneLayer.children].forEach((target) => target.classList.add("pp-cleared"));
    if (currentPoint.type === "boss") return;
    playBell();

    const lucky = currentPoint.type === "lucky";
    if (lucky) nextHoldBonus = 1;
    const finishedRound = attempt + 1 === rounds[round].length;
    hint.textContent = finishedRound ? roundNames[round] + "完成" : currentPoint.name + "完成";
    setPrompt(lucky ? "好運 +1" : "操作成功", "active", performance.now(), true);
    if (finishedRound) $("repetitions").textContent = `${round + 1} / ${roundNames.length}`;
  }

  function showBossFragments() {
    const second = randomPoint(normalPoints);
    const side = Math.random() < 0.5 ? 0 : 1;
    bossSplit = true;
    requiredHold = normalHold - bossFirstHold;
    renderPoint({
      name: currentPoint.name + "＋" + second.name,
      art: [currentPoint.art[0], second.art[side]],
      landmarks: [currentPoint.landmarks[0], second.landmarks[side]],
      type: "fragments",
    });
    hint.textContent = "第二顆痘痘出現了！";
    phase = "active";
  }

  function reset() {
    clearShortcut();
    resetCountdown();
    stopBell();
    round = hold = age = growth = 0;
    updateRoundHeading();
    nextHoldBonus = 0;
    rounds = buildRounds();
    attempt = 0;
    acneSize = 1;
    phase = "ready";
    setExpression("tired");
    $("gestureType").hidden = operationFeedback.hidden = true;
    face = null;
    hand = [];
    faceSeen = handSeen = 0;
    hint.textContent = "請將臉對準鏡頭";
    $("acneLayer").replaceChildren();
    $("progress").value = 0;
    $("seconds").textContent = "00:05";
    $("repetitions").textContent = `0 / ${roundNames.length}`;
    pause.disabled = false;
    last = performance.now();
  }
  function resetCountdown() {
    countdownElapsed = 0;
    countdownLayer.hidden = true;
  }
  function showCountdown() {
    phase = "countdown";
    countdownElapsed = 0;
    countdownNumber.textContent = "3";
    countdownFill.value = 0;
    countdownLayer.hidden = false;
  }
  function updateCountdown(delta) {
    countdownElapsed = Math.min(countdownSeconds, countdownElapsed + delta);
    const remaining = String(
      Math.max(1, Math.ceil(countdownSeconds - countdownElapsed)),
    );
    if (countdownNumber.textContent !== remaining)
      countdownNumber.textContent = remaining;
    countdownFill.value = countdownElapsed;
    if (countdownElapsed < countdownSeconds) return;

    resetCountdown();
    spawn();
  }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function faceReady(now) {
    return (
      face &&
      now - faceSeen < 850 &&
      face[1].x > 0.12 &&
      face[1].x < 0.88 &&
      face[1].y > 0.12 &&
      face[1].y < 0.88
    );
  }
  function matchTargets(now, faceVisible) {
    const tips = now - handSeen <= 850 ? hand.map((landmarks) => landmarks[8]).filter(Boolean) : [];
    const empty = currentPoint.landmarks.map(() => ({ state: "waiting" }));
    if (!faceVisible || !tips.length) return { hasHand: tips.length > 0, targets: empty };

    const width = dist(face[234], face[454]);
    const centers = currentPoint.landmarks.map(([index, dy = 0, dx = 0]) => ({
      x: face[index].x + width * dx,
      y: face[index].y + width * dy,
    }));
    const relaxed = round === 2;
    const tolerance = centers.length === 1
      ? width * (relaxed ? 0.26 : 0.18)
      : Math.min(width * (relaxed ? 0.3 : 0.19), dist(...centers) * (relaxed ? 0.72 : 0.48));
    const pair = (center, tip) => {
      const distance = tip ? dist(center, tip) : Infinity;
      const state = distance < tolerance ? "active" : distance < tolerance * 1.45 ? "near" : "waiting";
      return { state, distance, center, tip, tolerance };
    };
    const priority = (targets) => targets.reduce((score, target) =>
      score + (target.state === "active" ? 3 : target.state === "near" ? 1 : 0), 0);
    const first = centers.map((center, index) => pair(center, tips[index]));
    const second = centers.map((center, index) => pair(center, tips[1 - index]));
    const targets = priority(second) > priority(first) || (
      priority(second) === priority(first) &&
      second.reduce((sum, target) => sum + target.distance, 0) <
      first.reduce((sum, target) => sum + target.distance, 0)
    ) ? second : first;
    return { hasHand: true, targets };
  }

  function circleTime(targets, now) {
    if (previousSample?.time === handSeen) return 0;
    const angles = targets.map(({ tip, center, distance, tolerance }) =>
      distance > tolerance * 0.16 ? Math.atan2(tip.y - center.y, tip.x - center.x) : null);
    const previous = previousSample;
    previousSample = { time: handSeen, angles };
    const elapsed = previous ? (handSeen - previous.time) / 1000 : 0;
    if (elapsed <= 0 || elapsed > 0.25) {
      motionEvidence = angles.map(() => 0);
      return 0;
    }
    // 影像 y 軸向下，角度增加即順時針。只使用新偵測影格，靜止時不補時間。
    const valid = angles.map((angle, index) => {
      const before = previous.angles[index];
      const delta = angle === null || before === null ? 0 :
        Math.atan2(Math.sin(angle - before), Math.cos(angle - before));
      const clockwise = delta > 0.025 && delta < 1.5;
      motionEvidence[index] = clockwise
        ? Math.min(1, motionEvidence[index] + delta)
        : Math.max(0, motionEvidence[index] - 0.15 - Math.abs(delta));
      return clockwise && motionEvidence[index] >= 0.24;
    });
    if (!valid.every(Boolean)) return 0;
    lastMotion = now;
    everMoved = true;
    return elapsed;
  }

  function guideOperation(hasHand, states, placed, moving, now) {
    const dual = states.length === 2;
    if (!hasHand) return setPrompt("請將手移入畫面", "waiting", now);
    if (placed < states.length && everMoved) return setPrompt("回到痘痘位置", "near", now);
    if (dual && placed === 1) return setPrompt("另一指也要就位", "near", now);
    if (states.includes("near")) return setPrompt("再靠近一點", "near", now);
    if (!placed) return setPrompt(dual ? "請將雙手食指移至痘痘位置" : "請將食指移至痘痘位置", "waiting", now);
    if (moving) return setPrompt("保持動作", "active", now);
    return setPrompt(everMoved || now - readySince > 1200 ? "輕輕畫個圈" : dual ? "雙指同步畫圈" : "順時針畫圈", "active", now);
  }
  // ---------- 鏡頭與手臉偵測 ----------
  async function cameraLoop() {
    if (looping) return;
    looping = true;
    while (stream) {
      try {
        if (!modal && !document.hidden && video.readyState >= 2) {
          await hands.send({ image: video });
          await faceMesh.send({ image: video });
        }
      } catch (e) {
        hint.textContent = "辨識失敗，請重新整理頁面";
        phase = "error";
        stopCamera();
        break;
      }
      await new Promise((r) => setTimeout(r, 35));
    }
    looping = false;
  }
  function stopCamera() {
    stopBell();
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
  }
  function returnIntro() {
    finishModal();
    clearShortcut();
    resetCountdown();
    phase = "idle";
    waitingForFace = false;
    stopCamera();
    round = hold = age = growth = 0;
    acneSize = 1;
    face = null;
    hand = [];
    faceSeen = handSeen = 0;
    $("acneLayer").replaceChildren();
    $("progress").value = 0;
    $("seconds").textContent = "00:05";
    $("repetitions").textContent = `0 / ${roundNames.length}`;
    pause.disabled = true;
    play.hidden = true;
    XiuxingFrame.showStart();
    $("gameIntroStatus").textContent = "請按「允許」開啟鏡頭";
    $("start").focus({ preventScroll: true });
  }
  const modelRoot = "https://cdn.jsdelivr.net/npm/@mediapipe/";
  function loadModel(name, file) {
    if (window[name]) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = modelRoot + file;
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        reject(new Error("辨識套件未載入，請確認網路"));
      };
      document.head.append(script);
    });
  }

  async function start() {
    if (starting) return;
    if (stream) {
      reset();
      return;
    }
    starting = true;
    settings.disabled = true;
    $("start").disabled = true;
    $("gameIntroStatus").textContent = "請按「允許」開啟鏡頭";
    try {
      while (looping) await new Promise((r) => setTimeout(r, 35));
      // 進入遊戲才載入偵測套件，網路較慢時仍可先操作導入與設定。
      await Promise.all([
        loadModel("Hands", "hands@0.4/hands.min.js"),
        loadModel("FaceMesh", "face_mesh@0.4/face_mesh.js"),
      ]);
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
        audio: false,
      });
      video.srcObject = stream;
      await video.play();
      hands = new Hands({ locateFile: (f) => modelRoot + "hands@0.4/" + f });
      hands.setOptions({
        maxNumHands: 2,
        modelComplexity: 0,
        minDetectionConfidence: 0.55,
        minTrackingConfidence: 0.5,
      });
      hands.onResults((r) => {
        if (modal) return;
        hand = r.multiHandLandmarks || [];
        handSeen = performance.now();
      });
      faceMesh = new FaceMesh({
        locateFile: (f) => modelRoot + "face_mesh@0.4/" + f,
      });
      faceMesh.setOptions({
        maxNumFaces: 1,
        minDetectionConfidence: 0.55,
        minTrackingConfidence: 0.5,
      });
      faceMesh.onResults((r) => {
        if (modal) return;
        waitingForFace = false;
        face = r.multiFaceLandmarks?.[0];
        faceSeen = performance.now();
      });
      await hands.initialize();
      await faceMesh.initialize();
      XiuxingFrame.enterPlay();
      play.hidden = false;
      reset();
      cameraLoop();
    } catch (e) {
      stopCamera();
      $("gameIntroStatus").textContent = "無法啟動鏡頭：" + e.message;
    } finally {
      starting = false;
      settings.disabled = false;
      $("start").disabled = false;
    }
  }
  function finishModal() {
    modal = false;
    last = performance.now();
    waitingForFace = ["countdown", "active"].includes(phase);
    faceSeen = handSeen = 0;
  }
  function pauseGame() {
    clearShortcut();
    modal = true;
    resetMotion();
    pendingPrompt = undefined;
    bell.pause();
  }
  function completePractice() {
    clearShortcut();
    phase = "done";
    $("resultTitle").textContent = "修行成功";
    $("resultMessage").textContent = "修行圓滿！猴猴的痘痘都消失了";
    $("acneLayer").replaceChildren();
    $("progress").value = rounds.length;
    $("repetitions").textContent = `${rounds.length} / ${rounds.length}`;
    $("seconds").textContent = "00:00";
    pause.disabled = true;
    stopCamera();
    XiuxingFrame.complete();
  }

  function advanceAttempt() {
    attempt++;
    if (attempt === rounds[round].length) {
      round++;
      attempt = 0;
      $("repetitions").textContent = `${round} / ${rounds.length}`;
    }
    if (round === rounds.length) {
      completePractice();
    } else {
      spawn();
      updateAttemptProgress();
    }
  }

  function clearShortcut() {
    clearTimeout(pendingSkip);
    pendingSkip = undefined;
  }

  document.addEventListener("keydown", (event) => {
    if (event.code !== "Space" || modal || document.hidden ||
        !["active", "completeAttempt"].includes(phase) ||
        event.target.closest?.("button, input, textarea, select, [contenteditable]")) return;

    event.preventDefault();
    if (event.repeat) return;
    if (pendingSkip !== undefined) {
      completePractice();
      return;
    }
    const pointToSkip = currentPoint;
    pendingSkip = setTimeout(() => {
      pendingSkip = undefined;
      if (phase === "active" && currentPoint === pointToSkip && !modal && !document.hidden) {
        advanceAttempt();
      }
    }, shortcutWindow);
  });

  // ---------- 主迴圈 ----------
  function frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (!modal && !document.hidden) {
      if (waitingForFace) {
        requestAnimationFrame(frame);
        return;
      }
      if (phase === "ready" && faceReady(now)) {
        showCountdown();
      } else if (phase === "countdown") {
        if (!faceReady(now)) {
          resetCountdown();
          phase = "ready";
          hint.textContent = "請將臉對準鏡頭";
        } else {
          updateCountdown(dt);
        }
      } else if (phase === "active") {
        age += dt;
        const faceVisible = faceReady(now);
        const { hasHand, targets } = matchTargets(now, faceVisible);
        const states = targets.map((target) => target.state);
        const ok = states.every((state) => state === "active");
        if (currentPoint.type === "fleeing" && faceVisible && !states.includes("active")) {
          fleeElapsed += dt;
          if (fleeElapsed >= 2) {
            renderPoint(nextFleeingPoint(currentPoint));
            hint.textContent = "痘痘逃跑了！";
            updateAttemptProgress();
            requestAnimationFrame(frame);
            return;
          }
        } else {
          fleeElapsed = 0;
        }
        offTarget = ok ? 0 : offTarget + dt;
        const keepingHold = !ok && hold > 0 && offTarget < holdGrace;
        setExpression(ok ? "original" : "tired");
        if (ok) {
          readySince ??= now;
          hold = Math.min(requiredHold, hold + circleTime(targets, now));
          if (hold > 0) hint.textContent = `消滅 ${Math.max(1, Math.ceil(requiredHold - hold))}`;
        } else {
          readySince = undefined;
          resetMotion();
          if (!keepingHold) hold = 0;
          if (!keepingHold && age > 1) {
            const growDt = Math.min(dt, age - 1);
            growth += growDt;
            const growthRate = currentPoint.type === "volatile" ? 0.48 : 0.16;
            acneSize = Math.min(currentPoint.type === "fragments" ? 1 : 2, acneSize + growDt * growthRate);
          }
          hint.textContent = !faceVisible ? "請將臉對準鏡頭" : growth >= 0.6 ? "啊！痘痘長大了" : "痘痘出現";
        }
        const placed = renderFeedback(states, hold / requiredHold);
        guideOperation(hasHand, states, placed, now - lastMotion < promptDelay, now);
        updateAttemptProgress();
        renderHoldTime();
        if (hold >= requiredHold) finishAttempt();
      } else if (phase === "completeAttempt") {
        age += dt;
        if (age >= successFadeTime / 1000 && currentPoint.type === "boss") showBossFragments();
        else if (age >= 1.7) advanceAttempt();
      }
    } else {
      bell.pause();
      if (!modal) resetMotion();
    }
    requestAnimationFrame(frame);
  }
  XiuxingFrame.init({
    game: "face",
    intro: {
      title: "一比壓壓",
      steps: captions,
      stepLabels: ["第一步", "第二步", "第三步"],
      stepTimes: [3000, 3000, 3000],
      howto: [
        "臉對準在鏡頭內，猴猴的臉上會冒出痘痘。",
        "痘痘出現時，就要快速用食指消滅痘痘。",
        "依提示用單指或雙指順時針畫圈，直到倒數結束。雙指要同時對準兩個痘痘。",
      ],
      cam: "請按「允許」開啟鏡頭",
      startLabel: "開始修行",
    },
    screens: { end: $("result") },
    onStart: start,
    onPause: pauseGame,
    onResume: finishModal,
    onReset: returnIntro,
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearShortcut();
      resetMotion();
      pendingPrompt = undefined;
      bell.pause();
    }
  });
  addEventListener("pagehide", stopCamera);
  requestAnimationFrame(frame);
})();
