# lifemademerest｜生活逼我休行

靜態網頁遊戲與休行圖鑑，另附 macOS 背景偵測程式。

## 啟動與部署

用 VS Code 開啟 `xiuxing.code-workspace`，在根目錄的 [index.html](index.html) 選擇 **Open with Live Server**。工作區預設使用 5502 埠。也可以在專案根目錄執行 `python3 -m http.server 5502` 後開啟 `http://localhost:5502/`。靜態部署以專案根目錄作為網站根目錄，鏡頭頁面需要 localhost 或 HTTPS。

| 入口 | 用途 |
| --- | --- |
| [index.html](index.html) | 正式首頁 |
| [collection.html](collection.html) | 休行圖鑑 |
| [earPulling.html](earPulling.html) | 摸耳狀元 |
| [pointPressing.html](pointPressing.html) | 一比壓壓 |
| [eyeExercise.html](eyeExercise.html) | 休行觀鳥 |
| [neckStretch.html](neckStretch.html) | 夾一夾休行 |
| [upperBodyTwist.html](upperBodyTwist.html) | 林中小徑 |
| [xiuxingFrame.html](xiuxingFrame.html) | 導入／結束畫面，可加 `?game=neck` 切換 |
| [gameSlider.html](gameSlider.html) | 底部倒數、進度列及完成次數預覽 |
| [breathCursorDemo.html](breathCursorDemo.html) | 呼吸游標 |
| [grainRippleDemo.html](grainRippleDemo.html) | 舊版漣漪範例 |
| [lilyLoaderDemo.html](lilyLoaderDemo.html) | 睡蓮載入畫面 |

## 專案結構

```text
.
├── AGENTS.md
├── README.md
├── .gitignore
├── xiuxing.code-workspace
├── index.html
├── collection.html
├── earPulling.html
├── pointPressing.html
├── eyeExercise.html
├── neckStretch.html
├── upperBodyTwist.html
├── breathCursorDemo.html
├── grainRippleDemo.html
├── lilyLoaderDemo.html
├── xiuxingFrame.html
├── gameSlider.html
├── assets/
│   ├── audio/
│   ├── bgFlower.ai
│   ├── lilyPad.ai
│   └── fonts/
│       ├── fontRegular.ttf
│       └── zevheitc/
│           ├── LICENSE.md
│           └── woff2/zevheitc_n/{t0,t1,t2}/
├── backgroundTracker/
│   ├── backgroundTracker.py
│   ├── backgroundTrackerLegacy.py
│   └── requirements.txt
├── img/
│   ├── backgroundTracker/
│   ├── collection/
│   ├── common/
│   ├── eyeExercise/
│   ├── index/
│   ├── neckStretch/
│   └── upperBodyTwist/
│       ├── forest/
│       └── turn/
├── js/
└── css/
```

音效檔位於 `assets/audio/`。目前沒有獨立 JSON 資料或瀏覽器外掛。

## 全站版面規範

所有正式頁面和遊戲在其他樣式表之前直接載入一次 [layoutGrid.css](css/layoutGrid.css)。

```html
<link rel="stylesheet" href="css/layoutGrid.css" />
```

以 1920 × 1080 為基準，上下 40px、左右 60px、12 欄、欄距 20px。依視窗寬高比例較小者同步縮放，並避開裝置安全區。例如 1152 × 720 的上下為 24px、左右為 36px、欄距為 12px。

- 全寬區塊使用 `.layoutGrid`，子元素用 `grid-column` 選欄。容器已包含左右邊距。
- 頁首使用 `--headerTop`，獨立邊緣元件使用 `--safe-top`、`--safe-bottom`、`--safe-left`、`--safe-right`。GameSlider 的底線以整列容器為準。
- 將邊緣介面放在縮放舞台外，不再套用舞台倍率。滿版背景、插畫與漣漪可延伸至視窗邊緣。
- 僅在 `css/layoutGrid.css` 調整全站規格。按 Shift+G 檢查安全區與欄線，並在全螢幕及縮小視窗檢查對齊。

## 共用遊戲介面

