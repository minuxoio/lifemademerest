(() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const about = document.querySelector("#about");
  const open = document.querySelector("#openAbout");
  const header = document.querySelector(".homeHeader");
  const home = document.querySelector(".home");
  const hint = document.querySelector(".scrollHint");
  open.addEventListener("click", async event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || reduced.matches) return;
    event.preventDefault();
    if (open.getAnimations().some(animation => animation.id === "press")) return;
    await open.animate([{ scale: 1 }, { scale: .94 }, { scale: 1 }],
      { id: "press", duration: 220, easing: "ease-in-out" }).finished.catch(() => {});
    if (location.hash !== open.hash) location.hash = open.hash;
    else about.scrollIntoView();
  });

  const idea = document.querySelector("#idea");
  const frameBox = idea.querySelector(".ideaFrame");
  const paragraph = idea.querySelector("p");
  const art = document.querySelectorAll(".featureArt");
  const clamp = value => Math.min(1, Math.max(0, value));

  // 保留完整朗讀文字。視覺層只更新顏色，不重新排版。
  const visual = document.createElement("span");
  visual.setAttribute("aria-hidden", "true");
  const reading = document.createElement("span");
  reading.className = "reading";
  reading.textContent = paragraph.textContent;
  const letters = Array.from(reading.textContent, char => {
    const span = document.createElement("span");
    span.textContent = char;
    visual.append(span);
    return span;
  });
  const lastComma = reading.textContent.lastIndexOf("，");
  const previousComma = reading.textContent.lastIndexOf("，", lastComma - 1);
  letters[previousComma]?.classList.add("compactComma");
  paragraph.replaceChildren(reading, visual);

  // 依實際排版行數計算黏附距離，每行約捲動四分之一個視窗。
  function measureReveal() {
    const lines = Math.round(paragraph.offsetHeight / parseFloat(getComputedStyle(paragraph).lineHeight));
    idea.style.setProperty("--revealDistance", Math.round(lines * frameBox.offsetHeight / 4) + "px");
    schedule();
  }
  let previous = -1;
  function reveal(progress) {
    const boundary = progress * (letters.length + 3);
    if (previous === boundary) return;
    // 只更新本次跨過的文字及亮暗交界。
    const start = Math.max(0, Math.floor(Math.min(previous, boundary)) - 3);
    const end = Math.min(letters.length, Math.ceil(Math.max(previous, boundary)));
    for (let i = start; i < end; i++) {
      const gray = Math.round(118 + 137 * clamp((boundary - i) / 4));
      letters[i].style.color = `rgb(${gray} ${gray} ${gray})`;
    }
    previous = boundary;
  }

  // 三段共用一個計時器，跨段時不重設節奏。光點只重繪可見的畫布。
  const visibleSections = new Set();
  const visibleDots = new Set();
  const dots = document.querySelectorAll(".ringPulse");
  let rippleTimer;
  let pulseFrame;

  function paintDot(canvas, seconds) {
    const context = canvas.getContext("2d");
    context.clearRect(0, 0, canvas.width, canvas.height);
    drawRingPulse(context, canvas.width / 2, canvas.height / 2, seconds);
  }

  function breathe(time) {
    for (const canvas of visibleDots) paintDot(canvas, time / 1000);
    pulseFrame = requestAnimationFrame(breathe);
  }

  function syncEffects() {
    const active = !reduced.matches && !document.hidden;
    if (active && visibleSections.size) {
      rippleTimer ??= setInterval(() => {
        window.GrainRipple?.wave(Math.random() * innerWidth, Math.random() * innerHeight, 1);
      }, 1000);
    } else {
      clearInterval(rippleTimer);
      rippleTimer = undefined;
    }
    if (active && visibleDots.size) {
      pulseFrame ??= requestAnimationFrame(breathe);
    } else {
      cancelAnimationFrame(pulseFrame);
      pulseFrame = undefined;
    }
  }

  const visibility = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const set = entry.target.matches(".ringPulse") ? visibleDots : visibleSections;
      if (entry.intersectionRatio >= .0001) set.add(entry.target);
      else set.delete(entry.target);
    }
    syncEffects();
  }, { threshold: .0001 });
  for (const section of [about, idea, document.querySelector(".features")]) visibility.observe(section);
  dots.forEach(dot => visibility.observe(dot));
  document.addEventListener("visibilitychange", syncEffects);

  let frame = 0;
  function update() {
    frame = 0;
    // 首屏以外縮小標誌，固定左上角，不遮住敘事文字。
    const progress = Math.min(1, Math.max(0, scrollY / (innerHeight * .6)));
    const fraction = reduced.matches ? Number(progress > .5) : progress;
    header.style.setProperty("--logoScale", 1 - fraction * .65);
    header.style.setProperty("--away", fraction);
    home.style.setProperty("--away", reduced.matches ? 0 : fraction);
    const page = document.documentElement;
    const distance = page.scrollHeight - page.clientHeight;
    hint.style.setProperty("--pageProgress", distance > 0 ? clamp(scrollY / distance) : 0);
    if (reduced.matches) return;

    // 以黏附區間的實際長度換算進度，縮放或倒捲時不依賴時間。
    const bounds = idea.getBoundingClientRect();
    // 保留最後一成停留時間，讓整段亮白後再離開。
    const revealEnd = (bounds.height - frameBox.offsetHeight) * .9;
    reveal(clamp(-bounds.top / Math.max(1, revealEnd)));
    for (const shape of art) {
      const rect = shape.getBoundingClientRect();
      const ratio = clamp((innerHeight - rect.top) / (innerHeight + rect.height));
      shape.style.setProperty("--phase", ratio);
    }
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  function syncMotion() {
    window.GrainRipple?.setPaused(reduced.matches);
    syncEffects();
    dots.forEach(dot => paintDot(dot, 0));
    if (reduced.matches) {
      art.forEach(shape => shape.style.removeProperty("--phase"));
      reveal(1);
    }
    schedule();
  }
  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", schedule);
  const revealObserver = new ResizeObserver(measureReveal);
  revealObserver.observe(paragraph);
  revealObserver.observe(frameBox);
  measureReveal();
  new ResizeObserver(schedule).observe(document.body);
  reduced.addEventListener("change", syncMotion);
  syncMotion();
})();
