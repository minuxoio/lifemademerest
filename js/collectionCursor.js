(() => {
    const CFG = {
      style: "breath", // breath / eye / moon / glass / leaf / drop / cross
      glow: "macaron", // macaron（馬卡龍色慢慢流動）/ 'warm' / 自訂 '247 200 208'
      breathe: true, // 光暈跟著 4.8 秒的呼吸節奏一起脹縮
      idleDelay: 0.6, // 滑鼠停下幾秒後整個游標消失（再移動就出現），和 breathCursor.js 一致
    };
    if (matchMedia("(pointer: coarse)").matches) return;

    const PASTEL = [
      [247, 200, 208],
      [207, 198, 240],
      [189, 230, 211],
      [246, 235, 168],
      [191, 224, 245],
    ];
    const el = (cls, html = "") => {
      const d = document.createElement("div");
      d.className = cls;
      d.innerHTML = html;
      document.body.appendChild(d);
      return d;
    };

    const halo = el("gc gc-halo");
    const core = el(
      "gc gc-core",
      `
<svg class="m-breath" viewBox="0 0 30 30">
  <circle class="ln inner" cx="15" cy="15" r="5"/>
</svg>

<svg class="m-eye" viewBox="0 0 30 30">
  <g class="lid tr"><path class="ln" d="M3 14 Q15 23 27 14"/>
    <g class="tr lash"><path class="ln" d="M8.5 17.6 L7 20.6"/><path class="ln" d="M15 18.6 L15 22"/><path class="ln" d="M21.5 17.6 L23 20.6"/></g>
  </g>
  <path class="ln tr up" d="M3 14 Q15 5 27 14"/>
  <circle class="fl tr pupil" cx="15" cy="14.2" r="3"/>
</svg>

<svg class="m-moon" viewBox="0 0 30 30">
  <g class="sway"><path class="ln" d="M13.3 4.6 A10.5 10.5 0 1 0 25.4 16.7 A8.2 8.2 0 0 1 13.3 4.6 Z"/></g>
  <circle class="fl tr star" cx="23.5" cy="5.5" r="1.2"/>
  <circle class="fl tr star b" cx="27" cy="10.5" r=".8"/>
</svg>

<svg class="m-glass" viewBox="0 0 30 30">
  <path class="ln" d="M8 3.5 H22 M8 26.5 H22"/>
  <path class="ln" d="M9.5 3.5 C9.5 10 14 12 14 15 C14 18 9.5 20 9.5 26.5 M20.5 3.5 C20.5 10 16 12 16 15 C16 18 20.5 20 20.5 26.5"/>
  <path class="fl" d="M12 8.5 H18 C17.5 10.5 15.6 11.8 15 13 C14.4 11.8 12.5 10.5 12 8.5 Z" opacity=".9"/>
  <path class="fl" d="M11 26 C11.5 22.5 14 21.5 15 21 C16 21.5 18.5 22.5 19 26 Z" opacity=".9"/>
  <circle class="fl grain" cx="15" cy="14.5" r=".7"/>
</svg>

<svg class="m-leaf" viewBox="0 0 30 30">
  <g class="sway">
    <path class="ln" d="M15 2.5 C23.5 7.5 23.5 19.5 15 24.5 C6.5 19.5 6.5 7.5 15 2.5 Z"/>
    <path class="ln" d="M15 7 V28"/>
    <path class="ln vein" d="M15 12 L19 9 M15 16.5 L19.6 13.5 M15 12 L11 9 M15 16.5 L10.4 13.5"/>
  </g>
</svg>

<svg class="m-drop" viewBox="0 0 30 30">
  <defs><clipPath id="gc-drop-clip"><path d="M15 3 C15 3 7 12.5 7 18 A8 8 0 0 0 23 18 C23 12.5 15 3 15 3 Z"/></clipPath></defs>
  <g clip-path="url(#gc-drop-clip)"><g class="water">
    <path class="fl wave" d="M3 15 q3 -2 6 0 t6 0 t6 0 t6 0 t6 0 V30 H3 Z" opacity=".85"/>
  </g></g>
  <path class="ln" d="M15 3 C15 3 7 12.5 7 18 A8 8 0 0 0 23 18 C23 12.5 15 3 15 3 Z"/>
</svg>

<svg class="m-cross" viewBox="0 0 30 30">
  <path class="ln" d="M15 2 V11 M15 19 V28 M2 15 H11 M19 15 H28"/>
  <circle class="fl" cx="15" cy="15" r="1.2"/>
</svg>`,
    );

    document.documentElement.classList.add("gc-on");

    const m = { x: -999, y: -999 };
    let shown = false,
      hover = false,
      down = false,
      lastMove = -Infinity;
    addEventListener("pointermove", (e) => {
      // 座標真的有變才算移動（瀏覽器在畫面變動時可能補發原地的 pointermove）
      if (e.clientX !== m.x || e.clientY !== m.y) lastMove = performance.now();
      m.x = e.clientX;
      m.y = e.clientY;
      shown = true;
      hover = !!e.target.closest?.(
        "a, button, [role=button], input, select, textarea, label, .gc-hover, .sp:not(.lock), .pad",
      );
    });
    addEventListener("pointerdown", () => (down = true));
    addEventListener("pointerup", () => (down = false));
    document.addEventListener("mouseleave", () => (shown = false));

    function setStyle(s) {
      CFG.style = s;
      core.className =
        core.className.replace(/\bs-\w+/g, "").trim() + " s-" + s;
    }
    setStyle(CFG.style);

    function frame(now) {
      let rgb;
      if (CFG.glow === "macaron") {
        const f = (now / 2600) % PASTEL.length,
          i = Math.floor(f),
          t = f - i,
          a = PASTEL[i],
          b = PASTEL[(i + 1) % PASTEL.length];
        const e = t * t * (3 - 2 * t);
        rgb = a.map((v, j) => Math.round(v + (b[j] - v) * e)).join(" ");
      } else rgb = CFG.glow === "warm" ? "255 244 228" : CFG.glow;
      halo.style.setProperty("--gc-rgb", rgb);

      // 光暈與中心記號同步移動；光暈跟著呼吸節奏（約 4.8 秒一次）
      const br = CFG.breathe
        ? 1 + 0.07 * Math.sin((now / 4800) * Math.PI * 2 - Math.PI / 2)
        : 1;
      const pos = `translate(${m.x}px, ${m.y}px)`;
      halo.style.transform = `${pos} scale(${br})`;
      core.style.transform = pos;

      const idle = now - lastMove > CFG.idleDelay * 1000;
      for (const n of [halo, core]) {
        n.classList.toggle("idle", idle);
        n.classList.toggle("hover", hover);
        n.classList.toggle("down", down);
        n.classList.toggle("out", !shown);
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    window.GlowCursor = {
      CFG,
      setStyle,
      setGlow: (g) => (CFG.glow = g),
      setBlend: (b) =>
        document.documentElement.style.setProperty("--gc-blend", b),
    };
  })();
