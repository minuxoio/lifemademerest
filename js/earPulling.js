(() => {
  const $ = (id) => document.getElementById(id);
  const video = $("camera");
  const modelRoot = "https://cdn.jsdelivr.net/npm/@mediapipe/";
  const duration = 40;
  const goal = 20;
  const pullSound = $("ear-pull-sound");
  window.XiuxingFrame?.registerEffect(pullSound);
  const releaseDelay = 70;
  const monkey = document.querySelector(".ear-monkey");
  const poses = [...monkey.querySelectorAll("[data-pose]")];
  let session;
  let modelScripts;
  let phase = "intro";
  let modalOpen = false;
  let lastFrame;
  let countdown = 0;
  let elapsed = 0;
  let repetitions = 0;
  let turns = [];
  let turnIndex = 0;
  let penalized = false;
  let counted = false;
  let earsClearSince;
  let lastGestureSample;

  // ---------- 畫面與素材 ----------
  function setPose(pose) {
    if (monkey.dataset.pose === pose) return;
    monkey.dataset.pose = pose;
    for (const image of poses) {
      image.classList.toggle("pose-inactive", image.dataset.pose !== pose);
    }
  }

  function show(view) {
    for (const name of ["countdown", "game"]) $(name).hidden = name !== view;
    document.querySelector(".gameHeader").hidden = view === "countdown";
    $("pauseToggle").disabled = view !== "game" || phase === "done";
  }

  // ---------- 鏡頭與手臉偵測 ----------
  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = url;
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        reject(new Error("無法載入辨識程式，請確認網路連線。"));
      };
      document.head.append(script);
    });
  }

  function stopCamera() {
    const current = session;
    session = undefined;
    if (!current) return;
    current.stream?.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
    // 等已送出的辨識影格結束，再釋放模型。
    current.work?.finally(() => {
      for (const model of [current.hands, current.face]) {
        if (model) Promise.resolve().then(() => model.close()).catch(() => {});
      }
    }).catch(() => {});
  }

  async function prepareCamera(current) {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("此頁無法使用鏡頭，請透過 HTTPS 或 localhost 開啟。");
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
    if (current !== session) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    current.stream = stream;
    video.srcObject = stream;
    await video.play();

    modelScripts ||= Promise.all([
      window.Hands || loadScript(modelRoot + "hands@0.4/hands.js"),
      window.FaceMesh || loadScript(modelRoot + "face_mesh@0.4/face_mesh.js"),
    ]).catch((error) => {
      modelScripts = undefined;
      throw error;
    });
    await modelScripts;
    if (current !== session) return;

    current.hands = new window.Hands({ locateFile: (file) => modelRoot + "hands@0.4/" + file });
    current.face = new window.FaceMesh({ locateFile: (file) => modelRoot + "face_mesh@0.4/" + file });
    current.hands.setOptions({ maxNumHands: 2, modelComplexity: 0, minDetectionConfidence: .45, minTrackingConfidence: .45 });
    current.face.setOptions({ maxNumFaces: 1, minDetectionConfidence: .55, minTrackingConfidence: .5 });
    current.hands.onResults(({ multiHandLandmarks }) => { current.handPoints = multiHandLandmarks ?? []; });
    current.face.onResults(({ multiFaceLandmarks }) => { current.facePoints = multiFaceLandmarks?.[0]; });
    await current.hands.initialize();
    if (current === session) await current.face.initialize();
  }

  function detect(current, time) {
    if (current.busy || video.readyState < 2 || time - current.lastSample < 55) return;
    current.busy = true;
    current.lastSample = time;
    current.work = (async () => {
      await current.hands.send({ image: video });
      if (session !== current) return;
      await current.face.send({ image: video });
      current.seen = performance.now();
    })().catch((error) => {
      if (session === current) showError(error);
    }).finally(() => { current.busy = false; });
  }

  function showError(error) {
    stopCamera();
    phase = "intro";
    show("intro");
    XiuxingFrame.showStart();
    $("start").disabled = false;
    $("gameIntroStatus").textContent = error?.name === "NotAllowedError"
      ? "請允許使用鏡頭後再試一次。"
      : error?.message || "鏡頭或辨識模型無法啟動，請再試一次。";
  }

  async function start() {
    if (phase === "loading") return;
    stopCamera();
    const current = { lastSample: 0 };
    session = current;
    phase = "loading";
    show("intro");
    XiuxingFrame.showStart();
    $("start").disabled = true;
    $("gameIntroStatus").textContent = "請按「允許」開啟鏡頭";
    current.work = prepareCamera(current);
    try {
      await current.work;
      if (session !== current) return;
      $("start").disabled = false;
      beginCountdown();
    } catch (error) {
      if (session === current) showError(error);
    }
  }

  function beginCountdown() {
    phase = "countdown";
    countdown = 0;
    lastFrame = undefined;
    $("count").textContent = "3";
    $("count-progress").value = 0;
    XiuxingFrame.enterPlay();
    show("countdown");
  }

  // ---------- 遊戲與計分 ----------
  function makeTurns() {
    const kinds = [true, true, true, true, false, false];
    for (let i = kinds.length - 1; i > 0; i--) {
      const other = Math.floor(Math.random() * (i + 1));
      [kinds[i], kinds[other]] = [kinds[other], kinds[i]];
    }
    return kinds.map((full, i) => ({
      start: 4 + i * 5.5 + Math.random() * 1.5,
      length: full ? 2 + Math.random() * .5 : .5 + Math.random() * .3,
      full,
    }));
  }

  function beginGame() {
    phase = "playing";
    elapsed = repetitions = turnIndex = 0;
    turns = makeTurns();
    penalized = false;
    lastGestureSample = undefined;
    counted = false;
    earsClearSince = undefined;
    setPose("01");
    delete $("game").dataset.angry;
    $("instruction").textContent = "雙手放到耳邊";
    $("hint").textContent = "雙手靠近耳垂";
    renderProgress();
    show("game");
  }

  function renderProgress() {
    $("seconds").textContent = `00:${String(Math.ceil(duration - elapsed)).padStart(2, "0")}`;
    $("progress").value = elapsed;
    const count = String(repetitions);
    if ($("round").textContent !== count) $("round").textContent = count;
    monkey.style.setProperty("--ear-extension", String(1 + repetitions * .025));
  }

  // 用臉寬正規化耳邊的辨識範圍。
  function readHands(current) {
    const lm = current.facePoints;
    const aspect = video.videoWidth / video.videoHeight || 1;
    const xy = (point) => ({ x: point.x * aspect, y: point.y });
    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const sides = [xy(lm[234]), xy(lm[454])].sort((a, b) => a.x - b.x);
    const width = distance(...sides);
    if (!width) return;
    const anchors = sides.map((point, index) => ({
      x: point.x + (index === 0 ? -1 : 1) * width * .08,
      y: point.y + width * .14,
    }));
    const hands = (current.handPoints ?? []).map((hand) => {
      const thumb = xy(hand[4]), finger = xy(hand[8]);
      return { x: (thumb.x + finger.x) / 2, y: (thumb.y + finger.y) / 2 };
    });
    const middle = (anchors[0].x + anchors[1].x) / 2;
    return anchors.map((anchor, index) =>
      hands.some((center) =>
        (index === 0 ? center.x < middle : center.x > middle) &&
        distance(center, anchor) <= width * .32,
      ),
    );
  }

  function updateGesture(near, sample, canScore) {
    if (sample === lastGestureSample) return;
    lastGestureSample = sample;
    if (!near.some(Boolean)) {
      earsClearSince ??= sample;
      if (sample - earsClearSince >= releaseDelay) counted = false;
      return;
    }
    earsClearSince = undefined;
    if (canScore && !counted && near.every(Boolean)) {
      repetitions++;
      counted = true;
      if (!pullSound.error) {
        pullSound.currentTime = 0;
        pullSound.play().catch(() => {});
      }
    }
  }

  function finish(won) {
    phase = "done";
    stopCamera();
    $("pauseToggle").disabled = true;
    $("resultTitle").textContent = won ? "修行圓滿！" : "時間到";
    $("resultMessage").textContent = won ? "你完成了摸耳修行。" : "可以再試一次，跟著自己的節奏。";
    XiuxingFrame.complete();
  }

  function play(delta, time) {
    elapsed = Math.min(duration, elapsed + delta);
    const current = session;
    const reading = current?.facePoints && time - current.seen < 600
      ? readHands(current)
      : undefined;
    let turn = turns[turnIndex];
    while (turn && elapsed >= turn.start + turn.length) {
      turn = turns[++turnIndex];
      penalized = false;
      delete $("game").dataset.angry;
    }

    const isTurning = Boolean(turn && elapsed >= turn.start);
    if (reading) updateGesture(reading, current.seen, !isTurning);
    else earsClearSince = undefined;

    if (isTurning) {
      const part = (elapsed - turn.start) / turn.length;
      if (turn.full && part >= .25 && part < .74) {
        const front = part >= .38 && part < .62;
        setPose(front ? "04" : "03");
        $("hint").textContent = front ? "猴猴回頭了，放下雙手" : "立即放手";
        if (front && part >= .46 && !penalized && reading?.some(Boolean)) {
          penalized = true;
          repetitions = Math.max(0, repetitions - 2);
          $("game").dataset.angry = "true";
        }
      } else {
        setPose("02");
        $("hint").textContent = "猴猴開始警戒，準備放手";
      }
      if (penalized) $("hint").textContent = "被發現了！扣 2 次";
    } else {
      setPose("01");
      if (!reading) {
        $("hint").textContent = "請讓臉部與手進入鏡頭";
      } else if (counted) {
        $("hint").textContent = "已計 1 次，請將雙手移開";
      } else {
        $("hint").textContent = "請把雙手放到耳邊";
      }
    }
    renderProgress();
    if (repetitions >= goal || elapsed >= duration) finish(repetitions >= goal);
  }

  // ---------- 主迴圈 ----------
  function frame(time) {
    const delta = lastFrame === undefined ? 0 : (time - lastFrame) / 1000;
    lastFrame = time;
    if (!modalOpen && !document.hidden) {
      if (phase === "countdown") {
        countdown = Math.min(3, countdown + delta);
        const count = String(Math.max(1, Math.ceil(3 - countdown)));
        if ($("count").textContent !== count) $("count").textContent = count;
        $("count-progress").value = countdown;
        if (countdown === 3) {
          beginGame();
        }
      } else if (phase === "playing") {
        if (session) detect(session, time);
        play(delta, time);
      }
    }
    requestAnimationFrame(frame);
  }

  function closeModal() {
    if (session) session.seen = undefined;
    earsClearSince = undefined;
    modalOpen = false;
    lastFrame = undefined;
  }

  $("retry").addEventListener("click", start);
  function pause() {
    modalOpen = true;
    pullSound.pause();
  }

  function returnIntro() {
    closeModal();
    stopCamera();
    phase = "intro";
    elapsed = repetitions = 0;
    counted = false;
    earsClearSince = undefined;
    renderProgress();
    show("intro");
    XiuxingFrame.showStart();
    $("start").focus({ preventScroll: true });
  }
  addEventListener("pagehide", stopCamera);
  document.addEventListener("visibilitychange", () => {
    lastFrame = undefined;
    earsClearSince = undefined;
  });
  addEventListener("pageshow", (event) => {
    if (event.persisted && phase !== "intro" && phase !== "done") {
      phase = "intro";
      $("start").disabled = false;
      $("gameIntroStatus").textContent = "請按「允許」開啟鏡頭";
      show("intro");
      XiuxingFrame.showStart();
    }
  });
  XiuxingFrame.init({
    game: "ear",
    intro: {
      title: "摸耳狀元",
      intro: "上班摸魚，修行摸耳！",
      steps: [
        "雙手同時放到左右耳邊就計一次。",
        "移開雙手後，可再做下一次。",
        "猴猴回頭時要放手，被發現會扣 2 次。",
      ],
      howto: [
        "趁猴猴背對著你，40 秒內完成 20 次。",
        "猴猴回頭時要放手，被發現會扣 2 次。",
        "休行可以，別被抓包！",
      ],
      cam: "請按「允許」開啟鏡頭",
      startLabel: "開始修行",
    },
    screens: { end: $("result") },
    onStart: start,
    onPause: pause,
    onResume: closeModal,
    onReset: returnIntro,
  });
  requestAnimationFrame(frame);
})();
