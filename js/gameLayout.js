(() => {
  const progress = document.getElementById("progress");
  const seconds = document.getElementById("seconds");
  const repetitions = document.getElementById("repetitions");
  const pause = document.getElementById("pauseToggle");
  const settings = document.getElementById("menuToggle");

  const defaults = { duration: progress.max, goal: Number(repetitions.dataset.goal) };
  let state = { ...defaults, elapsed: 0, count: 0 };
  let finished = false;

  function render() {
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

  window.GameLayout = { setProgress, complete };

  const background = () => GrainRipple.init({ background: "#000" });

  // 視窗預設在放開按鈕時立即關閉，留一小段時間顯示確認色。
  const pauseDialog = document.getElementById("pause-modal");
  const pauseActions = pauseDialog.querySelector("form");
  let committingButton;
  let closeTimer;

  pauseActions.addEventListener("submit", (event) => {
    if (!event.submitter) return;
    event.preventDefault();
    if (committingButton) return;
    committingButton = event.submitter;
    committingButton.setAttribute("data-committing", "");
    closeTimer = setTimeout(() => pauseDialog.close(committingButton.value), 130);
  });

  pauseDialog.addEventListener("close", () => {
    clearTimeout(closeTimer);
    committingButton?.removeAttribute("data-committing");
    committingButton = undefined;
  });

  function setPaused(paused) {
    pause.setAttribute("aria-pressed", String(paused));
    pause.setAttribute("aria-label", paused ? "繼續休行" : "暫停修行");
  }

  pause.addEventListener("click", () => {
    if (PauseModal.open((restart) => {
      setPaused(false);
      background();
      if (restart) {
        finished = false;
        setProgress(0, { count: 0 });
        emit("reset");
      } else emit("resume");
    })) {
      setPaused(true);
      emit("pause");
    }
  });

  settings.addEventListener("click", () => {
    if (PauseModal.openSettings(() => {
      settings.setAttribute("aria-expanded", "false");
      background();
      emit("resume");
    })) {
      settings.setAttribute("aria-expanded", "true");
      emit("pause");
    }
  });

  render();
  background();
})();
