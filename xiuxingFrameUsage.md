# 休行 開始／結束畫面：使用說明

## 檔案
```
css/layoutGrid.css
css/xiuxingFrame.css
js/xiuxingFrame.js
xiuxingFrame.html
css/xiuxingFrameDemo.css
js/xiuxingFrameDemo.js
```

頁首使用 `.gameHeader.layoutGrid`。導入、成功畫面與選用的 GameSlider 已讀取全站安全邊距。不要在遊戲 CSS 重設邊距或讓頁首、進度列隨舞台重複縮放。可用 Shift+G 檢查欄線。

## 一、每個遊戲的 html 加 4 個地方
```html
<head>
  <link rel="stylesheet" href="css/layoutGrid.css">
  <link rel="stylesheet" href="css/xiuxingFrame.css">   <!-- 1 -->
</head>
<body>
  <div id="xf-game"> …你原本的遊戲畫面… </div>                       <!-- 2（不包也可以，會自動包） -->

  <script src="js/grainRipple.js"></script>             <!-- 3 -->
  <script src="js/xiuxingFrame.js"></script>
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


## 二、轉場流程
- **開始**：按「開始休行」→ 說明畫面＋網點漣漪一起淡出、遊戲畫面淡入 → 呼叫 `onStart`
- **結束**：呼叫 `complete()` → 遊戲停在最後畫面並變暗、網點漣漪回來 → 「休行成功」淡入 → 兩個按鈕淡入
- **查看圖鑑**：結束畫面淡出 → `collection.html` 在同一個視窗淡入；按圖鑑右上角「關閉」或 Esc → 淡回結束畫面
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
直接用瀏覽器打開 `xiuxingFrame.html`（建議用 VS Code 的 Live Server 開），網址後面加 `?game=neck` 可以切換遊戲。

## 五、共用介面
- 參考 `xiuxingFrame.html` 的頁首及兩個對話框，使用 `<html class="gameTemplate">`。
- 在頁面底部依序載入 `js/grainRipple.js`、`js/breathCursor.js`、`js/xiuxingFrame.js` 及遊戲腳本。
- 暫停和繼續會呼叫 `onPause` 和 `onResume`。
- 進度列為選用。依 [README](README.md#共用遊戲介面) 加入 `data-game-slider="gameSlider.html"` 和對應 CSS、JS，並呼叫 `XiuxingFrame.setProgress(秒數, { duration, count, goal })`。
