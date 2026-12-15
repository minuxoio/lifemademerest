// 蓮花圓窗頁 index.html
// 互動：hover 窗格 → 圖片上浮、切縫擴張、分隔線發光、光塵粒子、直排單字浮現；可開關頌缽音效。
(() => {
  const stage = document.getElementById("stage");
  const windowFrame = document.getElementById("windowFrame");
  const soundToggle = document.getElementById("soundToggle");
  const settingsModal = document.getElementById("settingsModal");
  const IMG_DIR = "img/index/";
  const RADIUS = 420; // 圓窗半徑（舞台 px）
  const CENTER = 420; // 圓心座標（相對 #windowFrame）
  const BASE_EDGES = [
    [0, 264],
    [288, 548],
    [572, 840],
  ]; // 三片窗格的左右邊界
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // hover 反應參數（數字越大越快／越明顯）
  const LIFT_EASE = 0.09; // 上浮跟隨速度（每幀趨近比例）
  const OPEN_EASE = 0.14; // 切縫擴張跟隨速度
  const LIFT_PX = 14; // 上浮距離
  const GAP_PUSH = 7; // hover 窗格往外推開的距離
  const GAP_PULL = 4; // 中間窗格被 hover 時兩側收縮的距離
  const GLOW_GAIN = 0.6; // 分隔線光暈增加量
  const DUST_RATE = 0.16; // 每幀產生光塵的機率
  const DUST_BURST = 6; // 剛 hover 時立即灑出的光塵數
  const INTRO_HOVER_DELAY = 3200; // 進場動畫期間先不接受 hover（ms），約等窗格浮起到位
  let introDone = reduceMotion;
  // 等圖片都載入後才開始進場動畫（CSS 以 .isLoaded 控制播放）
  function startIntro() {
    document.body.classList.add("isLoaded");
    if (!introDone) setTimeout(() => (introDone = true), INTRO_HOVER_DELAY);
  }
  if (document.readyState === "complete") startIntro();
  else addEventListener("load", startIntro, { once: true });

  // 每片窗格都放完整的場景，再用 clip-path 裁成自己那一條
  const sceneHtml = `
    <div class="layer sceneStem"><img src="${IMG_DIR}stem.webp" alt=""></div>
    <div class="layer sceneStemFlip"><div class="stemFlip"><img src="${IMG_DIR}stem.webp" alt=""></div></div>
    <div class="layer sceneLeafRight"><img src="${IMG_DIR}leafRight.webp" alt=""></div>
    <div class="layer sceneLeafLeft"><img src="${IMG_DIR}leafLeft.webp" alt=""></div>`;
  windowFrame.innerHTML =
    BASE_EDGES.map(
      (_, i) =>
        `<div class="pane" data-i="${i}"><img class="paneBg" src="${IMG_DIR}windowCircle.svg" alt=""><div class="scene">${sceneHtml}</div></div>`,
    ).join("") +
    `<svg id="paneLines" viewBox="0 0 840 840"><defs><filter id="glow" x="-50%" y="-10%" width="200%" height="120%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
<g id="paneOutlines" fill="none" stroke="#C4C4C0" stroke-width="1.2"></g><g id="paneGlows" fill="none" stroke="#fff" stroke-width="1.4" filter="url(#glow)"></g></svg><canvas id="dustCanvas" width="1680" height="1680"></canvas>`;

  const panes = [...windowFrame.querySelectorAll(".pane")];
  const scenes = panes.map((pane) => pane.querySelector(".scene"));
  const popLayers = [...document.querySelectorAll(".popLayer")];
  const outlineGroup = document.getElementById("paneOutlines");
  const glowGroup = document.getElementById("paneGlows");
  // pathLength="1" 讓進場動畫能用 stroke-dashoffset 描出外框
  outlineGroup.innerHTML = BASE_EDGES.map(() => '<path pathLength="1"/>').join(
    "",
  );
  glowGroup.innerHTML = BASE_EDGES.map(() => "<path/>").join("");
  const outlinePaths = [...outlineGroup.children];
  const glowPaths = [...glowGroup.children];

  // 直排單字：每個字母一個 span，依序延遲浮現
  const hoverWords = [...document.querySelectorAll(".hoverWord")];
  hoverWords.forEach((word) => {
    [...word.dataset.w].forEach((char, k) => {
      const span = document.createElement("span");
      span.textContent = char;
      span.style.transitionDelay = `${k * 45}ms`;
      word.append(span);
    });
  });

  // 圓上 x 位置的上緣／下緣 y
  const circleTop = (x) =>
    CENTER - Math.sqrt(Math.max(0, RADIUS * RADIUS - (x - CENTER) ** 2));
  const circleBottom = (x) => 2 * CENTER - circleTop(x);
  const fmt = (n) => n.toFixed(2);
  const slatPath = (a, b) =>
    `M${fmt(a)} ${fmt(circleTop(a))}A${RADIUS} ${RADIUS} 0 0 1 ${fmt(b)} ${fmt(circleTop(b))}L${fmt(b)} ${fmt(circleBottom(b))}A${RADIUS} ${RADIUS} 0 0 1 ${fmt(a)} ${fmt(circleBottom(a))}Z`;
  const verticalLine = (x) =>
    `M${fmt(x)} ${fmt(circleTop(x))}L${fmt(x)} ${fmt(circleBottom(x))}`;

  // 1920×1080 舞台等比縮放至視窗
  let stageScale = 1;
  function fitStage() {
    stageScale = Math.min(innerWidth / 1920, innerHeight / 1080);
    document.body.style.setProperty("--lotusScale", stageScale);
    stage.style.transform = `translate(-50%,-50%) scale(${stageScale})`;
  }
  addEventListener("resize", fitStage);
  fitStage();

  // ---------- hover 狀態 ----------
  let hoverIndex = -1;
  const lift = [0, 0, 0];
  const open = [0, 0, 0];

  // 由指標座標判斷落在哪片窗格；圓外（含 8px 容差）回傳 -1
  function pickPane(clientX, clientY) {
    if (!introDone || settingsModal.open) return -1;
    const rect = windowFrame.getBoundingClientRect();
    const x = (clientX - rect.left) / stageScale;
    const y = (clientY - rect.top) / stageScale;
    if ((x - CENTER) ** 2 + (y - CENTER) ** 2 > (RADIUS + 8) ** 2) return -1;
    return x < 276 ? 0 : x < 560 ? 1 : 2;
  }

  function setHover(index) {
    if (index === hoverIndex) return;
    hoverIndex = index;
    hoverWords.forEach((word, k) => word.classList.toggle("isOn", k === index));
    if (index >= 0) {
      ringBowl(index);
      if (!reduceMotion)
        for (let n = 0; n < DUST_BURST; n++) spawnDust(index, ...edges[index]);
    }
  }
  addEventListener("pointermove", (e) =>
    setHover(pickPane(e.clientX, e.clientY)),
  );
  addEventListener("pointerdown", (e) =>
    setHover(pickPane(e.clientX, e.clientY)),
  );
  document.addEventListener("pointerleave", () => setHover(-1));
  addEventListener("blur", () => setHover(-1));
  addEventListener("scroll", () => setHover(-1), { passive: true });

  // ---------- 光塵粒子 ----------
  const dustCanvas = document.getElementById("dustCanvas");
  const dustCtx = dustCanvas.getContext("2d");
  dustCtx.scale(2, 2); // 畫布 2 倍解析度
  const dusts = [];

  function spawnDust(i, a, b) {
    const x = a + 8 + Math.random() * (b - a - 16);
    const low = circleBottom(x) - 20;
    const high = Math.max(circleTop(x) + 200, 560);
    const y = high + Math.random() * Math.max(10, low - high);
    dusts.push({
      i,
      x,
      y,
      vy: 0.18 + Math.random() * 0.3,
      phase: Math.random() * 6.28,
      sway: 0.15 + Math.random() * 0.35,
      r: 0.6 + Math.random() * 1.3,
      t: 0,
      life: 260 + Math.random() * 240,
      hue: Math.random() < 0.5 ? "255,236,244" : "236,255,244",
    });
  }

  let edges = BASE_EDGES.map((edge) => edge.slice());
  function frame() {
    for (let k = 0; k < 3; k++) {
      const target = k === hoverIndex ? 1 : 0;
      lift[k] += (target - lift[k]) * (reduceMotion ? 1 : LIFT_EASE);
      open[k] += (target - open[k]) * (reduceMotion ? 1 : OPEN_EASE);
    }
    // 切縫擴張：hover 的窗格變寬，推開相鄰窗格
    const shift01 = GAP_PUSH * open[0] - GAP_PULL * open[1];
    const shift12 = GAP_PULL * open[1] - GAP_PUSH * open[2];
    edges = [
      [0, 264 + shift01],
      [288 + shift01, 548 + shift12],
      [572 + shift12, 840],
    ];
    edges.forEach(([a, b], k) => {
      const d = slatPath(a, b);
      panes[k].style.clipPath = `path('${d}')`;
      outlinePaths[k].setAttribute("d", d);
      const lines = [];
      if (k > 0) lines.push(verticalLine(a));
      if (k < 2) lines.push(verticalLine(b));
      glowPaths[k].setAttribute("d", lines.join(""));
      glowPaths[k].setAttribute(
        "stroke-opacity",
        (0.3 + GLOW_GAIN * open[k]).toFixed(3),
      );
      // 垂直位移：窗格內場景與超出窗框的花朵一起上浮
      const translateY = -LIFT_PX * lift[k];
      scenes[k].style.transform = `translateY(${translateY.toFixed(2)}px)`;
      if (popLayers[k])
        popLayers[k].style.transform = `translateY(${translateY.toFixed(2)}px)`;
    });

    dustCtx.clearRect(0, 0, 840, 840);
    if (!reduceMotion && hoverIndex >= 0 && Math.random() < DUST_RATE)
      spawnDust(hoverIndex, ...edges[hoverIndex]);
    for (let n = dusts.length - 1; n >= 0; n--) {
      const p = dusts[n];
      p.t++;
      p.y -= p.vy;
      p.x += Math.sin(p.t * 0.02 + p.phase) * p.sway * 0.3;
      const fade = open[p.i];
      // 約 0.5 秒淡入、1.5 秒淡出，中間維持全亮（原本用正弦曲線，要好幾秒才看得清楚）
      const lifeCurve = Math.min(1, p.t / 30, (p.life - p.t) / 90);
      const alpha = lifeCurve * fade;
      if (p.t > p.life || (fade < 0.02 && p.t > 20)) {
        dusts.splice(n, 1);
        continue;
      }
      // 只畫在所屬窗格內
      const [x0, x1] = edges[p.i];
      if (p.x < x0 + 2 || p.x > x1 - 2 || p.y < circleTop(p.x) + 4) continue;
      const gradient = dustCtx.createRadialGradient(
        p.x,
        p.y,
        0,
        p.x,
        p.y,
        p.r * 5,
      );
      gradient.addColorStop(0, `rgba(${p.hue},${(0.9 * alpha).toFixed(3)})`);
      gradient.addColorStop(
        0.25,
        `rgba(${p.hue},${(0.35 * alpha).toFixed(3)})`,
      );
      gradient.addColorStop(1, `rgba(${p.hue},0)`);
      dustCtx.fillStyle = gradient;
      dustCtx.beginPath();
      dustCtx.arc(p.x, p.y, p.r * 5, 0, 6.283);
      dustCtx.fill();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---------- 音效：頌缽音色，左到右由低到高 ----------
  let audioCtx = null;
  let masterGain = null;
  const BASE_GAIN = 0.16; // 音量 50%（預設值）時的頌缽音量
  let soundOn = true; // 預設開啟
  const lastRing = [0, 0, 0];
  const BOWL_FREQ = [196, 261.63, 349.23];

  function ensureAudio() {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = effectsGain();
    masterGain.connect(audioCtx.destination);
  }

  // 瀏覽器規定要等使用者第一次點擊或按鍵後才能發出聲音（滑鼠移動不算），
  // 所以預設開啟時，第一次點擊頁面任何地方後 hover 才會有頌缽聲。
  let unlockedBySoundToggle = false;
  function unlockAudio(event) {
    removeEventListener("pointerdown", unlockAudio, true);
    removeEventListener("keydown", unlockAudio, true);
    // 第一次互動剛好是按音效鍵：這一下只用來解鎖聲音，不要把預設開啟的音效關掉
    if (soundOn && soundToggle.contains(event.target))
      unlockedBySoundToggle = true;
    try {
      ensureAudio();
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch {
      // 不支援 Web Audio 就保持無聲
    }
  }
  addEventListener("pointerdown", unlockAudio, true);
  addEventListener("keydown", unlockAudio, true);

  soundToggle.addEventListener("click", async () => {
    try {
      ensureAudio();
      if (audioCtx.state === "suspended") await audioCtx.resume();
      if (unlockedBySoundToggle) unlockedBySoundToggle = false;
      else soundOn = !soundOn;
    } catch (e) {
      soundOn = false;
    }
    soundToggle.setAttribute("aria-pressed", soundOn);
    soundToggle.setAttribute("aria-label", soundOn ? "音效：開" : "音效：關");
    if (soundOn && hoverIndex >= 0) ringBowl(hoverIndex);
  });

  function ringBowl(i) {
    if (!soundOn || !audioCtx || audioCtx.state !== "running") return;
    const now = audioCtx.currentTime;
    if (now - lastRing[i] < 0.7) return; // 同一窗格 0.7 秒內不重複響
    lastRing[i] = now;
    const f0 = BOWL_FREQ[i];
    // [泛音倍率, 音量, 衰減秒數]；每個泛音疊兩個微差頻率產生拍音
    [
      [1, 1, 5.5],
      [2.71, 0.32, 3.2],
      [5.15, 0.1, 1.8],
    ].forEach(([mult, gain, decay]) => {
      [0, 1].forEach((j) => {
        const osc = audioCtx.createOscillator();
        const vol = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.value = f0 * mult * (j ? 1.004 : 1);
        vol.gain.setValueAtTime(0, now);
        vol.gain.linearRampToValueAtTime(gain * 0.5, now + 0.04);
        vol.gain.exponentialRampToValueAtTime(0.0001, now + decay);
        osc.connect(vol);
        vol.connect(masterGain);
        osc.start(now);
        osc.stop(now + decay + 0.1);
      });
    });
  }

  // ---------- 設定面板 ----------
  // 沿用遊戲頁（xiuxingFrame.js）的行為：同一個儲存 key 與格式、每次進頁從預設音量開始、
  // 只在同時開著的分頁之間同步；開啟時背景換成噪點漣漪、游標換成呼吸游標。
  const VOLUME_KEY = "practice-audio-volumes";
  const DEFAULT_VOLUME = 0.5;
  let effectsVolume = DEFAULT_VOLUME;
  let lastAudibleVolume = DEFAULT_VOLUME;

  const settingsToggle = document.getElementById("settingsToggle");
  const effectsSlider = document.getElementById("effectsVolume");
  const volumeToggle = settingsModal.querySelector(".volumeToggle");

  function effectsGain() {
    return (BASE_GAIN * effectsVolume) / DEFAULT_VOLUME;
  }

  function applyVolume() {
    const percent = Math.round(effectsVolume * 100);
    effectsSlider.value = percent;
    effectsSlider.style.setProperty("--pause-volume", percent + "%");
    volumeToggle.dataset.level =
      percent === 0 ? 0 : percent <= 33 ? 1 : percent <= 66 ? 2 : 3;
    volumeToggle.setAttribute("aria-pressed", String(percent === 0));
    if (masterGain) masterGain.gain.value = effectsGain();
  }

  function setEffectsVolume(value) {
    effectsVolume = value;
    if (value > 0) lastAudibleVolume = value;
    applyVolume();
    try {
      // 保留其他頁存的音樂音量，只更新音效
      const saved = JSON.parse(localStorage.getItem(VOLUME_KEY) || "{}");
      const music = Number.isFinite(saved.music) ? saved.music : DEFAULT_VOLUME;
      const lastAudible = {
        music: saved.lastAudible?.music ?? music,
        effects: lastAudibleVolume,
      };
      localStorage.setItem(
        VOLUME_KEY,
        JSON.stringify({ music, effects: effectsVolume, lastAudible }),
      );
    } catch {
      // 儲存失敗時仍保留本頁的音量
    }
  }

  // 其他分頁（遊戲頁）調整音量時同步
  addEventListener("storage", (event) => {
    if (event.key !== VOLUME_KEY || !event.newValue) return;
    try {
      const saved = JSON.parse(event.newValue);
      if (
        Number.isFinite(saved.effects) &&
        saved.effects >= 0 &&
        saved.effects <= 1
      ) {
        effectsVolume = Math.round(saved.effects * 100) / 100;
        if (effectsVolume > 0) lastAudibleVolume = effectsVolume;
        applyVolume();
      }
    } catch {
      // 格式不符就略過
    }
  });

  effectsSlider.addEventListener("input", () =>
    setEffectsVolume(effectsSlider.valueAsNumber / 100),
  );
  volumeToggle.addEventListener("click", () =>
    setEffectsVolume(effectsVolume ? 0 : lastAudibleVolume),
  );

  settingsToggle.addEventListener("click", () => {
    if (settingsModal.open) return;
    setHover(-1);
    settingsModal.showModal();
    settingsToggle.setAttribute("aria-expanded", "true");
    // 背景噪點（grainRipple.js）在首頁常駐，面板開啟時共用樣式會保留它在面板後方
    window.BreathCursor?.setSurface(settingsModal);
  });
  settingsModal
    .querySelector(".pauseModalClose")
    .addEventListener("click", () => settingsModal.close());
  settingsModal.addEventListener("close", () => {
    settingsToggle.setAttribute("aria-expanded", "false");
    window.BreathCursor?.setSurface();
  });

  applyVolume();
})();
