(() => {
  const storageKey = "practice-audio-volumes";
  const volumes = { music: 0.5, effects: 0.5 };
  const outputs = new Map();
  const effects = new Map();
  const pausedMusic = new Set();
  let pauseDialog;
  let settingsDialog;
  let onPauseClose;
  let onSettingsClose;

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    for (const channel of Object.keys(volumes)) {
      const value = saved?.[channel];
      if (Number.isFinite(value) && value >= 0 && value <= 1) {
        volumes[channel] = value;
      }
    }
  } catch {
    // The sliders still work when storage is unavailable.
  }

  function applyVolumes() {
    for (const music of document.querySelectorAll("audio[data-pause-music]")) {
      music.volume = volumes.music;
    }
    for (const output of outputs.values()) {
      output.gain.value = volumes.effects;
    }
    for (const [audio, baseVolume] of effects) {
      audio.volume = baseVolume * volumes.effects;
    }
  }

  function showDialog(modal) {
    const freezeFrame = document.body.hasAttribute("data-dialog-freeze-frame");
    if (freezeFrame) window.GrainRipple?.setPaused(true);
    modal.showModal();
    for (const music of document.querySelectorAll("audio[data-pause-music]")) {
      if (!music.paused && !music.ended) {
        pausedMusic.add(music);
        music.pause();
      }
    }
    window.BreathCursor?.setSurface(modal);
    if (!freezeFrame) window.GrainRipple?.init({ background: "#000" });
  }

  function getDialog(name) {
    const modal = document.getElementById(`${name}-modal`);
    modal.addEventListener("close", () => {
      if (!pauseDialog?.open && !settingsDialog?.open) {
        if (document.body.hasAttribute("data-dialog-freeze-frame")) {
          window.GrainRipple?.setPaused(false);
        } else {
          window.GrainRipple?.destroy();
        }
        window.BreathCursor?.setSurface();
      }
    });
    return modal;
  }

  function resumeMusic() {
    for (const music of pausedMusic) music.play().catch(() => {});
    pausedMusic.clear();
  }

  function createSettingsDialog() {
    const modal = getDialog("settings");
    for (const slider of modal.querySelectorAll("input")) {
      slider.value = Math.round(volumes[slider.name] * 100);
      slider.style.setProperty("--pause-volume", slider.value + "%");
      slider.addEventListener("input", () => {
        volumes[slider.name] = slider.valueAsNumber / 100;
        slider.style.setProperty("--pause-volume", slider.value + "%");
        applyVolumes();
        try {
          localStorage.setItem(storageKey, JSON.stringify(volumes));
        } catch {
          // Keep the current settings for this page.
        }
      });
    }
    modal.querySelector("button").addEventListener("click", () => modal.close());
    modal.addEventListener("close", () => {
      const callback = onSettingsClose;
      onSettingsClose = undefined;
      resumeMusic();
      callback?.();
    });
    return modal;
  }

  function createPauseDialog() {
    const modal = getDialog("pause");
    // 視窗預設在放開按鈕時立即關閉，留一小段時間顯示確認色。
    const pauseActions = modal.querySelector("form");
    let committingButton;
    let closeTimer;

    pauseActions.addEventListener("submit", (event) => {
      if (!event.submitter) return;
      event.preventDefault();
      if (committingButton) return;
      committingButton = event.submitter;
      committingButton.setAttribute("data-committing", "");
      closeTimer = setTimeout(() => modal.close(committingButton.value), 130);
    });

    modal.addEventListener("close", () => {
      clearTimeout(closeTimer);
      committingButton?.removeAttribute("data-committing");
      committingButton = undefined;
    });

    modal.addEventListener("close", () => {
      const callback = onPauseClose;
      onPauseClose = undefined;
      const restart = modal.returnValue === "restart";
      if (restart) pausedMusic.clear();
      else resumeMusic();
      callback?.(restart);
    });
    return modal;
  }

  function openPause(onClose) {
    pauseDialog ||= createPauseDialog();
    if (pauseDialog.open || settingsDialog?.open || onPauseClose || onSettingsClose) return false;
    onPauseClose = onClose;
    pauseDialog.returnValue = "";
    showDialog(pauseDialog);
    return true;
  }

  function openSettings(onClose) {
    settingsDialog ||= createSettingsDialog();
    if (settingsDialog.open || pauseDialog?.open || onPauseClose || onSettingsClose) return false;
    onSettingsClose = onClose;
    showDialog(settingsDialog);
    return true;
  }

  const progress = document.getElementById("progress");
  const seconds = document.getElementById("seconds");
  const repetitions = document.getElementById("repetitions");

  const defaults = { duration: progress?.max || 1, goal: Number(repetitions?.dataset.goal) || 1 };
  let state = { ...defaults, elapsed: 0, count: 0 };
  let finished = false;

  function render() {
    if (!progress || !seconds || !repetitions) return;
    progress.max = state.duration;
    progress.value = state.elapsed;
    const remaining = Math.ceil(state.duration - state.elapsed);
    const minutes = String(Math.floor(remaining / 60)).padStart(2, "0");
    const rest = String(remaining % 60).padStart(2, "0");
    seconds.textContent = `${minutes}:${rest}`;
    repetitions.textContent = `${state.count}/${state.goal}`;
  }

  function emit(event) {
    document.dispatchEvent(new CustomEvent(`game-layout:${event}`, { detail: { ...state } }));
  }

  // 正式遊戲傳入已完成秒數或等比例的進度值。滿值和完成判定各自由遊戲回報。
  function setProgress(elapsed, options = {}) {
    const { duration = state.duration, count = state.count, goal = state.goal } = options;
    if (!Number.isFinite(elapsed) || !Number.isFinite(duration) || duration <= 0
      || !Number.isInteger(goal) || goal <= 0 || !Number.isInteger(count)) return false;
    state = { duration, goal, elapsed: Math.min(duration, Math.max(0, elapsed)), count: Math.min(goal, Math.max(0, count)) };
    render();
    return true;
  }

  function complete() {
    if (finished) return;
    finished = true;
    setProgress(state.duration);
    emit("complete");
  }

  window.GameLayout = {
    setProgress,
    complete,
    registerEffect(audio, baseVolume = audio.volume) {
      effects.set(audio, baseVolume);
      audio.volume = baseVolume * volumes.effects;
    },
    effectOutput(context) {
      let output = outputs.get(context);
      if (!output) {
        output = context.createGain();
        output.gain.value = volumes.effects;
        output.connect(context.destination);
        outputs.set(context, output);
      }
      return output;
    },
  };

  document.addEventListener("play", (event) => {
    if (event.target.matches?.("audio[data-pause-music]")) {
      event.target.volume = volumes.music;
    }
  }, true);

  applyVolumes();

  const pause = document.getElementById("pauseToggle");
  const settings = document.getElementById("menuToggle");

  function setPaused(paused) {
    pause.setAttribute("aria-pressed", String(paused));
    pause.setAttribute("aria-label", paused ? "繼續休行" : "暫停修行");
  }

  render();

  pause.addEventListener("click", () => {
    if (openPause((restart) => {
      setPaused(false);
      if (restart) {
        finished = false;
        setProgress(0, { count: 0 });
      }
      emit(restart ? "reset" : "resume");
    })) {
      setPaused(true);
      emit("pause");
    }
  });

  settings.addEventListener("click", () => {
    if (openSettings(() => {
      settings.setAttribute("aria-expanded", "false");
      emit("resume");
    })) {
      settings.setAttribute("aria-expanded", "true");
      emit("pause");
    }
  });
})();
