(() => {
  const storageKey = "practice-audio-volumes";
  const volumes = { music: 0.5, effects: 0.5 };
  const outputs = new Map();
  const effects = new Map();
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
    modal.showModal();
    if (document.body.hasAttribute("data-dialog-breath-cursor")) {
      window.BreathCursor?.setSurface(modal);
    }
    window.GrainRipple?.init({ background: "#000" });
  }

  function createDialog(name, title, content) {
    let modal = document.getElementById(`${name}-modal`);
    if (!modal) {
      modal = document.createElement("dialog");
      modal.className = `pause-modal pause-modal--${name}`;
      modal.setAttribute("aria-labelledby", `${name}-modal-title`);
      modal.innerHTML = `<h2 class="pause-modal__title" id="${name}-modal-title">${title}</h2>${content}`;
      document.body.append(modal);
    }
    modal.addEventListener("close", () => {
      if (!pauseDialog?.open && !settingsDialog?.open) {
        window.GrainRipple?.destroy();
        if (document.body.hasAttribute("data-dialog-breath-cursor")) {
          window.BreathCursor?.setSurface();
        }
      }
    });
    return modal;
  }

  function createSettingsDialog() {
    const modal = createDialog("settings", "設定", `
      <button class="pause-modal__close" type="button" aria-label="關閉設定">×</button>
      <div class="pause-modal__controls">
        <label class="pause-modal__row">
          <svg class="pause-modal__icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M8 2v12.2a4 4 0 1 0 2 3.5V5l9 3v10.2a4 4 0 1 0 2 3.5V6.5z"/></svg>
          <span>音樂</span>
          <input type="range" name="music" min="0" max="100" step="1">
        </label>
        <label class="pause-modal__row">
          <svg class="pause-modal__icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M3 8h4l6-4a1 1 0 0 1 1.6.8v14.4a1 1 0 0 1-1.6.8l-6-4H3a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2zm14 1a1 1 0 0 1 1 1v4a1 1 0 0 1-2 0v-4a1 1 0 0 1 1-1z"/></svg>
          <span>音效</span>
          <input type="range" name="effects" min="0" max="100" step="1">
        </label>
      </div>`);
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
      callback?.();
    });
    return modal;
  }

  function createPauseDialog() {
    const modal = createDialog("pause", "暫停", `
      <form method="dialog" class="pause-modal__actions">
        <button class="pause-modal__action" type="submit" value="restart">
          重新開始 <svg class="pause-modal__icon" aria-hidden="true" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 20a8 8 0 1 1 8-8m-4-3 4 4 3-4"/></svg>
        </button>
        <button class="pause-modal__action pause-modal__resume" type="submit" value="resume" autofocus>
          繼續休行 <svg class="pause-modal__icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>
        </button>
      </form>`);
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
      callback?.(modal.returnValue === "restart");
    });
    return modal;
  }

  window.PauseModal = {
    open(onClose) {
      pauseDialog ||= createPauseDialog();
      if (pauseDialog.open || settingsDialog?.open || onPauseClose) return false;
      onPauseClose = onClose;
      pauseDialog.returnValue = "";
      showDialog(pauseDialog);
      return true;
    },
    openSettings(onClose) {
      settingsDialog ||= createSettingsDialog();
      if (settingsDialog.open || pauseDialog?.open || onSettingsClose) return false;
      onSettingsClose = onClose;
      showDialog(settingsDialog);
      return true;
    },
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
})();
