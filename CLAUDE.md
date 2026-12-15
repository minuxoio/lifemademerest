@AGENTS.md

# Figma → Code Integration Rules（生活逼我休行）

AGENTS.md (imported above) is the governing spec. This file adds what an agent needs to turn Figma frames (via the Figma MCP) into code that fits this repo. When the two disagree, AGENTS.md wins.

**The one rule that overrides Figma MCP output:** `get_design_context` returns React + Tailwind. **Never ship it as-is.** This project is plain HTML + CSS + vanilla JS (no React, TypeScript, Tailwind, bundler or npm). Treat MCP output as a visual reference and rebuild it with the patterns below.

---

## 1. Design tokens

There is **no token pipeline** (no Style Dictionary, no JSON tokens, no build step). Tokens are hand-written CSS custom properties, partly global and partly per page. Figma variables are mapped to them by hand.

### 1.1 Global / shared tokens

| File | Scope | Tokens |
|---|---|---|
| [css/layoutGrid.css](css/layoutGrid.css) | `:root` | Required single source for the scaled 12-column grid, gutters, --headerTop and all four --safe-* insets |
| [css/xiuxingFrame.css](css/xiuxingFrame.css) (top `:root`) | shared game frame | Scale unit `--u`; colours `--xf-bg`, `--xf-text`, `--xf-text-sub`, `--xf-text-dim`, `--xf-dim`; macaron accents `--xf-pink`, `--xf-mint`, `--xf-lilac`, `--xf-cream`; type `--xf-font`, `--xf-title-*`, `--xf-body-*`; motion `--xf-start-fade`, `--xf-game-fade`, `--xf-end-dim` |
| [css/xiuxingFrame.css](css/xiuxingFrame.css) (`.gameTemplate`) | game pages | `--game-font`, `--page-side` |
| [css/zevheitc_n.css](css/zevheitc_n.css) | global | `@font-face` for `"ZevHeiTC-N Web"` (generated subset file, do not edit by hand) |

```css
/* css/xiuxingFrame.css — 1920px design → scales with viewport (min 1280) */
:root {
  --u: calc(max(100vw, 1280px) / 1920);
  --xf-body-size: calc(24 * var(--u));   /* Figma 24pt → 24 * var(--u) */
  --xf-body-lead: calc(34 * var(--u));
  --xf-body-weight: 350;
  --xf-body-track: 0.1em;                /* Figma letter-spacing 100 → .1em */
  --xf-title-weight: 400;
  --xf-title-width: 125;                 /* variable font wdth axis */
  --xf-title-track: 0.135em;
}
```

### 1.2 Page-local tokens (existing, keep them)

Some pages define their own palette in their own CSS file. Names predate the lowerCamelCase rule, so **reuse them as they are and don't rename them**:

- [css/collection.css](css/collection.css): `--bg #0a0a0b`, `--ink #f4f3f0`, `--mute`, `--dim`, `--hair`, `--zh/--num/--body` (fonts), `--ease`
- [css/neckStretch.css](css/neckStretch.css): light/dark theme `--paper`, `--ink`, `--pink`, `--mint`, `--lemon`, `--sky`, `--lav`, `--veil`
- [css/upperBodyTwist.css](css/upperBodyTwist.css): `--bg`, `--white`, `--peach`, `--mint`, `--butter`, `--sky`, `--lilac`
- [css/eyeExercise.css](css/eyeExercise.css): `--bg`, `--ink`, `--ink-soft`, `--font-display`, `--track-title`
- [css/index.css](css/index.css): intro timing `--introOutline`, `--introPanes`, …

### 1.3 Design language (visual constants)

- **Dark UI**: backgrounds `#000` / `#0a0a0a` / `#0a0a0b` / `#141416`; text off-white `#f2f2f2` / `#f4f3f0` / `#edebe6`; secondary text is the same colour at about 0.58–0.62 alpha, tertiary at about 0.36–0.42.
- **Macaron accents** are used only for glows, ripples, cursor and highlights, never for large fills: pink `#f6c6d6`, mint `#bfe8d8`, lilac `#d8cdf3` / `#C9B8F0` (grain accent), cream/butter `#f7e7b9`, sky `#c3dbf1`. Hex values differ slightly between files. **Use the nearest existing variable in the target file** and don't add a near-duplicate.
- **Typography**: one family, `"ZevHeiTC-N Web"`, a variable font (wght 200–900, wdth 75–125). Wide tracking is typical (`.1em`–`.36em`). Headings use `font-variation-settings: "wdth" 120–125`. Numbers use `font-variant-numeric: tabular-nums`.
- **Shapes**: pill buttons (`border-radius: 999px`), 1px `currentColor` outlines, progress bars 7px high (`#484848` track, `#fff` fill).