遊戲共用 `css/xiuxingFrame.css` 與 `js/xiuxingFrame.js`。進度列由各遊戲自行選用，框架不會自動加入。設定中的音量滑桿不需要 GameSlider。

需要標準進度列時，在 head 引入 `css/gameSlider.css`，在遊戲頁放入以下容器，並在容器之後、`js/xiuxingFrame.js` 之前載入 `js/gameSlider.js`。

```html
<main class="gameMain" data-game-slider="gameSlider.html" data-duration="40" data-goal="5"></main>
<script src="js/gameSlider.js"></script>
```

依玩法填入總秒數與目標次數。腳本只取用預覽頁的進度列。已有自訂進度列的遊戲可保留原標記，不重複加入容器。直接操作載入的 DOM 前請先等待 `await GameSlider.ready`。

頁首的暫停與設定按鈕維持固定圓形，僅顯示圖示。暫停時切換為繼續圖示，並同步更新 `aria-label`。

暫停與設定都會凍結遊戲畫面並通知遊戲停止計時和判定。音量沿用本機設定，音效以 `XiuxingFrame.registerEffect(audio)` 或 `XiuxingFrame.effectOutput(context)` 註冊。搭配 `data-pause-music` 的音樂元素由音樂滑桿控制。

- `XiuxingFrame.setProgress(elapsed, { duration, count, goal })` 更新進度。第二個參數可省略，也可以只提供部分欄位。初始值由該頁的進度標記提供。
- `document` 的 `game-layout:pause`、`game-layout:resume`、`game-layout:reset` 和 `game-layout:complete` 事件在載入 GameSlider 時攜帶 `elapsed`、`duration`、`count`、`goal`。
- `XiuxingFrame.init({ game, onStart, onPause, onResume })` 設定開始／結束畫面。既有遊戲由 `onStart` 啟動，重玩會重新載入同一頁。
- `XiuxingFrame.complete()` 同步完成已載入的 HUD，顯示成功畫面，並用圖鑑卡片 ID 更新 `xiuxing.codex`。查看圖鑑時在原頁開啟圖鑑，按關閉或 Esc 返回。
- 當遊戲從 `window.open()` 開啟時，結束按鈕可以關閉視窗。直接開啟頁面時會顯示關閉分頁的提示。

編輯共用文字、各遊戲說明及轉場，見 `js/xiuxingFrame.js` 的 `TEXT`、`GAMES` 和 `SETTINGS`。可用 `visual` 設定圖片、影片或 SVG，`stepTimes` 設定說明節奏，`XiuxingFrame.setStep()` 供程式控制目前步驟。

## macOS 背景偵測與素材工具

在 Python 虛擬環境安裝原程序使用的依賴後，從專案根目錄啟動。

```sh
python3 -m pip install -r backgroundTracker/requirements.txt
python3 backgroundTracker/backgroundTracker.py
```

可加 `preview` 列出通知條件、`preview <編號>` 預覽通知、`earbuds` 檢查耳機或 `fonts` 查看系統字體。實際偵測需要對應的 macOS 裝置和系統權限。舊版另保留於 `backgroundTracker/backgroundTrackerLegacy.py`，沿用共用背景圖片。舊版設定的 `rg_font.ttf` 原本未隨專案提供，缺檔時程式會繼續使用既有系統字體備援。

林中小徑的圖片及產生指令見 [素材說明](img/upperBodyTwist/README.md)。圖鑑原始版本的摸耳插圖 `earOpen.svg`、貓咪縮圖 `cat.webp`、木魚插圖 `muyu.svg` 未隨專案提供，補上原圖時請放到 `img/collection/`。

## 休行觀鳥開發筆記

### 流程（約 1 分 15 秒）

1. 單飛：一隻小鳥飛過畫面三趟，路線拉到角落和邊緣
   - 左 → 右，上下大幅擺動
   - 右上 → 左下，對角線
   - 從左下沿左邊往上、橫過頂端、沿右邊往下
2. 停枝：四隻小鳥一隻一隻飛進來，先飛到遠處繞一下，再從外側滑下來停到樹枝上
3. 群舞：全部飛起來，跟著第一隻繞一圈大圓、畫一次無限符號
4. 四散：全部飛出畫面，出現「休行成功」

