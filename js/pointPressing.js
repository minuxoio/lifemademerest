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
  const feedbackSeconds = 2;
  const shortcutWindow = 300;
  let pendingSkip, waitingForFace = false;

  // 圖片座標以百分比表示。前鏡頭未翻轉，圖上右側對應原始影像左側。
  // tip 是 Hands 指尖編號，anchor 是 FaceMesh 特徵點，偏移量以臉寬為單位。
  const gestures = {
    peace: {
      message: "原來你在比耶！",
      image: "monkeyPeace.png",
      targets: [
        { tip: 8, label: "食指靠近眉毛中央上方", art: [64.4, 41], anchor: 105, dy: -0.02 },
        { tip: 12, label: "同手中指靠近瞳孔正下方的眼眶下緣", art: [64.4, 55], anchor: 145, dy: 0.12 },
      ],
    },
    think: {
      message: "原來你在思考人生！",
      image: "monkeyThink.png",
      targets: [
        { tip: 8, label: "用單手食指輕觸下唇與下巴之間", art: [53.5, 73], anchor: 17 },
      ],
    },
    quiet: {
      message: "原來你在叫世界安靜！",
      image: "monkeyQuiet.png",
      targets: [
        { tip: 8, label: "食指輕觸人中附近", art: [54, 63], anchor: 164 },
      ],
    },
    cute: {
      message: "原來你在裝可愛！",
      image: "monkeyCute.png",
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
  const originalImage = $("monkey").getAttribute("src");
  // 插畫到位後將對應檔名加入清單，尚未提供的圖不發送請求。
  const availableImages = new Set();
  let currentPoint;
  let round = 0, hold = 0, age = 0;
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
    if (monkey.getAttribute("src") !== originalImage) monkey.src = originalImage;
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
    if (availableImages.has(currentPoint.image)) {
      monkey.src = "./img/pointPressing/" + currentPoint.image;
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
    const radius = currentPoint === gestures.peace ? width * 0.11 : width * 0.16;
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
        if (distance <= radius) { score += 3; return "active"; }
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
    states.forEach((state, i) => {
      const halo = layer.children[i];
      if (halo.dataset.state === state) return;
      halo.dataset.state = state;
      // 只在手指剛到位時播放，持續按摩不重播。
      if (state === "active") playBell();
    });

    // 已出現的光點保留到本關結束，新光點從下一幀開始判定。
    const missing = states.findIndex(state => state !== "active");
    const holding = missing === -1 && states.length === targets.length;
    if (missing === -1 && !holding) revealTarget();
    const wasHolding = layer.classList.contains("isHolding");
    layer.classList.toggle("isHolding", holding);
    if (!faceReady(now)) showHint("請將臉對準鏡頭");
    else if (holding) showHint("持續按摩穴位5秒");
    else showHint(targets[missing === -1 ? states.length : missing].label);

    // 只計算連續到位的時間，離開即停止波紋並重新累積。
    if (!holding) hold = 0;
    else if (wasHolding) hold = Math.min(holdSeconds, hold + dt);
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
        hand = r.multiHandLandmarks || [];
        handedness = r.multiHandedness || [];
        handSeen = performance.now();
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