### 1.4 Mapping Figma variables → code

1. Run `get_variable_defs` on the node.
2. Match each value to an existing variable **in the target file's scope** (§1.1 → §1.2).
3. Only when nothing matches, add a new variable in that file's `:root` or page root class. New names use lowerCamelCase (`--colorBg`, `--introGlow`), per AGENTS.md §05.
4. Convert sizes: layout sizes in game/frame screens → `calc(N * var(--u))`; small UI (buttons, HUD) stays in fixed `px` or `clamp()` as the existing code does.
5. Convert Figma letter-spacing (percent or ‰) → `em` (`100` → `.1em`).

---

## 2. Component library

There is **no component framework and no Storybook**. "Components" are:

1. **CSS class patterns** plus **copy-pasted HTML markup** that is repeated on every page (header, dialogs).
2. **Global JS singletons** loaded with `<script>` (IIFE → `window.X`).
3. **Demo pages** in the root that act as the living style guide.

### 2.1 Shared UI pieces

| Piece | Markup source (copy from) | CSS | JS |
|---|---|---|---|
| Game header (logo + pause + settings icons) | [xiuxingFrame.html](xiuxingFrame.html) `.gameHeader.layoutGrid` | [css/xiuxingFrame.css](css/xiuxingFrame.css) `.gameActions` | `XiuxingFrame` |
| Pause dialog `#pause-modal` / Settings dialog `#settings-modal` | [xiuxingFrame.html](xiuxingFrame.html) native `<dialog class="pauseModal …">` | xiuxingFrame.css | `XiuxingFrame` |
| Start / end / codex screens | generated by JS from `TEXT` / `GAMES` / `SETTINGS` | `.xf-*` classes | [js/xiuxingFrame.js](js/xiuxingFrame.js) |
| Bottom HUD (timer + progress + count) | [gameSlider.html](gameSlider.html) `.gameMain > .gameHud` | [css/gameSlider.css](css/gameSlider.css) | `XiuxingFrame.setProgress()` |
| Countdown 3-2-1 | [earPulling.html](earPulling.html) `#countdown.practiceCountdown` | xiuxingFrame.css `.xf-authored .practiceCountdown` | per-game |
| Practice stage (heading + hint + art) | earPulling.html `.practiceStage`, `.practiceHeading`, `.practiceHint` | xiuxingFrame.css `.xf-authored …` | per-game |
| Breath cursor | — | injected | [js/breathCursor.js](js/breathCursor.js) → `window.BreathCursor` |
| Grain ripple background | — | canvas | [js/grainRipple.js](js/grainRipple.js) → `window.GrainRipple` |
| Lily loader | [lilyLoaderDemo.html](lilyLoaderDemo.html) | css/lilyLoaderDemo.css | [js/lilyLoader.js](js/lilyLoader.js) |
| Layout grid overlay (dev) | — | `.layoutGuide` | [js/layoutGuide.js](js/layoutGuide.js), toggle **Shift+G** |
| Non-game pages reusing header pills | `class="gameChrome"` on body (see [index.html](index.html)) | `:is(.gameTemplate, .gameChrome)` selectors | — |

### 2.2 Game page skeleton (follow this exactly for a new game screen)

```html
<!doctype html>
<html lang="zh-Hant" class="gameTemplate">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>遊戲名｜生活逼我修行</title>
  <link rel="stylesheet" href="css/layoutGrid.css" />
  <link rel="stylesheet" href="css/zevheitc_n.css" />
  <link rel="stylesheet" href="css/gameSlider.css" />   <!-- if HUD needed -->
  <link rel="stylesheet" href="css/xiuxingFrame.css" />
  <link rel="stylesheet" href="css/myGame.css" />       <!-- game-specific, last -->
  <script defer src="js/layoutGuide.js"></script>
</head>
<body class="myGamePage" data-dialog-freeze-frame>
  <header class="gameHeader layoutGrid">…copied from xiuxingFrame.html…</header>
  <!-- Optional HUD: omit this container and both gameSlider assets if unused -->
  <main class="gameMain" data-game-slider="gameSlider.html" data-duration="40" data-goal="5"></main>
  <dialog id="pause-modal" …>…</dialog>
  <dialog id="settings-modal" …>…</dialog>
  <div id="xf-game"> …game DOM… </div>

  <!-- order matters: ripple → cursor → frame → game -->
  <script src="js/grainRipple.js"></script>
  <script src="js/breathCursor.js"></script>
  <script src="js/gameSlider.js"></script> <!-- only for HUD -->
  <script src="js/xiuxingFrame.js"></script>
  <script src="js/myGame.js"></script>
</body>
</html>
```

