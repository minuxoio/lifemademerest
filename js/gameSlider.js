// 僅在有遊戲進度列的頁面載入，沿用各遊戲提供的時間與次數。
(() => {
  "use strict";
  const progress = document.getElementById("progress");
  const seconds = document.getElementById("seconds");
  const repetitions = document.getElementById("repetitions");

  const defaults = { duration: progress?.max || 1, goal: Number(repetitions?.dataset.goal) || 1 };
  let state = { ...defaults, elapsed: 0, count: 0 };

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

  // 正式遊戲傳入已完成秒數或等比例的進度值。滿值和完成判定各自由遊戲回報。
  function setProgress(elapsed, options = {}) {
    const { duration = state.duration, count = state.count, goal = state.goal } = options;
    if (!Number.isFinite(elapsed) || !Number.isFinite(duration) || duration <= 0
      || !Number.isInteger(goal) || goal <= 0 || !Number.isInteger(count)) return false;
    state = { duration, goal, elapsed: Math.min(duration, Math.max(0, elapsed)), count: Math.min(goal, Math.max(0, count)) };
    render();
    return true;
  }

  render();
  window.GameSlider = {
    setProgress,
    snapshot: () => ({ ...state }),
    reset: () => setProgress(0, { count: 0 }),
    complete: () => setProgress(state.duration),
  };
})();
