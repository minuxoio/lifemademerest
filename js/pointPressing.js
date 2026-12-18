(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const play = $("play"),
    pause = $("pauseToggle"),
    settings = $("menuToggle"),
    video = $("camera"),
    hint = $("hint");
  const captions = ["將臉對準鏡頭", "依照光點提示放好手指", "保持五秒，看看猴猴的反應！"];
  const roundNames = ["第一關", "第二關", "第三關", "第四關"];
  const holdSeconds = 5;
  const graceSeconds = 0.8;
  const decayPerSecond = 0.5;
  const radiusScale = 1.4;
  const releaseScale = 1.2;
  const feedbackSeconds = 2;
  const expressionSeconds = 1.5;
  const shortcutWindow = 300;
  let pendingSkip, waitingForFace = false;

  // 圖片座標以百分比表示。前鏡頭未翻轉，圖上右側對應原始影像左側。
  // tip 是 Hands 指尖編號，anchor 是 FaceMesh 特徵點，偏移量以臉寬為單位。
  const gestures = {
    peace: {
      message: "原來你在比耶！",
      image: "monkeyCute.svg",
      headOffset: "1.7%",
      handPoses: ["rotate(-54deg)", "rotate(-129deg)"],
      targets: [
        { tip: 8, label: "食指靠近眉毛中央上方", art: [64.4, 41], anchor: 105, dy: -0.02 },
        { tip: 12, label: "同手中指靠近瞳孔正下方的眼眶下緣", art: [64.4, 55], anchor: 145, dy: 0.12 },
      ],
    },
    think: {
      message: "原來你在思考人生！",
      image: "monkeyThinking.svg",
      headOffset: "-0.2%",
      handPoses: ["rotate(22deg)"],
      targets: [
        { tip: 8, label: "用單手食指輕觸下唇與下巴之間", art: [53.5, 73], anchor: 17 },
      ],
    },
    quiet: {
      message: "原來你在叫世界安靜！",
      image: "monkeyHmmmm.svg",
      headOffset: "2.6%",
      handPoses: ["rotate(-18deg)"],
      targets: [
        { tip: 8, label: "食指輕觸人中附近", art: [54, 63], anchor: 164 },
      ],
    },
    cute: {
      message: "原來你在裝可愛！",
      image: "monkeyShy.svg",
      headOffset: "-2.5%",
      handPoses: ["rotate(16deg)", "scaleX(-1) rotate(16deg)"],
      bothHands: true,
      targets: [
        { tip: 8, label: "左手食指輕觸左臉頰下方", art: [40, 63], anchor: 291, side: 454, handLabel: "Right" },
        { tip: 8, label: "右手食指輕觸右臉頰下方", art: [67, 63], anchor: 61, side: 234, handLabel: "Left" },
      ],
    },
  };
  const rounds = [gestures.peace, gestures.cute, gestures.think, gestures.quiet];
  $("progress").max = rounds.length;
  $("repetitions").dataset.goal = rounds.length;
  const layer = $("haloLayer");
  let currentPoint;
  let round = 0, hold = 0, age = 0;
  let awaySeconds = 0;
  const fingerGrace = [];
  let phase = "idle", modal = false, last = performance.now();
  let stream, hands, faceMesh, face, hand = [], handedness = [];
  let faceSeen = 0, handSeen = 0, starting = false, looping = false;

  const bell = document.createElement("audio");
  bell.preload = "auto";
  bell.dataset.audio = "sfx";
  bell.src = "./assets/audio/pointPressing.mp3";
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
  // 表情和手勢保留完整畫布，與光點共用原圖的百分比座標。
  for (const point of rounds) {
    const group = document.createElement("div");
    group.className = "pp-expression";
    const faceImage = new Image();
    faceImage.alt = "";
    faceImage.style.left = point.headOffset;
    faceImage.src = "./img/pointPressing/" + point.image;
    group.append(faceImage);
    point.targets.forEach(({ art }, index) => {
      const finger = new Image();
      finger.alt = "";
      finger.className = "pp-hand";
      finger.src = "./img/pointPressing/monkey_hmmm_hand-glow.svg";
      finger.style.left = art[0] + "%";
      finger.style.top = art[1] + "%";
      finger.style.transform = point.handPoses[index];
      group.append(finger);
    });
    monkeyDetails.insertBefore(group, layer);
    point.expression = group;
  }
  function restoreExpression() {
    currentPoint?.expression.classList.remove("isVisible");
    monkey.classList.remove("isFading");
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
  function resetArtwork() {
    restoreExpression();
    layer.replaceChildren();
    layer.classList.remove("isHolding");
  }

  function updateText(id, value) {
    const element = $(id);
    if (element.textContent !== value) element.textContent = value;
  }

  // 淡出期間只保留最新指示，避免逐幀偵測重複啟動動畫。
  let nextHint = hint.textContent, hintTimer;
  function showHint(message) {
    if (message === nextHint) return;
    nextHint = message;
    clearTimeout(hintTimer);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || play.hidden) {
      hint.textContent = message;
      hint.classList.remove("isFading");
      return;
    }
    hint.classList.add("isFading");
    hintTimer = setTimeout(() => {
      hint.textContent = nextHint;
      hint.classList.remove("isFading");
    }, 100);
  }

  function renderProgress() {
    updateText("seconds", Math.floor(hold) + " / " + holdSeconds + " 秒");
    $("progress").value = round + hold / holdSeconds;
    updateText("repetitions", (round + Number(phase === "feedback")) + " / " + rounds.length);
  }

  function reset() {
    clearShortcut();
    stopBell();
    resetArtwork();
    round = hold = age = 0;
    phase = "ready";
    face = null;
    hand = [];
    faceSeen = handSeen = 0;
    waitingForFace = false;
    $("roundHeading").textContent = roundNames[round];
    showHint("請將臉對準鏡頭");
    renderProgress();
    pause.disabled = false;
    last = performance.now();
  }

  function revealTarget() {
    const target = currentPoint.targets[layer.childElementCount];
    const halo = document.createElement("span");
    halo.className = "pp-target targetHalo";
    halo.style.left = target.art[0] + "%";
    halo.style.top = target.art[1] + "%";
    halo.addEventListener("click", () => {
      if (phase === "active" && !modal) playBell();
    });
    layer.append(halo);
  }

  function spawn() {
    resetArtwork();
    currentPoint = rounds[round];
    phase = "active";
    age = hold = 0;
    awaySeconds = 0;
    fingerGrace.length = 0;
    hand = [];
    $("roundHeading").textContent = roundNames[round];
    revealTarget();
    showHint(currentPoint.targets[0].label);
    renderProgress();
  }

  function finishAttempt() {
    phase = "feedback";
    age = 0;
    layer.classList.remove("isHolding");
    for (const halo of layer.children) halo.classList.add("pp-cleared");
    playBell();
    const group = currentPoint.expression;
    if (Array.from(group.children).every(image => image.complete && image.naturalWidth)) {
      group.classList.add("isVisible");
      monkey.classList.add("isFading");
    }
    showHint(currentPoint.message);
    renderProgress();
  }

  // 將距離換算到同一個像素比例，避免寬畫面令垂直判定範圍失真。
  function dist(a, b) {
    return Math.hypot((a.x - b.x) * video.videoWidth, (a.y - b.y) * video.videoHeight);
  }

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
  // 依左右手標籤配對前一筆資料，避免 MediaPipe 改變回傳順序時混合兩手。
  function updateHands(result, now) {
    const labels = result.multiHandedness || [];
    const elapsed = now - handSeen;
    const weight = 1 - Math.exp(-elapsed / 70);
    hand = (result.multiHandLandmarks || []).map((points, i) => {
      const label = labels[i]?.label;
      const previous = hand[label ? handedness.findIndex(h => h.label === label) : i];
      if (!previous || elapsed <= 0 || elapsed > 350) return points;
      // 只平滑食指和中指；手掌大幅移動時直接採用新座標。
      if (Math.hypot(points[0].x - previous[0].x, points[0].y - previous[0].y) > 0.15) return points;
      const smoothed = points.slice();
      for (const tip of [8, 12]) {
        const from = previous[tip], to = points[tip];
        smoothed[tip] = {
          x: from.x + (to.x - from.x) * weight,
          y: from.y + (to.y - from.y) * weight,
        };
      }
      return smoothed;
    });
    handedness = labels;
    handSeen = now;
  }

  function matchTargets(now) {
    const targets = currentPoint.targets.slice(0, layer.childElementCount);
    const waiting = targets.map(() => "waiting");
    if (!video.videoWidth || !video.videoHeight || !faceReady(now) || !hand.length || now - handSeen > 350) return waiting;
    const width = dist(face[234], face[454]);
    if (!width) return waiting;
    const centers = targets.map(({ anchor, side, dy = 0 }) => {
      const point = face[anchor];
      if (currentPoint === gestures.peace) {
        // 沿臉部縱軸把眉毛與下眼瞼的高度投影到同一條瞳孔中心線。
        const iris = face[468] ?? {
          x: (face[33].x + face[133].x) / 2,
          y: (face[33].y + face[133].y) / 2,
        };
        const vx = (face[234].y - face[454].y) * video.videoHeight / width;
        const vy = (face[454].x - face[234].x) * video.videoWidth / width;
        const height = (point.x - iris.x) * video.videoWidth * vx +
          (point.y - iris.y) * video.videoHeight * vy + dy * width;
        return { x: iris.x + vx * height / video.videoWidth, y: iris.y + vy * height / video.videoHeight };
      }
      // 沉思取下唇下緣與下巴尖端的中點。
      if (currentPoint === gestures.think) return {
        x: (point.x + face[152].x) / 2,
        y: (point.y + face[152].y) / 2,
      };
      // 從嘴角朝同側臉緣移動，落在嘴角斜上方。
      if (side) return {
        x: point.x + (face[side].x - point.x) * .34,
        y: point.y + (face[side].y - point.y) * .34,
      };
      return { x: point.x, y: point.y + dy * width / video.videoHeight };
    });
    const radius = width * (currentPoint === gestures.peace ? 0.11 : 0.16) * radiusScale;
    // 整組評分後選擇同一手的結果，不能拼接兩隻手各自到位的手指。
    let best = waiting, bestScore = -1;
    for (let i = 0; i < hand.length; i++) {
      let score = 0;
      const states = targets.map(({ tip, handLabel }, index) => {
        const handIndex = currentPoint.bothHands && index === 1 ? 1 - i : i;
        // Hands 以鏡像輸入標示左右手，未翻轉的前鏡頭標籤與玩家相反。
        const detected = handedness[handIndex];
        if (handLabel && detected?.label && detected.label !== handLabel) return "waiting";
        const finger = hand[handIndex]?.[tip];
        const distance = finger ? dist(finger, centers[index]) : Infinity;
        const limit = fingerGrace[index] > 0 ? radius * releaseScale : radius;
        if (distance <= limit) { score += 3; return "active"; }
        if (distance <= radius * 1.65) { score++; return "near"; }
        return "waiting";
      });
      if (score > bestScore) { bestScore = score; best = states; }
    }
    return best;
  }

  function updatePress(now, dt) {
    const targets = currentPoint.targets;
    const states = matchTargets(now);
    // 每個指尖獨立保留綠光，短暫不同步時不重播提示音，也不把容錯時間計入按壓。
    const visibleStates = states.map((state, i) => {
      fingerGrace[i] = state === "active" ? graceSeconds : Math.max(0, (fingerGrace[i] || 0) - dt);
      return fingerGrace[i] > 0 ? "active" : state;
    });
    visibleStates.forEach((state, i) => {
      const halo = layer.children[i];
      if (halo.dataset.state === state) return;
      halo.dataset.state = state;
      // 只在手指剛到位時播放，持續按摩不重播。
      if (state === "active") playBell();
    });

    // 已出現的光點保留到本關結束，新光點從下一幀開始判定。
    const missing = visibleStates.findIndex(state => state !== "active");
    const allVisible = missing === -1 && states.length === targets.length;
    if (missing === -1 && !allVisible) revealTarget();
    layer.classList.toggle("isHolding", allVisible);
    if (allVisible) showHint("持續按摩穴位5秒");
    else if (!faceReady(now)) showHint("請將臉對準鏡頭");
    else showHint(targets[missing === -1 ? states.length : missing].label);

    const pressing = states.length === targets.length && states.every(state => state === "active");
    if (pressing) {
      awaySeconds = 0;
      hold = Math.min(holdSeconds, hold + dt);
    } else {
      awaySeconds += dt;
      const decayTime = Math.min(dt, Math.max(0, awaySeconds - graceSeconds));
      hold = Math.max(0, hold - decayTime * decayPerSecond);
    }
    renderProgress();
    if (hold >= holdSeconds) finishAttempt();
  }

  // ---------- 鏡頭與手臉偵測 ----------
  async function cameraLoop() {
    if (looping) return;
    looping = true;
    while (stream) {
      try {
        if (phase !== "feedback" && !modal && !document.hidden && video.readyState >= 2) {
          await hands.send({ image: video });
          if (!modal && stream && phase !== "feedback") await faceMesh.send({ image: video });
        }
      } catch (e) {
        showHint("辨識失敗，請重新整理頁面");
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
    phase = "idle";
    waitingForFace = false;
    stopCamera();
    resetArtwork();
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
        if (modal || phase === "feedback") return;
        updateHands(r, performance.now());
      });
      faceMesh = new FaceMesh({
        locateFile: (f) => modelRoot + "face_mesh@0.4/" + f,
      });
      faceMesh.setOptions({
        maxNumFaces: 1,
        refineLandmarks: true,
        minDetectionConfidence: 0.55,
        minTrackingConfidence: 0.5,
      });
      faceMesh.onResults((r) => {
        if (modal || phase === "feedback") return;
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
    waitingForFace = phase === "active";
    hand = [];
    faceSeen = handSeen = 0;
  }
  function pauseGame() {
    clearShortcut();
    modal = true;
    bell.pause();
  }
  function completePractice() {
    clearShortcut();
    phase = "done";
    resetArtwork();
    XiuxingFrame.setProgress(rounds.length, {
      duration: rounds.length, count: rounds.length, goal: rounds.length,
    });
    pause.disabled = true;
    stopCamera();
    XiuxingFrame.complete();
    updateText("repetitions", rounds.length + " / " + rounds.length);
    updateText("seconds", holdSeconds + " / " + holdSeconds + " 秒");
  }

  function advanceAttempt() {
    round++;
    if (round === rounds.length) completePractice();
    else spawn();
  }

  function clearShortcut() {
    clearTimeout(pendingSkip);
    pendingSkip = undefined;
  }

  document.addEventListener("keydown", (event) => {
    if (event.code !== "Space" || modal || document.hidden ||
        phase !== "active" ||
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
    if (!modal && !document.hidden && !waitingForFace) {
      if (phase === "ready" && faceReady(now)) spawn();
      else if (phase === "active") updatePress(now, dt);
      else if (phase === "feedback") {
        if (age < expressionSeconds && age + dt >= expressionSeconds) restoreExpression();
        age += dt;
        if (age >= feedbackSeconds) advanceAttempt();
      }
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
        "跟著猴猴臉上的光點，用上方提示的手指靠近自己的臉。",
        "光點全部變綠後，保持五秒。眼睛附近只需靠近，不碰眼球或眼瞼。",
      ],
      cam: "請按「允許」開啟鏡頭",
      startLabel: "開始修行",
    },
    screens: {},
    onStart: start,
    onPause: pauseGame,
    onResume: finishModal,
    onReset: returnIntro,
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearShortcut();
      hand = [];
      bell.pause();
    }
  });
  addEventListener("pagehide", stopCamera);
  requestAnimationFrame(frame);
})();