```js
// js/myGame.js — game starts only from onStart
XiuxingFrame.init({ game: "ear", onStart: startGame, onPause: pauseGame, onResume: resumeGame });
// Only with GameSlider
XiuxingFrame.setProgress(elapsed, { duration, count, goal });
XiuxingFrame.complete();   // writes to localStorage "xiuxing.codex"
document.addEventListener("game-layout:pause", (e) => { /* e.detail.elapsed … */ });
```

Game IDs (`candle`, `neck`, `ear`, `cat`, `face`, `muyu`, `lotus`, `qigong`, `eye`, `beads`, `twist`, `shrug`) are tied to codex progress. **Never rename them.** Screen copy goes in `TEXT` / `GAMES` / `SETTINGS` at the top of [js/xiuxingFrame.js](js/xiuxingFrame.js). Don't hard-code it in HTML.

---

## 3. Frameworks & libraries

- **UI framework**: none. Vanilla ES (IIFE singletons; some ES-module dynamic imports for MediaPipe).
- **Styling**: hand-written CSS with custom properties, `@import` (`xiuxingFrame.css` imports `zevheitc_n.css`). No Sass, PostCSS, Tailwind or CSS-in-JS.
- **Build / bundler**: none. Pages are served as static files by VS Code Live Server on **port 5502** ([xiuxing.code-workspace](xiuxing.code-workspace)) or `python3 -m http.server 5502`. Deployed as a static site (GitHub Pages compatible).
- **Third-party libs (CDN only)**: `@mediapipe/tasks-vision@0.10.14` from jsDelivr (unpkg as fallback); pose model from `storage.googleapis.com/mediapipe-models`. Keep the pinned version.
- **Python** is used only by tooling: `backgroundTracker/` (macOS app) and asset generators in `js/*.py`. These are not part of the web runtime.

---

## 4. Asset management

