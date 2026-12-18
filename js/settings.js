window.SiteSettings = (() => {
  const modal = document.querySelector(".pauseModalSettings");
  const trigger = document.getElementById("settingsToggle");
  const storageKey = "practice-audio-volumes";
  const defaultVolume = 0.5;
  const volumes = { music: defaultVolume, effects: defaultVolume };
  const lastAudible = { ...volumes };
  const volumeControls = new Map();
  const outputs = new Map();
  const effects = new Map();
  function readVolumes(saved) {
    for (const channel of Object.keys(volumes)) {
      const value = saved?.[channel];
      if (Number.isFinite(value) && value >= 0 && value <= 1) {
        volumes[channel] = Math.round(value * 100) / 100;
        const previous = volumes[channel] || saved.lastAudible?.[channel];
        if (Number.isFinite(previous) && previous >= 0.01 && previous <= 1) {
          lastAudible[channel] = previous;
        }
      }
    }
  }

  function resetVolumes(channels = Object.keys(volumes)) {
    for (const channel of channels) {
      volumes[channel] = lastAudible[channel] = defaultVolume;
    }
    applyVolumes();
  }

  function applyVolumes() {
    for (const [channel, { slider, button }] of volumeControls) {
      const percent = Math.round(volumes[channel] * 100);
      slider.value = percent;
      slider.setAttribute("aria-valuetext", percent + "%");
      slider.closest(".pauseModalRow").querySelector("output").value = percent + "%";
      slider.parentElement.style.setProperty("--pause-volume", percent + "%");
      button.dataset.level = percent === 0 ? 0 : percent <= 33 ? 1 : percent <= 66 ? 2 : 3;
      button.setAttribute("aria-pressed", String(percent === 0));
    }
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

  function setVolume(channel, value) {
    volumes[channel] = value;
    if (value > 0) lastAudible[channel] = value;
    applyVolumes();
    try {
      localStorage.setItem(storageKey, JSON.stringify({ ...volumes, lastAudible }));
    } catch {
      // 儲存失敗時仍保留本頁的音量。
    }
  }

  window.addEventListener("storage", (event) => {
    if (event.key !== storageKey || !event.newValue) return;
    try {
      readVolumes(JSON.parse(event.newValue));
    } catch {
      return;
    }
    applyVolumes();
  });


  function volumeRow(channel, name, path) {
    const x = channel === "music" ? 24 : 17;
    return `
      <div class="pauseModalRow">
        <button type="button" class="volumeToggle" aria-label="${name}靜音">
          <svg class="pauseModalIcon" aria-hidden="true" viewBox="0 0 24 24">
            <path d="${path}"/>
            <g class="volumeWaves" transform="translate(${x} 12)">
              <path d="M0 -3 Q2 0 0 3"/>
              <path d="M3 -5 Q6.5 0 3 5"/>
              <path d="M6 -7 Q11 0 6 7"/>
            </g>
            <path class="volumeSlash" d="M2 1 L23 23"/>
          </svg>
        </button>
        <label for="${channel}Volume">${name}</label>
        <output for="${channel}Volume" aria-hidden="true"></output>
        <div class="volumeSlider">
          <input id="${channel}Volume" type="range" name="${channel}" min="0" max="100" step="1">
          <span class="volumeTrack" aria-hidden="true"><span class="volumeThumb"></span></span>
        </div>
      </div>`;
  }

  modal.innerHTML = `
    <h2 class="pauseModalTitle" id="${modal.getAttribute("aria-labelledby")}">設定</h2>
    <button class="pauseModalClose" type="button" aria-label="關閉設定">×</button>
    <div class="pauseModalControls">
      ${volumeRow("music", "音樂", "M8 2v12.2a4 4 0 1 0 2 3.5V5l9 3v10.2a4 4 0 1 0 2 3.5V6.5z")}
      ${volumeRow("effects", "音效", "M3 8h4l6-4a1 1 0 0 1 1.6.8v14.4a1 1 0 0 1-1.6.8l-6-4H3a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2z")}
    </div>`;
  modal.querySelector(".pauseModalClose").addEventListener("click", () => modal.close());
  for (const slider of modal.querySelectorAll("input")) {
    const channel = slider.name;
    const button = slider.closest(".pauseModalRow").querySelector("button");
    volumeControls.set(channel, { slider, button });
    slider.addEventListener("input", () => setVolume(channel, slider.valueAsNumber / 100));
    button.addEventListener("click", () => {
      setVolume(channel, volumes[channel] ? 0 : lastAudible[channel]);
    });
  }


  // 遊戲由 xiuxingFrame 管理暫停與恢復，首頁只切換面板及游標。
  if (trigger) {
    trigger.addEventListener("click", () => {
      modal.showModal();
      trigger.setAttribute("aria-expanded", "true");
      window.BreathCursor?.setSurface(modal);
    });
    modal.addEventListener("close", () => {
      trigger.setAttribute("aria-expanded", "false");
      window.BreathCursor?.setSurface();
    });
  }

  function restoreVolumes() {
    try {
      readVolumes(JSON.parse(localStorage.getItem(storageKey)));
    } catch {
      // 無法讀取時維持目前音量。
    }
    applyVolumes();
  }

  restoreVolumes();
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) restoreVolumes();
  });
  document.addEventListener("play", (event) => {
    if (event.target.matches?.("audio[data-pause-music]")) {
      event.target.volume = volumes.music;
    }
  }, true);

  return {
    resetVolumes,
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
})();
