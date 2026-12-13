(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const play = $("play"),
    pause = $("pauseToggle"),
    settings = $("menuToggle"),
    video = $("camera"),
    hint = $("hint");
  const captions = ["將臉對準鏡頭", "依照光點提示放好手指", "保持五秒，看看猴猴的反應！"];
  const roundNames = ["第一關", "第二關", "第三關"];
  const holdSeconds = 5;
  const revealInterval = 0.5;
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
        { tip: 8, label: "食指・眼尾外上方", art: [72, 43], anchor: 33, dx: -0.1, dy: -0.12 },
        { tip: 12, label: "中指・眼尾外下方", art: [72, 55], anchor: 33, dx: -0.1, dy: 0.12 },
      ],
    },
    think: {
      message: "原來你在思考人生！",
      image: "monkeyThink.png",
      targets: [
        { tip: 4, label: "拇指・下巴", art: [54, 76], anchor: 152, dy: -0.04 },
        { tip: 8, label: "食指・臉頰", art: [69, 59], anchor: 123 },
      ],
    },
    quiet: {
      message: "原來你在叫世界安靜！",
      image: "monkeyQuiet.png",
      targets: [
        { tip: 8, label: "食指・人中附近", art: [54, 63], anchor: 164 },
      ],
    },
    cute: {
      message: "原來你在裝可愛！",
      image: "monkeyCute.png",
      bothHands: true,
      targets: [
        { tip: 8, label: "左手食指・左臉頰", art: [39, 59], anchor: 352 },
        { tip: 8, label: "右手食指・右臉頰", art: [69, 59], anchor: 123 },
      ],
    },
  };
  const rounds = [gestures.peace, gestures.think, gestures.quiet];
  const layer = $("haloLayer");
  const feedback = $("operationFeedback");
  const dots = $("operationDots");
  const guides = $("fingerGuides");
  const originalImage = $("monkey").getAttribute("src");
  // 插畫到位後將對應檔名加入清單，尚未提供的圖不發送請求。
  const availableImages = new Set();
  let currentPoint;
  let round = 0, hold = 0, age = 0;
  let phase = "idle", modal = false, last = performance.now();
  let stream, hands, faceMesh, face, hand = [];
  let faceSeen = 0, handSeen = 0, starting = false, looping = false;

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
  function resetArtwork() {
    if (monkey.getAttribute("src") !== originalImage) monkey.src = originalImage;
    setExpression("tired");
    layer.replaceChildren();
    layer.classList.remove("isHolding");
    feedback.hidden = true;
  }

  function updateText(id, value) {
    const element = $(id);
    if (element.textContent !== value) element.textContent = value;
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
    hint.textContent = "請將臉對準鏡頭";
    renderProgress();
    pause.disabled = false;
    last = performance.now();
  }

  function revealTarget() {
    const target = currentPoint.targets[layer.childElementCount];
    const halo = document.createElement("span");
    halo.className = "pp-target";
    halo.style.left = target.art[0] + "%";
    halo.style.top = target.art[1] + "%";
    layer.append(halo);
    dots.append(document.createElement("span"));
    const guide = document.createElement("li");
    guide.textContent = target.label;
    guides.append(guide);
  }

  function spawn() {
    resetArtwork();
    currentPoint = rounds[round];
    phase = "active";
    age = hold = 0;
    hand = [];
    $("roundHeading").textContent = roundNames[round];
    dots.replaceChildren();
    guides.replaceChildren();
    feedback.hidden = false;
    $("operationMessage").textContent = currentPoint.bothHands ? "雙手各用一指" :
      currentPoint.targets.length === 2 ? "請用同一隻手" : "請用單手";
    revealTarget();
    renderProgress();
  }

  function finishAttempt() {
    phase = "feedback";
    age = 0;
    playBell();
    layer.classList.remove("isHolding");
    for (const halo of layer.children) halo.classList.add("pp-cleared");
    feedback.hidden = true;
    setExpression("original");
    if (availableImages.has(currentPoint.image)) {
      monkey.src = "./img/pointPressing/" + currentPoint.image;
    }
    hint.textContent = currentPoint.message;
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
    const centers = targets.map(({ anchor, dx = 0, dy = 0 }) => ({
      x: face[anchor].x + dx * width / video.videoWidth,
      y: face[anchor].y + dy * width / video.videoHeight,
    }));
    const radius = currentPoint === gestures.peace ? width * 0.11 : width * 0.16;
    // 整組評分後選擇同一手的結果，不能拼接兩隻手各自到位的手指。
    let best = waiting, bestScore = -1;
    for (let i = 0; i < hand.length; i++) {
      let score = 0;
      const states = targets.map(({ tip }, index) => {
        const finger = hand[currentPoint.bothHands && index === 1 ? 1 - i : i]?.[tip];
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
    age += dt;
    const total = currentPoint.targets.length;
    if (layer.childElementCount < total && age >= layer.childElementCount * revealInterval) {
      revealTarget();
    }
    const states = matchTargets(now);
    const placed = states.filter(state => state === "active").length;
    const holding = placed === total;
    states.forEach((state, i) => {
      for (const item of [layer.children[i], dots.children[i], guides.children[i]]) {
        if (item.dataset.state !== state) item.dataset.state = state;
      }
    });
    updateText("operationCount", placed + " / " + total);
    const wasHolding = layer.classList.contains("isHolding");
    layer.classList.toggle("isHolding", holding);
    const message = !faceReady(now) ? "請將臉對準鏡頭" : holding ? "保持這個位置" :
      currentPoint === gestures.peace ? "靠近眼尾外側即可，不要按壓眼睛" : "依照光點提示放好手指";
    if (hint.textContent !== message) hint.textContent = message;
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
    $("resultTitle").textContent = "修行成功";
    $("resultMessage").textContent = "修行圓滿！";
    $("progress").value = rounds.length;
    updateText("repetitions", rounds.length + " / " + rounds.length);
    updateText("seconds", "5 / 5 秒");
    pause.disabled = true;
    stopCamera();
    XiuxingFrame.complete();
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
        "跟著猴猴臉上的光點，用右側提示的手指靠近自己的臉。",
        "光點全部變綠後，保持五秒。眼睛附近只需靠近，不要按壓。",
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
      hand = [];
      bell.pause();
    }
  });
  addEventListener("pagehide", stopCamera);
  requestAnimationFrame(frame);
})();