每隻鳥飛進來之前，畫面邊緣會先亮一小段馬卡龍色的光，告訴你牠從哪裡來。
開頭單飛的那隻會慢慢換顏色。正在被跟的那隻有馬卡龍色，停好之後變回灰色。

#### 樹枝染色
- 停下時：腳下那一小塊樹枝染上牠的顏色，跟著牠一起慢慢變回黑白
- 起飛時：那一點重新亮起來，再慢慢擴散到整根樹枝，保持淺淺的

### 常用調整（js/eyeExercise.js 開頭）

- `CFG.speed`：整體速度（想縮短時間就調大一點，例如 1.3）
- `CFG.flySpeed`：飛行速度（每秒飛過畫面對角線的幾分之幾）
- `CFG.flapRate`：每秒拍幾次翅膀
- `CFG.cueLead`：邊緣提示亮多久之後小鳥才飛進來
- `CFG.danceTime`：群舞秒數
- `CFG.birdScale`：小鳥大小
- `CFG.leaves`：同時飄落的葉子數
- `MAC`：每隻鳥被跟的時候的顏色
- `CFG.colorCycle`：開頭單飛的鳥每幾秒換一個顏色
- `CFG.stainSpot`：停下時腳下染色的濃度
- `CFG.stainSpread`：起飛後整根樹枝的染色濃度（調小更淡）
- `CFG.holdColor`：停好之後顏色先停留幾秒才退回黑白
- `CFG.branchBounce`：樹枝晃動幅度（0 關掉）

### 飛行路線

- 單飛三趟：`PASS`（畫面比例座標，0~1，超出 0 或 1 就是在畫面外）
- 停枝：`PERCH_PLAN`，每一筆是 [停靠點編號, 路線]，最後的降落段會自動加上
- 群舞的圖形：`leaderPath`
- 路線會自動變成穿過每個點的平滑曲線，並且等速飛行（開頭加速、降落前減速）

### 動作

- 每種鳥用你畫的三張（翅膀上、翅膀下、停著）補成 19 幀：12 幀拍翅膀循環 + 7 幀收翅膀
- 身體整個跟著飛行方向轉（往上飛頭就朝上），左右換邊只在幾乎垂直、翅膀舉高的那一瞬間做
- 速度會變：往下拍時往前衝、滑翔時變慢、俯衝變快、爬升變慢、急轉彎前減速
- 往下拍快、往上收慢（`CFG.downstroke`），身體跟著被推上去；滑翔時翅膀平張
- 降落：低低滑進來、最後往上一抬煞車、抬頭快速拍翅膀，碰到樹枝才收翅膀，樹枝被壓一下回彈
- 停著時偶爾低頭啄一下、點頭、或跳一下換方向
- 起飛前先往上跳一下，樹枝被蹬一下

### 換圖

- 直接覆蓋 `img/eyeExercise/` 裡同名的檔案（背景透明的 PNG 或 WebP；換成 PNG 的話，把 js/eyeExercise.js 裡的 `.webp` 改成 `.png`）。
- 小鳥：`bird1Flap01`～`bird1Flap12`（拍翅膀）、`bird1Fold01`～`bird1Fold07`（收翅膀，第 07 幀是停好的樣子），bird2、bird3 同理。同一種鳥每一幀畫布一樣大、眼睛在同一個位置。
- 第幾隻鳥用哪一種：`SPECIES_ORDER`
- 停在樹枝上浮起來或陷進去，改 `SPECIES` 裡的 `foot`。

### 樹枝和停靠點

`BRANCHES` 裡每一根樹枝有位置（1920×1080 設計稿座標）、大小、是否翻轉、貼齊左邊或右邊，
`perch` 是這根樹枝上可以停的位置（圖片內的座標）。停靠點依序編號：0 左上、1 左中、2 左中尾端、3 右上、4 中下、5 右、6 中下偏右。

背景的遠近層次：`BG_FAR`（遠、很模糊很淡）、`BG_MID`（中間），同一批樹枝重複、縮小、翻轉排出來。

### 操作

點擊 / 空白鍵：跳過開場；結束後點一下重來。M 靜音，F 全螢幕。
