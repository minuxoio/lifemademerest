(() => {
  const about = document.getElementById("homeAbout");
  document.getElementById("openAbout").addEventListener("click", () => {
    about.showModal();
    window.BreathCursor?.setSurface(about);
  });
  about.addEventListener("close", () => window.BreathCursor?.setSurface());

  const fallback = document.querySelector(".homeArt");
  const svgNamespace = "http://www.w3.org/2000/svg";
  const diagonal = Math.SQRT2;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function stopColor(stop, paint) {
    if (/^#[\da-f]{6}$/i.test(stop.c)) {
      return [1, 3, 5].map((offset) => parseInt(stop.c.slice(offset, offset + 2), 16));
    }
    const gray = stop.g ?? paint.orig ?? 0;
    return [gray, gray, gray];
  }

  function colorAt(stops, value) {
    const right = stops.findIndex((stop) => value <= stop.offset);
    if (right === -1) return stops.at(-1).color;
    if (right === 0) return stops[0].color;
    const from = stops[right - 1];
    const to = stops[right];
    const progress = (value - from.offset) / (to.offset - from.offset);
    return from.color.map((channel, index) => channel + (to.color[index] - channel) * progress);
  }

  // 以輪廓內部到邊界的距離取色，避免將不規則花瓣當成普通的放射漸層。
  function contourDistances(pixels, width, height) {
    const distances = new Float32Array(width * height);
    distances.fill(Infinity);
    for (let i = 0; i < distances.length; i++) {
      if (pixels[i * 4 + 3] < 128) distances[i] = 0;
    }
    for (const direction of [1, -1]) {
      for (let y = direction === 1 ? 0 : height - 1; y >= 0 && y < height; y += direction) {
        for (let x = direction === 1 ? 0 : width - 1; x >= 0 && x < width; x += direction) {
          const index = y * width + x;
          const across = x - direction;
          const previousRow = y - direction;
          if (across >= 0 && across < width) {
            distances[index] = Math.min(distances[index], distances[index - direction] + 1);
          }
          if (previousRow < 0 || previousRow >= height) continue;
          const above = previousRow * width + x;
          distances[index] = Math.min(distances[index], distances[above] + 1);
          if (x > 0) distances[index] = Math.min(distances[index], distances[above - 1] + diagonal);
          if (x < width - 1) distances[index] = Math.min(distances[index], distances[above + 1] + diagonal);
        }
      }
    }
    return distances;
  }

  function grain(x, y, size, seed) {
    const mixed = Math.imul(Math.floor(x / size) + seed, 0x1b873593)
      ^ Math.imul(Math.floor(y / size), 0x85ebca6b);
    return (Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35) >>> 0) / 4294967295 - 0.5;
  }

  function drawPart(context, tile, path, bounds, part, global) {
    const { fill } = part;
    const x = Math.floor(bounds.x) - 1;
    const y = Math.floor(bounds.y) - 1;
    const width = Math.ceil(bounds.x + bounds.width) - x + 1;
    const height = Math.ceil(bounds.y + bounds.height) - y + 1;
    tile.canvas.width = width;
    tile.canvas.height = height;
    tile.setTransform(1, 0, 0, 1, -x, -y);
    tile.fill(path);
    const image = tile.getImageData(0, 0, width, height);
    const contour = fill.mode === "contour" ? contourDistances(image.data, width, height) : null;
    const stops = fill.stops.map((stop) => ({ offset: stop.o, color: [...stopColor(stop, fill), stop.a ?? 1] }));

    for (let row = 0; row < height; row++) {
      for (let column = 0; column < width; column++) {
        const index = row * width + column;
        const pixel = index * 4;
        if (!image.data[pixel + 3]) continue;
        const radius = Math.max(fill.r, 0.01);
        const position = contour
          ? contour[index] / Math.max(fill.cw, 1)
          : fill.mode === "radial"
            ? Math.hypot((x + column - bounds.x) / bounds.width - fill.cx,
              (y + row - bounds.y) / bounds.height - fill.cy) / radius
            : 0;
        const [red, green, blue, alpha] = colorAt(stops, clamp(position, 0, 1));
        const noise = 85 * (
          part.grain * grain(x + column, y + row, Math.max(part.gsize, 1), part.seed) +
          global.grain * grain(x + column, y + row, Math.max(global.gsize, 1), global.seed)
        );
        image.data[pixel] = red + noise;
        image.data[pixel + 1] = green + noise;
        image.data[pixel + 2] = blue + noise;
        image.data[pixel + 3] *= alpha;
      }
    }
    tile.putImageData(image, 0, 0);
    context.save();
    context.globalAlpha = part.opacity ?? 1;
    if (part.glowR > 0 && part.glowA > 0) {
      const [red, green, blue] = stops[0].color;
      context.shadowColor = `rgb(${red} ${green} ${blue} / ${part.glowA})`;
      context.shadowBlur = part.glowR * 2;
    }
    if (part.soft > 0 && !part.crisp) context.filter = `blur(${part.soft / 2}px)`;
    context.drawImage(tile.canvas, x, y);
    context.restore();
  }

  async function showGlowArt() {
    const response = await fetch("json/bkg.glow.json");
    if (!response.ok) return;
    const { app, version, state } = await response.json();
    if (app !== "glow-grain-tool" || version !== 3) return;
    const source = new DOMParser().parseFromString(state.src, "image/svg+xml");
    const paths = new Map([...source.querySelectorAll("path[data-pk]")]
      .map((path) => [path.getAttribute("data-pk"), path.getAttribute("d")]));
    const [, , width, height] = source.documentElement.getAttribute("viewBox").split(/[\s,]+/).map(Number);
    if (width !== 1920 || height !== 1080 || !paths.size) return;

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    const tile = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    canvas.width = width;
    canvas.height = height;
    context.translate(-33, -15); // 與首頁原版插圖使用同一組位置。
    const measure = document.createElementNS(svgNamespace, "svg");
    measure.setAttribute("width", "0");
    measure.setAttribute("height", "0");
    measure.setAttribute("aria-hidden", "true");
    const geometry = document.createElementNS(svgNamespace, "path");
    measure.append(geometry);
    document.body.append(measure);

    try {
      for (const key of state.order) {
        const part = state.parts[key];
        const path = paths.get(key);
        if (!part || part.hide || !part.fill.on || !path) continue;
        geometry.setAttribute("d", path);
        drawPart(context, tile, new Path2D(path), geometry.getBBox(), part, state.glob);
      }
    } finally {
      measure.remove();
    }
    canvas.className = fallback.className;
    canvas.setAttribute("aria-hidden", "true");
    fallback.replaceWith(canvas);
  }

  showGlowArt().catch(() => {
    // 檔案尚未載入或瀏覽器不支援時，繼續顯示原來的 SVG。
  });
})();
