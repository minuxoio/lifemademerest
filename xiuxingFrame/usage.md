# 休行 開始／結束畫面：使用說明

## 檔案
```
幣制/xiuxingFrame/
├─ xiuxingFrame.js    程式＋所有文字（要改文字只改最上面「✎ 文字編輯區」）
├─ xiuxingFrame.css   樣式（顏色、字型、速度在最上面 :root）
└─ demo.html … 等
（網點漣漪 grainRipple.js 已搬到幣制最外層的 js/，字體搬到 fonts/，全組共用）
demo.html              測試用範例，可以不放進正式專案
```

## 一、每個遊戲的 html 加 4 個地方
```html
<head>
  <link rel="stylesheet" href="xiuxingFrame/xiuxingFrame.css">   <!-- 1 -->
</head>
<body>
  <div id="xf-game"> …你原本的遊戲畫面… </div>                       <!-- 2（不包也可以，會自動包） -->

  <script src="../js/grainRipple.js"></script>             <!-- 3 -->
  <script src="xiuxingFrame/xiuxingFrame.js"></script>
  <script>
    XiuxingFrame.init({                                              <!-- 4 -->
      game: 'candle',          // 這一關的 id（見下表）
      onStart:  startGame,     // 按「開始休行」時要執行的函式（開鏡頭、開始遊戲）
      onPause:  pauseGame,     // 選填：按暫停／Esc
      onResume: resumeGame,    // 選填：按繼續
      // onExit, onCodex, onSettings 也可以自己指定
    });
  </script>
</body>
```
**原本遊戲一打開就自己開始的，要改成等 `onStart` 被呼叫才開始。**

過關的地方加一行：
```js
XiuxingFrame.complete();
```

| 遊戲 | id | 遊戲 | id |
|---|---|---|---|
| 練5功 | `qigong` | 喵手回春 | `cat` |
| 夾耳恭聽 | `neck` | 閃身步 | `twist` |
| 眉來眼去 | `eye` | 比一壓壓 | `face` |
| 盤珠格格 | `beads` | 不要碰我肩膀 | `shrug` |
| 摸耳莊園 | `ear` | 我敲棒 | `muyu` |
| 不費吹燭之力 | `candle` | 拈花吹草 | `lotus` |

（練5功、眉來眼去、盤珠格格、閃身步、不要碰我肩膀 目前文案待定）

id 和圖鑑裡的卡片 id 一樣：過關時會自動記錄到圖鑑（`xiuxing.codex`），那張卡會亮起來。

遊戲資料夾和 xiuxing-frame 是同一層時（例如 `幣制/neckStretch/index.html`），路徑要寫 `../xiuxingFrame/...`。

## 二、轉場流程
- **開始**：按「開始休行」→ 說明畫面＋網點漣漪一起淡出、遊戲畫面淡入 → 呼叫 `onStart`
- **結束**：呼叫 `complete()` → 遊戲停在最後畫面並變暗、網點漣漪回來 → 「休行成功」淡入 → 兩個按鈕淡入
- **查看圖鑑**：結束畫面淡出 → `../collection/index.html` 在同一個視窗淡入；按圖鑑右上角「關閉」或 Esc → 淡回結束畫面
- **結束休行**：直接關閉視窗。瀏覽器只允許關閉「用程式開出來的視窗」，所以入口要用 `window.open('…')` 開遊戲；如果是一般連結或直接打開檔案，會改顯示「辛苦了／可以關閉這個分頁，回去工作了」

## 三、要改什麼，去哪裡改（都在 xiuxingFrame.js 最上面）
- `TEXT`：共用文字（logo、按鈕字、休行成功）
- `GAMES`：每一關的名稱、前言、逐步指令、詳細說明、鏡頭提示、**解說動畫**
  - 動畫：`visual: 'img/candle.gif'`（也可以放 .mp4 / .svg，或直接貼 `<svg>…</svg>`）
  - 逐步指令想配合動畫節奏：加 `stepTimes: [2500, 3000, 2000]`
  - 或在動畫程式裡呼叫 `XiuxingFrame.setStep(1)` 手動切換
- `SETTINGS`：轉場時間、逐步指令速度、網點漣漪顏色和強度（`grain`）
- 每一行後面的 `[S1]`、`[E2]` 對照檔案最上面的位置說明

## 四、測試
直接用瀏覽器打開 `xiuxingFrame/demo.html`（建議用 VS Code 的 Live Server 開），網址後面加 `?game=neck` 可以切換遊戲。

## 五、跟共同規範 gameLayout 一起用
遊戲進行中的頁首（Logo、暫停、設定）、底部進度列、暫停／設定視窗改用 gameLayout（說明見幣制最外層的 `README-gameLayout.md`）。
- `<html class="gameTemplate">`、`<body data-dialog-breath-cursor>`，body 一開始貼上 gameLayout 的頁首、進度列、兩個視窗
- 依序載入 `../js/grainRipple.js`、`../js/pauseModal.js`、`../js/breathCursor.js`、`../js/gameLayout.js`、`../xiuxingFrame/xiuxingFrame.js`
- 有載入 gameLayout 時，這裡的頂部按鈕和暫停畫面會自動藏起來；暫停／繼續會呼叫 `onPause`／`onResume`，「重新開始」會重新載入這一關，`complete()` 會順便把進度列填滿
- 遊戲自己在進度改變時呼叫 `GameLayout.setProgress(秒數, { duration, count, goal })`
