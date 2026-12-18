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
  const artwork = monkey.querySelector(".earArtwork");
  const earLights = $("earLights");
  const warningSeconds = 1;
  const angerSeconds = 2.5;
  const prompts = {
    pull: ["偷拉耳朵", "雙手同時摸耳垂，再放開"],
    warning: ["小心轉身", "準備放下雙手"],
    freeze: ["不要動！", "放下雙手，等猴猴轉回去"],
  };
  let audioContext;
  let tone;
  const frameSeconds = .09;
  let pictures;
  const stretchDuration = .25;
  let earProgress = 0;
  let stretchFrom = 0;
  let stretchTarget = 0;
  let stretchTime = 0;
  let drawnProgress;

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
  let counted = false;
  let earsClearSince;
  let lastGestureSample;

  // ---------- 畫面與素材 ----------
  // 姿勢 8 是背面（16），轉到姿勢 1 時正面看向玩家（09）。
  async function loadPose(number) {
    const file = number === 9 ? "asset-9-final-glow.svg" : `asset-${number}-glow.svg`;
    const response = await fetch(`./img/earPulling/${file}`);
    if (!response.ok) throw new Error(`無法載入 ${file}`);
    const doc = new DOMParser().parseFromString(await response.text(), "image/svg+xml");
    const svg = doc.documentElement;
    const ears = svg.querySelectorAll('path[fill="url(#monkey-0)"], path[fill="url(#monkey-1)"]');
    if (!ears.length) throw new Error(`找不到 ${file} 的耳朵`);

    // 各圖裁切範圍不同，以蓮座中心與底緣對齊原本的畫面座標。
    const { width, height } = svg.viewBox.baseVal;
    svg.setAttribute("width", width * 2);
    svg.setAttribute("height", height * 2);
    svg.setAttribute("x", number === 16 ? 144 : 205);
    svg.setAttribute("y", 952 - height * 2);
    return { svg, ears };
  }

  async function loadPictures() {
    if (!pictures) pictures = await Promise.all(Array.from({ length: 8 }, (_, i) => loadPose(i + 9)));
  }

  function updateEars(delta) {
    const target = repetitions / goal;
    if (target !== stretchTarget) {
      // 連續計分或扣分時從目前畫面續接，不跳到上次的終點。
      stretchFrom = earProgress;
      stretchTarget = target;
      stretchTime = 0;
      return;
    }
    if (earProgress === target) return;
    stretchTime = Math.min(stretchDuration, stretchTime + delta);
    const t = stretchTime / stretchDuration;
    earProgress = t === 1 ? target : stretchFrom + (target - stretchFrom) * t * t * (3 - 2 * t);
  }

  function setPose(pose) {
    if (Number(monkey.dataset.pose) === pose && drawnProgress === earProgress) return;
    const { svg, ears } = pictures[pose - 1];
    // 只掛載當前影格，避免各圖的同名漸層與濾鏡互相覆蓋。
    if (artwork.firstElementChild !== svg) artwork.replaceChildren(svg);
    monkey.dataset.pose = String(pose);
    drawnProgress = earProgress;
    // 固定耳根，將約 105 單位的耳朵拉長 61 單位，對應原 09 圖的 122px 增量。
    const scale = 1 + earProgress * 61 / 105;
    // 光暈跟著背面耳垂的伸長量移動，轉身期間由 CSS 隱藏。
    if (pose === 8) {
      const offset = 106 * earProgress;
      earLights.setAttribute("transform", `translate(0 ${offset})`);
      monkey.style.setProperty("--earLightY", `${(412 + offset) / 1014 * 100}%`);
    }
    for (const ear of ears) {
      ear.setAttribute("transform", `translate(0 88) scale(1 ${scale}) translate(0 -88)`);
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
    clearFeedback();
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
    if (window.AudioContext) {
      audioContext ??= new AudioContext();
      audioContext.resume().catch(() => {});
    }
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
      await Promise.all([current.work, loadPictures()]);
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
    // 四次正式回頭之間各留一個空檔，隨機略過其中一個或全部使用。
    const skip = Math.random() < .5 ? Math.floor(Math.random() * 3) : -1;
    const schedule = [];
    for (let i = 0; i < 7; i++) {
      const full = i % 2 === 0;
      if (!full && (i - 1) / 2 === skip) continue;
      const start = 4 + i * 4.6 + Math.random() * 1.5;
      const warning = 2 + Math.random() * .5;
      // 保留原本 38% 到正面、62% 離開正面的時間，假動作共用起步節奏。
      const lead = warning * .38 - 7 * frameSeconds;
      const hold = full || Math.random() < .5 ? 0 : .3 + Math.random() * .5;
      const length = full ? warning : lead + 6 * frameSeconds + (hold || frameSeconds);
      schedule.push({ start, full, lead, hold, length });
    }
    return schedule;
  }

  // 生氣時只延後回身，不停止遊戲倒數。後續轉身仍保留完整的預警時間。
  function catchPlayer(turn) {
    turn.angryUntil = elapsed + angerSeconds;
    turn.end = turn.angryUntil + turn.length * .38;
    const next = turns[turnIndex + 1];
    if (next) next.start = Math.max(next.start, turn.end + warningSeconds);
    repetitions = Math.max(0, repetitions - 2);
    $("game").dataset.angry = "true";
    playTone(true);
  }

  function turnPose(turn, age) {
    const moving = Math.max(0, age - turn.lead);
    if (turn.full) {
      const returning = turn.angryUntil ? elapsed - turn.angryUntil : age - turn.length * .62;
      if (returning >= 0) return Math.min(8, 2 + Math.floor(returning / frameSeconds));
      return Math.max(1, 8 - Math.floor(moving / frameSeconds));
    }
    if (moving < 3 * frameSeconds) return 8 - Math.floor(moving / frameSeconds);
    const returning = moving - 3 * frameSeconds - (turn.hold || frameSeconds);
    return returning < 0 ? 5 : Math.min(8, 6 + Math.floor(returning / frameSeconds));
  }

  function beginGame() {
    phase = "playing";
    elapsed = repetitions = turnIndex = 0;
    earProgress = stretchFrom = stretchTarget = stretchTime = 0;
    turns = makeTurns();
    lastGestureSample = undefined;
    counted = false;
    earsClearSince = undefined;
    setPose(8);
    delete $("game").dataset.angry;
    updateFeedback(undefined, false, false);
    renderProgress();
    show("game");
  }

  // 高音提醒即將回頭，低音下滑表示被發現。音量沿用設定面板。
  function playTone(error = false) {
    if (audioContext?.state !== "running") return;
    tone?.stop();
    const now = audioContext.currentTime;
    const end = now + (error ? .32 : .19);
    tone = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    tone.type = error ? "triangle" : "sine";
    tone.frequency.setValueAtTime(error ? 310 : 740, now);
    tone.frequency.exponentialRampToValueAtTime(error ? 135 : 880, end);
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(.2, now + .012);
    envelope.gain.exponentialRampToValueAtTime(.001, end);
    tone.connect(envelope).connect(XiuxingFrame.effectOutput(audioContext));
    tone.start(now);
    tone.stop(end);
  }

  function updateFeedback(turn, isTurning, ready) {
    // 一般提示只有一種，手勢變動只改耳垂光暈。只有排程警戒可在兩秒內打斷它。
    const warning = turn && elapsed >= turn.start - warningSeconds;
    const cue = isTurning ? "freeze" : warning ? "warning" : "pull";
    monkey.toggleAttribute("data-ready", cue === "pull" && ready);
    if (monkey.dataset.cue === cue) return;
    monkey.dataset.cue = cue;
    const [title, detail] = prompts[cue];
    $("instruction").textContent = title;
    $("hint").textContent = detail;
    if (cue === "warning") playTone();
  }

  function clearFeedback() {
    tone?.stop();
    delete monkey.dataset.cue;
    delete monkey.dataset.ready;
  }

  function renderProgress() {
    $("seconds").textContent = `00:${String(Math.ceil(duration - elapsed)).padStart(2, "0")}`;
    $("progress").value = elapsed;
    const count = String(repetitions);
    if ($("round").textContent !== count) $("round").textContent = count;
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
    clearFeedback();
    stopCamera();
    $("pauseToggle").disabled = true;
    $("resultTitle").textContent = won ? "修行圓滿！" : "時間到";
    $("resultMessage").textContent = won ? "你完成了摸耳修行。" : "可以再試一次，跟著自己的節奏。";
    // 達標時立即停止計時與偵測，最後一次耳垂動畫播完才切換畫面。
    if (won && earProgress < 1) phase = "finishing";
    else XiuxingFrame.complete();
  }

  function play(delta, time) {
    elapsed = Math.min(duration, elapsed + delta);
    const current = session;
    const reading = current?.facePoints && time - current.seen < 600
      ? readHands(current)
      : undefined;
    let turn = turns[turnIndex];
    while (turn && elapsed >= (turn.end ?? turn.start + turn.length)) {
      turn = turns[++turnIndex];
      delete $("game").dataset.angry;
    }

    const isTurning = Boolean(turn && elapsed >= turn.start);
    const pose = isTurning ? turnPose(turn, elapsed - turn.start) : 8;
    if (reading) updateGesture(reading, current.seen, !isTurning);
    else earsClearSince = undefined;

    updateFeedback(turn, isTurning, reading?.every(Boolean));
    if (isTurning) {
      const age = elapsed - turn.start;
      if (turn.angryUntil && elapsed >= turn.angryUntil) {
        delete $("game").dataset.angry;
      } else if (turn.full && pose === 1 && age >= turn.length * .46 && !turn.angryUntil && reading?.some(Boolean)) {
        catchPlayer(turn);
      }
    }
    updateEars(delta);
    setPose(pose);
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
      } else if (phase === "finishing") {
        // 讓完整的最後一格先呈現，再切到成功頁。
        if (earProgress === 1) {
          phase = "done";
          XiuxingFrame.complete();
        } else {
          updateEars(delta);
          setPose(8);
        }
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
    tone?.stop();
    pullSound.pause();
  }

  function returnIntro() {
    clearFeedback();
    closeModal();
    stopCamera();
    phase = "intro";
    turns = [];
    elapsed = repetitions = turnIndex = 0;
    counted = false;
    earsClearSince = undefined;
    renderProgress();
    show("intro");
    XiuxingFrame.showStart();
    $("start").focus({ preventScroll: true });
  }
  addEventListener("pagehide", () => {
    clearFeedback();
    stopCamera();
    audioContext?.close();
    audioContext = undefined;
    tone = undefined;
  });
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
