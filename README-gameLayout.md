# gameLayout 遊戲中介面模板

以 Live Server 開啟 [gameLayout.html](./gameLayout.html)。頁面包含固定 Logo、暫停、設定及底部的倒數、進度條與累積次數。

## 檔案與依賴

保留以下路徑，直接搬移模板時需一併帶上：

- `gameLayout.html`、`css/gameLayout.css`、`js/gameLayout.js`
- `js/pauseModal.js`（視窗、按鈕和音量滑桿的樣式已收進 `css/gameLayout.css`）
- `js/grainRipple.js`、`js/breathCursor.js`
- `fonts/zevheitc/`（全組統一的宙黑體網頁版，`css/gameLayout.css` 最上面會載入）

模板使用小駝峰 CSS class，例如 `.gameHeader`、`.gameHud` 和 `.pauseModalTitle`。

## 遊戲如何更新進度

模板初始顯示 40 秒，由遊戲腳本更新倒數和次數，並明確呼叫完成方法。

```js
// 第 2 秒，這一輪共 5 秒，已累積 1/5 次。
GameLayout.setProgress(2, { duration: 5, count: 1, goal: 5 });

// 只有遊戲判定完成時呼叫。會填滿進度並發出完成事件。
GameLayout.complete();
```

`setProgress(elapsed, options)` 的第二個參數可省略。每次呼叫只需提供要更新的選項。遊戲可在 `document` 上監聽：

- `game-layout:pause` 與 `game-layout:resume`：暫停或設定視窗的開關。
- `game-layout:reset`：「重新開始」已將介面倒數和次數歸零，遊戲可在此重置當局。
- `game-layout:complete`：遊戲呼叫 `GameLayout.complete()` 後發出，每局一次。

事件的 `detail` 包含 `elapsed`、`duration`、`count` 和 `goal`。

## 在幣制專案裡

- 共用檔放在幣制最外層的 `css/`、`js/`、`fonts/`，每個遊戲資料夾用 `../css/gameLayout.css`、`../js/gameLayout.js` 引用。
- 遊戲開始前、結束後的畫面沿用 `xiuxingFrame`（說明、開始休行、休行成功、查看圖鑑）；遊戲進行中由 gameLayout 負責頁首、進度列、暫停與設定。
- 兩者的銜接寫在 `xiuxingFrame/xiuxingFrame.js` 最下面：gameLayout 的暫停／繼續會通知遊戲，「重新開始」會重新載入這一關，遊戲呼叫 `XiuxingFrame.complete()` 時也會一併呼叫 `GameLayout.complete()`。
- 各遊戲只要在進度改變時呼叫 `GameLayout.setProgress(...)`。