- **Images**: `img/<featureName>/`, where the folder name matches the HTML/CSS/JS basename (`img/earPulling/`, `img/index/`). Assets used across pages go in `img/common/`.
- **Formats**: SVG for illustrations and line art; **WebP** for raster frames and layers (`img/eyeExercise/`, `img/index/`); PNG only where it already exists.
- **Frame sequences**: two-digit suffix, `bird1Flap01.webp … bird1Flap12.webp`, `monkeyTurn01.png`. All frames in a sequence share the same canvas size and anchor point.
- **Audio**: `assets/audio/` (mp3). **Fonts**: `assets/fonts/`, where ZevHeiTC-N is shipped as unicode-range subset woff2 files under `zevheitc/woff2/zevheitc_n/{t0,t1,t2}/`.
- **Paths**: relative, with no leading `/`. In HTML use `img/...`; in CSS use `../img/...` (resolved from the CSS file); in JS, URLs resolve from the **page**.
- **Optimization**: done by hand or with scripts (e.g. [js/svg_to_webp.py](js/svg_to_webp.py), [js/makeTurnFrames.py](js/makeTurnFrames.py)). There is no image pipeline, hashing or CDN for own assets. Preload frames that swap quickly (see earPulling's stacked `<img data-pose>` with `.pose-inactive`).
- **SVG sprite fragments**: `monkey_01.svg#ear-body` / `#ear-extension` reference `<view>` or `id` fragments inside one SVG file. Keep the ids stable when you re-export.

**Figma asset workflow:** use the asset URLs from the Figma MCP (`localhost` sources) to download, then save into `img/<featureName>/` with lowerCamelCase names. **Don't** add icon packages or leave remote Figma URLs in the code. Illustrations go out as SVG; textured or painterly layers go out as WebP at 1× of the 1920×1080 frame.

---

## 5. Icon system

- No icon font, no sprite sheet, no icon library.
- UI icons are **inline `<svg viewBox="0 0 24 24">`** inside the button markup, using `fill="currentColor"` (or `stroke="currentColor"`), with `aria-hidden="true"`. The button carries the `aria-label`.
- Frame-generated icons live in the `ICONS` object in [js/xiuxingFrame.js](js/xiuxingFrame.js) as SVG strings.
- Icon sizing comes from the parent CSS (`.gameActions svg { width: 20px; height: 20px }`, `.pauseModalIcon`). Colour comes from `color` on the button.
- State glyphs toggle by class inside one SVG (`.pauseGlyph` / `.resumeGlyph`, `.soundOnGlyph`).
- When adding an icon from Figma: export it as a 24×24 path, inline it, strip hard-coded fills and replace them with `currentColor`, and give the glyph a lowerCamelCase class (`xxxGlyph`) if it changes with state.

---

## 6. Styling approach

- **Methodology**: plain global CSS, **scoped by a page root class** on `<body>` or the wrapper (`.earPullingPage`, `.indexPage`, `.taskEarPulling` style). Every new game-specific selector must start with that root class. Don't add global rules in a game file.
- **Shared selectors** use `:is(.gameTemplate, .gameChrome)` so that game and non-game pages share the header and HUD look.
- **State classes from JS**: `body.xf-ready`, `body.xf-state-start|play|end`, `.xf-codex-open`, `.xf-closed`, data attributes `data-dialog-freeze-frame`, `data-dialog-breath-cursor`, `data-hud-no-timer`, `data-pause-music`. Style off these; don't invent parallel state.
- **Naming**: new classes and ids use lowerCamelCase (`.practiceHeading`, `.hudCaption`). Legacy kebab-case (`.xf-*`, `.ear-score`, `#pause-modal`, `.pp-figure`) **must stay** because JS depends on it.
- **No inline styles / no inline JS** in HTML. The only exception is per-element CSS variables already in use (e.g. `style="--ear-origin: 365.5px"`).
- **Layout**: Every production page and game must link `css/layoutGrid.css` exactly once before other styles. Never duplicate or override its insets or gutters. Keep edge UI outside scaled stages and use the four `--safe-*` insets directly without multiplying by `--u`. Use the 12-column grid via `.layoutGrid` / `grid-template-columns: var(--gridTracks)`, positioned with `grid-column: a / b` to match Figma columns. Check with Shift+G.
- **Responsive design**: a desktop-first, fixed design frame.
  - Fluid scale: `calc(N * var(--u))` (`--u` stops shrinking below 1280px wide).
  - Fluid type: `clamp(min, vw, max)`.
  - Full-stage art pages (index, eyeExercise) use a 1920×1080 `#stage` that JS scales to the viewport.
  - Breakpoints are ad hoc (`1360`, `1320`, `1100`, `960`, `760`, `600`, `520`, `480`px) and mostly move `grid-column` spans.
  - Safe areas: `env(safe-area-inset-*)`, `100dvh` / `100svh`.
  - Always add `@media (prefers-reduced-motion: reduce)` for new animation, and gate hover effects with `@media (hover: hover)`.
- **Motion**: CSS transitions with timing taken from tokens; easing `cubic-bezier(0.2, 0.9, 0.25, 1.15)` (collection) and `cubic-bezier(0.2, 0.7, 0.2, 1)` (lotus). Keep transitions to 0.16–0.22s for UI and about 600–900ms for screen fades.

---

## 7. Project structure

```text
/                 all site HTML (index.html = home, collection.html = codex, one HTML per game, *Demo.html = style-guide pages)
css/              one CSS per page/feature + shared: layoutGrid, xiuxingFrame, gameSlider, zevheitc_n
js/               one JS per page/feature (+ *Init.js, *Config.js, *Theme.js, *Worker.js splits) + shared singletons
img/<feature>/    assets per feature; img/common/ for shared
assets/audio|fonts
json/             structured data (currently only bkg.glow.json, a glow-tool export)
backgroundTracker/  macOS Python companion (not web)
```

Feature unit = `featureName.html` + `css/featureName.css` + `js/featureName.js` + `img/featureName/`. Don't create per-feature folders, `components/`, `templates/` or `shared/` directories.

---

## 8. Figma → code checklist

1. Load the `/figma-design-to-code` skill, then `create_session` → `get_design_context` + `get_screenshot` (+ `get_variable_defs`).
2. Decide the target: an **existing page** (edit its CSS/JS under its root class) or a **new feature** (create the HTML/CSS/JS/img set using §2.2).
3. Reuse shared pieces first (header, dialogs, optional HUD, countdown, practiceStage, ripple, cursor). Copy the markup from [xiuxingFrame.html](xiuxingFrame.html) / [earPulling.html](earPulling.html). Don't rebuild it.
4. Rewrite the React/Tailwind into semantic HTML + scoped CSS. Map values to tokens (§1.4) and columns to `--gridTracks`.
5. Download assets into `img/<feature>/` (§4). Inline icons (§5).
6. Put copy in Traditional Chinese (`lang="zh-Hant"`). Put game-screen copy in `GAMES` in xiuxingFrame.js.
7. Don't change detection thresholds, timings, game flow, existing IDs or storage keys (`xiuxing.codex`, `practice-audio-volumes`). New keys use the `xiuxing:` prefix.
8. Verify in Live Server (localhost:5502): check pixel alignment with Shift+G against the 1920×1080 frame, the console for errors, the network tab for 404s, and widths of 1920, 1440, 1280 and 760.
