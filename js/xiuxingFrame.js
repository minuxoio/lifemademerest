/* =====================================================================
   休行 開始／結束畫面  xiuxingFrame.js
   ---------------------------------------------------------------------
   用法（詳見 usage.md）：
     XiuxingFrame.init({ game: 'candle', onStart: 開始遊戲的函式 });
     過關時呼叫 XiuxingFrame.complete();

   ✎ 要改文字、動畫、顏色、速度 → 只改下面「文字編輯區」
   ✎ 每一行後面的 [S1]、[E2] 對照畫面位置：
       開始畫面
         [S1] 左上 logo            [S2] logo 旁的前言說明（＝遊戲concept說明）
         [S3] 右上 設定按鈕         [S4] 右上 暫停按鈕
         [S5] 左側 解說動畫         [S6] 動畫下方逐步動作指令（＝遊戲指引/動畫簡述）
         [S7] 右側 遊戲名稱（＝休行名稱）
         [S8] 右側 遊戲文字說明（＝遊戲方法說明（詳細））
         [S9] 鏡頭/麥克風提示      [S10] 開始休行按鈕
       結束畫面
         [E1] 中間大字「休行成功」  [E2] 大字下方的結語（預設關閉）
         [E3] 左按鈕 結束休行      [E4] 右按鈕 查看圖鑑
       暫停畫面
         [P1] 暫停標題             [P2] 繼續按鈕
       關閉提示（結束休行但瀏覽器不讓程式關視窗時）
         [C1] 大字                 [C2] 小字
   ===================================================================== */
(function () {
  "use strict";

  /* ╔═══════════════════════════════════════════════════════════════╗
   ║  ✎ 文字編輯區 開始                                            ║
   ╚═══════════════════════════════════════════════════════════════╝ */

  /* ---------- 所有遊戲共用的文字 ---------- */
  var TEXT = {
    logo: "生活逼我休行", // [S1] 想換成圖片：logoImg 填路徑
    logoImg: "", // [S1] 例如 'xiuxingFrame/img/logo.svg'，留空就用上面的文字
    startBtn: "開始休行", // [S10]
    endTitle: "休行成功", // [E1]
    exitBtn: "結束休行", // [E3]
    codexBtn: "查看圖鑑", // [E4]
    pauseTitle: "休息一下", // [P1]
    resumeBtn: "繼續休行", // [P2]
    settingsLabel: "設定", // [S3] 滑鼠停留時的提示文字
    pauseLabel: "暫停", // [S4]
    closedTitle: "辛苦了", // [C1] 視窗關不掉時的提示大字
    closedText: "可以關閉這個分頁，回去工作了", // [C2]
  };

  /* ---------- 每個遊戲各自的文字＋動畫 ----------
   來源：猴猴做畢製 › 文案 sheet
     ★ 每一段最前面的 id（candle、neck…）要和圖鑑裡的 id 一樣，過關紀錄才會對到圖鑑卡片
     title  [S7] ← 休行名稱（已定案）
     intro  [S2] ← 遊戲concept說明
     steps  [S6] ← 遊戲指引/動畫簡述（一行一步，會輪流顯示）
     howto  [S8] ← 遊戲方法說明（詳細）（一個字串＝一段）
                   ・換行只會換在標點符號後面（，。！？…），不會把幾個字單獨掉到下一行
                   ・想自己決定在哪換行：在那個位置打 \n
     cam    [S9] ← 開啟鏡頭/需要感應
     endLine[E2] ← 關卡完成結語（SETTINGS.showEndLine 打開才會顯示）
     visual [S5] ← 解說動畫：
                   ・放圖片/GIF/影片：填路徑，例如 'img/candle.gif'、'img/candle.mp4'、'img/candle.svg'
                   ・直接貼 <svg>…</svg> 或任何 HTML 也可以
                   ・留空 '' 會顯示預設的呼吸圓圈
     stepTimes   ← （選填）每一步停留幾毫秒，例如 [2500, 3000, 2000]，要配合動畫節奏時用
*/
  var GAMES = {
    candle: {
      // 吹蠟燭
      title: "不費吹燭之力",
      intro: "忙起來常常忘了好好呼吸。這關帶你慢慢吐氣，把心靜下來。",
      steps: ["當蠟燭在螢幕中出現時", "嘴巴呈現 O 型並吹氣", "蠟燭就會熄滅"],
      howto: [
        "蠟燭會一根一根亮起。看到蠟燭亮起來之後，嘴巴呈現 O 型並對著它吹氣。",
        "火光就會慢慢變淡，蠟燭就會被吹熄滅！",
        "每一根蠟燭熄了之後，等下一根亮起來再吹。三關都完成，就算休行成功。",
      ],
      cam: "請按「允許」開啟鏡頭和麥克風",
      endLine: "蠟燭都吹熄了，你的心也有靜下來了嗎？",
      visual: "",
    },

    neck: {
      // 夾脖子打電話
      title: "夾耳恭聽",
      intro: "你是不是覺得脖子時常很僵硬？這關帶你把脖子好好舒展開來。",
      steps: [
        "抽選物件後，他會隨機出現在畫面中你的左或右肩上",
        "把頭歪向物件出現的那側肩膀",
        "耳朵靠近肩膀，進到粉紅區就停住，即為成功夾住了物件",
      ],
      howto: [
        "物件會隨機出現在左肩或右肩。把頭往物件那邊歪，耳朵慢慢靠近肩膀。",
        "肩膀放鬆不要聳起來，量尺到粉紅區就停住。",
        "撐住就會觸發那物件的反應！三關都完成，就算休行成功。",
      ],
      cam: "請按「允許」開啟鏡頭",
      endLine: "電話都接完了，你的脖子有沒有鬆一點了？",
      visual: "",
    },

    ear: {
      // 佛祖捏耳朵
      title: "摸耳莊園",
      intro: "捏捏耳垂幫助血液循環吧！",
      steps: [
        "佛祖揪住你的耳朵啦！",
        "用食指和拇指捏住對應的耳垂",
        "維持 5 秒就是完成一次休行",
      ],
      howto: [
        "佛祖會隨機揪起你的左耳、右耳或雙耳。",
        "你就要捏住對應邊的耳垂。用食指和拇指輕輕捏住往外拉，維持 5 秒就完成一次。",
        "跟不上佛祖的節奏，耳朵就會繼續被揪喔！三關都完成，就算休行成功。",
      ],
      cam: "請按「允許」開啟鏡頭",
      endLine: "耳根清淨了，頭腦有沒有清醒一點？",
      visual: "",
    },

    cat: {
      // 招財喵
      title: "喵手回春",
      intro:
        "滑鼠用一整天，手腕又痠又僵。讓我們跟著招財貓敲敲財運門，活動手腕，順便把財運敲進來。",
      steps: [
        "招財貓示範揮手節奏",
        "照著節奏敲畫面上的門",
        "敲對了，財運進門！",
      ],
      howto: [
        "招財貓會先揮手示範一段節奏，",
        "輪到你的時候，用手腕照著同樣的節奏敲畫面上的門。",
        "依照指示可能會要換手敲！三關都完成，就算休行成功。",
      ],
      cam: "請按「允許」開啟鏡頭",
      endLine: "財運都敲進門了！手腕有沒有輕鬆一點？ありがとう～",
      visual: "",
    },

    face: {
      // 壓死蚊子（點穴）
      title: "比一壓壓",
      intro:
        "這關蚊子會停在你臉上的穴位，你必須要眼明手快地點下去，擰死蚊子，也順便幫臉按摩一下。",
      steps: [
        "蚊子會飛到你臉上的穴位",
        "用食指點住蚊子停的地方",
        "按住 5 秒，點穴除害！",
      ],
      howto: [
        "臉對準在鏡頭內，蚊子將會隨機停留在臉上的穴位上。",
        "蚊子在臉上停下來的時候，就要快速用食指點一下那個位置。",
        "按住5秒，蚊子就會被壓死！但太慢的話蚊子就會又飛走了⋯",
      ],
      cam: "請按「允許」開啟鏡頭",
      endLine: "", // 文案 sheet 還沒寫
      visual: "",
    },

    muyu: {
      // 敲木魚
      title: "我敲棒",
      intro:
        "打字、滑手機一整天，手指和手腕都很緊繃。讓我們跟著節奏敲木魚，活動一下手指及手腕，順便累積功德。",
      steps: [
        "拿起手邊的筆或筷子",
        "跟著節奏對準畫面中的木魚敲下去",
        "敲中就功德 +1！",
      ],
      howto: [
        "拿起桌上任何棒狀的東西（筆、筷子都可以），對著畫面隔空敲木魚。",
        "跟著音樂節奏敲，木魚有時會跑到左邊、有時會跑到右邊。",
        "要敲在範圍內才算數！三關都完成，就算休行成功。",
      ],
      cam: "請按「允許」開啟鏡頭",
      endLine: "功德圓滿！你的手指有沒有輕鬆一點？",
      visual: "",
    },

    lotus: {
      // 拈花吹氣
      title: "拈花吹草",
      intro:
        "生活忙亂，心也跟著浮躁。這關學佛祖擺出蓮花手，輕輕吹一口氣，找回心平氣和。",
      steps: [
        "手擺出蓮花手，拿起耳機",
        "對著耳機隨著節拍輕輕吹氣",
        "花會慢慢綻放",
      ],
      howto: [
        "手擺出蓮花手，拿起耳機放到嘴巴前面。",
        "跟著畫面輕輕吹氣，花會慢慢綻放。",
        "吹太用力，花瓣會被吹散喔！三關都完成，就算休行成功。",
      ],
      cam: "請按「允許」開啟鏡頭和麥克風",
      endLine: "花開了，你的呼吸也開了嗎？",
      visual: "",
    },
    qigong: {
      // 氣功  ★ 文案待定
      title: "練5功",
      intro: "（文案待定）",
      steps: ["（文案待定）"],
      howto: ["（文案待定）"],
      cam: "請按「允許」開啟鏡頭",
      endLine: "",
      visual: "",
    },

    eye: {
      // 眼球移動  ★ 文案待定
      title: "眉來眼去",
      intro: [
        "一直盯著螢幕，眼球肌肉群應該很緊繃吧？",
        "拿起望遠鏡看看星空，讓眼睛轉一轉、放鬆一下！",
      ],
      steps: ["坐正面對畫面", "先對焦：頭不動，看著亮起來的光點", "轉動眼睛，用望遠鏡找出所有星星"],
      howto: [
        "抬頭看星星是一件很放鬆的事，",
        "先對焦，讓望遠鏡跟上你的視線，",
        "再轉動眼睛找出夜空裡的星星，看看它們會連成什麼星座！",
      ],
      cam: "請按「允許」開啟鏡頭",
      endLine: "",
      visual: "",
    },

    beads: {
      // 盤佛珠  ★ 文案待定
      title: "盤珠格格",
      intro: "（文案待定）",
      steps: ["（文案待定）"],
      howto: ["（文案待定）"],
      cam: "請按「允許」開啟鏡頭",
      endLine: "",
      visual: "",
    },

    twist: {
      // 上身閃身步  ★ 文案待定
      title: "閃身步",
      intro: "一直坐著身體僵硬，上半身轉一轉來放鬆伸展一下吧！",
      steps: ["坐正面對畫面", "把肩膀一側往後轉來躲避上面垂吊下來的藤蔓！"],
      howto: [
        "要穿過一個秘徑！",
        "前進的時候，兩旁會一直伸出樹枝，",
        "把肩膀一側往後，做出一個上半身轉體的動作來躲避一旁的障礙物。",
        "看到最後的佛猴就算休行成功。",
      ],
      cam: "請按「允許」開啟鏡頭",
      endLine: "",
      visual: "",
    },

    shrug: {
      // 聳肩  ★ 文案待定
      title: "不要碰我肩膀",
      intro: "（文案待定）",
      steps: ["（文案待定）"],
      howto: ["（文案待定）"],
      cam: "請按「允許」開啟鏡頭",
      endLine: "",
      visual: "",
    },

    /* 要新增遊戲：複製上面任何一段，改 id 和文字就可以 */
  };

  /* ---------- 設定 ---------- */
  var SETTINGS = {
    stepInterval: 2800, // [S6] 逐步指令每一步停留幾毫秒（遊戲沒填 stepTimes 時用這個）
    hideIntroDuringGame: true, // [S2] 遊戲進行中是否隱藏前言說明（logo 和按鈕會留著）
    showEndLine: false, // [E2] 結束畫面要不要在「休行成功」下面顯示關卡完成結語

    // 結束畫面節奏（毫秒，從呼叫 complete() 開始算）
    endTitleDelay: 450, // [E1] 大字出現
    endButtonsDelay: 950, // [E3][E4] 按鈕出現

    // 按鈕預設行為（init 時傳 onExit / onCodex 會覆蓋）
    exitUrl: "", // [E3] 留空＝直接關閉休行視窗，回到原本的工作；想改成跳回某一頁就填網址
    codexUrl: "../collection/index.html", // [E4] 圖鑑頁的位置（從遊戲的 html 算起）
    codexFade: 600, // [E4] 打開／關閉圖鑑的淡入淡出時間（毫秒）
    recordKey: "xiuxing.codex", // 過關紀錄存在瀏覽器裡的名字，要和圖鑑一樣（不用改）

    // 網點漣漪背景（grainRipple.js 的設定，可填的項目見那個檔案最上面）
    grain: {
      accent: "#C9B8F0", // 亮起來的顆粒顏色（馬卡龍色）
      strength: 1, // 整體亮度：0.5 更隱性、1.5 更明顯
    },
    startWaveEvery: 0, // 開始畫面每隔幾毫秒從動畫位置自動發一圈漣漪；0＝不自動（只有滑鼠/點擊才有）
    startWaveOrigin: [0.27, 0.5], // 自動漣漪的位置（畫面寬、高的比例）
  };

  // 按鈕預設行為（init 時傳 onExit / onCodex 會覆蓋）
  Object.assign(SETTINGS, {
    exitUrl: '',
    codexUrl: 'collection.html',
    codexFade: 600,
    recordKey: 'xiuxing.codex',
    grain: { accent: '#C9B8F0', strength: 1 },
    startWaveEvery: 0
  });

  /* ── 小圖示（可以換成自己的 svg） ── */
  var ICONS = {
    // [S3] 設定：膠囊＋圓點＋細引導圓
    settings:
      '<svg viewBox="0 0 52 52" fill="none" stroke="currentColor">' +
      '<circle cx="26" cy="26" r="24" stroke-width=".6" opacity=".35"/>' +
      '<rect x="9" y="18" width="34" height="16" rx="8" stroke-width="1.6"/>' +
      '<circle cx="34.5" cy="26" r="5" fill="currentColor" stroke="none"/>' +
      '<circle cx="34.5" cy="26" r="9.5" stroke-width=".6" opacity=".45"/>' +
      "</svg>",
    // [S4] 暫停／繼續
    pause:
      '<svg viewBox="0 0 52 52" fill="none" stroke="currentColor">' +
      '<circle cx="26" cy="26" r="24" stroke-width=".6" opacity=".35"/>' +
      '<circle cx="26" cy="26" r="17" stroke-width="1.6"/>' +
      '<g class="xf-ico-pause" stroke-width="2.2" stroke-linecap="round"><path d="M22 20v12M30 20v12"/></g>' +
      '<path class="xf-ico-play" d="M22.5 19.5l10 6.5-10 6.5z" fill="currentColor" stroke="none"/>' +
      "</svg>",
  };

  /* ╔═══════════════════════════════════════════════════════════════╗
   ║  ✎ 文字編輯區 結束 —— 以下不用改                              ║
   ╚═══════════════════════════════════════════════════════════════╝ */

  var opts = {},
    game = null,
    gameId = "",
    state = "start",
    paused = false;
  var els = {},
    stepTimer = null,
    stepIndex = 0,
    stepManual = false;

function h(tag, cls, html) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
/* 把句子切成「到標點為止」的小段，換行只會發生在小段之間 */
var PUNCT = '，。！？；：、…⋯,.!?;:';
function phrases(text) {
  return String(text).split('\n').map(function (line) {
    var out = [], buf = '', depth = 0;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i]; buf += ch;
      if ('（「『(《'.indexOf(ch) >= 0) depth++;
      if ('）」』)》'.indexOf(ch) >= 0 && depth > 0) depth--;
      var next = line[i + 1] || '';
      if (depth === 0 && PUNCT.indexOf(ch) >= 0 && PUNCT.indexOf(next) < 0 && '）」』)》'.indexOf(next) < 0) { out.push(buf); buf = ''; }
    }
    if (buf) out.push(buf);
    return out.map(function (p) { return '<span class="xf-ph">' + esc(p) + '</span>'; }).join('');
  }).join('<br>');
}
function setState(s) {
  state = s;
  document.body.classList.remove('xf-state-start', 'xf-state-play', 'xf-state-end');
  document.body.classList.add('xf-state-' + s);
  if (els.header) els.header.querySelectorAll('.xf-icon-btn').forEach(function (b) { b.disabled = (s === 'end'); });
  var gp = document.getElementById('pauseToggle');
  if (gp && window.GameLayout) gp.disabled = (s !== 'play');
}
function call(fn) { if (typeof fn === 'function') { try { fn(); } catch (e) { console.error(e); } } }

/* ---------- 解說動畫 ---------- */
function visualHTML(v) {
  if (!v) return '<div class="xf-placeholder"><span>動畫放這裡</span></div>';
  if (/^\s*</.test(v)) return v;
  if (/\.(mp4|webm|mov)$/i.test(v)) return '<video src="' + esc(v) + '" autoplay muted loop playsinline></video>';
  return '<img src="' + esc(v) + '" alt="">';
}

/* ---------- 建立畫面 ---------- */
function build() {
  var body = document.body;
  body.classList.add('xf-ready', 'xf-root');
  if (SETTINGS.hideIntroDuringGame) body.classList.add('xf-hide-intro');
  var g = document.getElementById('xf-game');
  if (!g) {
    g = h('div'); g.id = 'xf-game';
    Array.prototype.slice.call(body.childNodes).forEach(function (n) {
      if (n.nodeType === 1 && n.tagName === 'SCRIPT') return;
      if (n.nodeType === 1 && n.matches('.gameHeader, .gameMain, dialog, .bc')) return;
      g.appendChild(n);
    });
    body.insertBefore(g, body.firstChild);
  }
  els.game = g;
  els.dim = h('div', 'xf-dim');
  els.bg = h('div', 'xf-bg');
  if (opts.screens) body.classList.add('xf-authored');
  els.header = h('header', 'xf-header');
  els.header.innerHTML =
    '<h1 class="xf-logo">' + (TEXT.logoImg ? '<img src="' + esc(TEXT.logoImg) + '" alt="' + esc(TEXT.logo) + '">' : esc(TEXT.logo)) + '</h1>' +
    '<p class="xf-intro">' + phrases(game.intro || '') + '</p>' +
    '<div class="xf-tools">' +
      '<button class="xf-icon-btn xf-settings" title="' + esc(TEXT.settingsLabel) + '" aria-label="' + esc(TEXT.settingsLabel) + '">' + ICONS.settings + '</button>' +
      '<button class="xf-icon-btn xf-pause" title="' + esc(TEXT.pauseLabel) + '" aria-label="' + esc(TEXT.pauseLabel) + '">' + ICONS.pause + '</button>' +
    '</div>';
  els.start = h('section', 'xf-start');
  els.start.innerHTML =
    '<div class="xf-left">' +
      '<div class="xf-visual">' + visualHTML(typeof game.visual === 'string' ? game.visual : '') + '</div>' +
      '<div class="xf-step"><span class="xf-step-num"></span><span class="xf-step-text"></span></div>' +
      '<div class="xf-step-dots">' + (game.steps || []).map(function (_, index) {
        var label = game.stepLabels?.[index];
        return label ? '<button type="button" aria-label="' + esc(label) + '"></button>' : '<i></i>';
      }).join('') + '</div>' +
    '</div>' +
    '<div class="xf-right">' +
      '<h2 class="xf-title">' + esc(game.title || '') + '</h2>' +
      '<div class="xf-howto">' + (game.howto || []).map(function (p) { return '<p>' + phrases(p) + '</p>'; }).join('') + '</div>' +
      '<p class="xf-cam"' + (opts.screens ? ' id="gameIntroStatus" role="status"' : '') + '>' + esc(game.cam || '') + '</p>' +
      '<button class="xf-btn xf-go" type="button"' + (opts.screens ? ' id="start"' : '') + '>' + esc(game.startLabel || TEXT.startBtn) + '</button>' +
    '</div>';
  if (game.visual instanceof HTMLElement) {
    game.visual.hidden = false;
    els.start.querySelector('.xf-visual').replaceChildren(game.visual);
  }
  if (opts.screens) {
    els.end = opts.screens.end;
    body.append(els.dim, els.bg, els.start, els.header);
    els.start.querySelector('.xf-go').addEventListener('click', start);
    els.start.querySelectorAll('.xf-step-dots button').forEach(function (button, index) {
      button.addEventListener('click', function () { showStep(index, true); runSteps(); });
    });
    return;
  }
  els.end = h('section', 'xf-end');
  els.end.innerHTML =
    '<h2 class="xf-end-title">' + esc(TEXT.endTitle) + '</h2>' +
    (SETTINGS.showEndLine && game.endLine ? '<p class="xf-end-line">' + phrases(game.endLine) + '</p>' : '') +
    '<div class="xf-end-btns">' +
      '<button class="xf-btn xf-exit">' + esc(TEXT.exitBtn) + '</button>' +
      '<button class="xf-btn xf-codex">' + esc(TEXT.codexBtn) + '</button>' +
    '</div>';
  els.pausebox = h('section', 'xf-pausebox');
  els.pausebox.innerHTML = '<h2>' + esc(TEXT.pauseTitle) + '</h2><button class="xf-btn xf-resume">' + esc(TEXT.resumeBtn) + '</button>';
  els.closed = h('section', 'xf-closedbox');
  els.closed.innerHTML = '<h2>' + esc(TEXT.closedTitle) + '</h2><p>' + esc(TEXT.closedText) + '</p>';
  [els.dim, els.bg, els.start, els.end, els.header, els.pausebox, els.closed].forEach(function (e) { body.appendChild(e); });
  els.start.querySelector('.xf-go').addEventListener('click', start);
  els.end.querySelector('.xf-exit').addEventListener('click', exit);
  els.end.querySelector('.xf-codex').addEventListener('click', codex);
  els.header.querySelector('.xf-pause').addEventListener('click', function () { paused ? resume() : pause(); });
  els.pausebox.querySelector('.xf-resume').addEventListener('click', function () { resume(); });
  els.header.querySelector('.xf-settings').addEventListener('click', function () {
    if (opts.onSettings) call(opts.onSettings);
    else window.dispatchEvent(new CustomEvent('xiuxing:settings'));
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && codexOpen) return closeCodex();
    if (e.key === 'Escape' && state === 'play' && window.GameLayout) {
      if (!document.querySelector('dialog[open]')) {
        e.preventDefault();
        document.getElementById('pauseToggle').click();
      }
    }
  });
}

  /* ---------- 解說動畫 ---------- */
  function visualHTML(v) {
    if (!v) return '<div class="xf-placeholder"><span>動畫放這裡</span></div>';
    if (/^\s*</.test(v)) return v;
    if (/\.(mp4|webm|mov)$/i.test(v))
      return (
        '<video src="' + esc(v) + '" autoplay muted loop playsinline></video>'
      );
    return '<img src="' + esc(v) + '" alt="">';
  }

  /* ---------- 建立畫面 ---------- */
  function build() {
    var body = document.body;
    body.classList.add("xf-ready", "xf-root");
    if (SETTINGS.hideIntroDuringGame) body.classList.add("xf-hide-intro");

    // 遊戲容器：頁面裡有 #xf-game 就用；沒有就把原本內容包進去
    var g = document.getElementById("xf-game");
    if (!g) {
      g = h("div");
      g.id = "xf-game";
      Array.prototype.slice.call(body.childNodes).forEach(function (n) {
        if (n.nodeType === 1 && n.tagName === "SCRIPT") return;
        if (n.nodeType === 1 && n.matches(".gameHeader, .gameMain, dialog, .bc"))
          return; // 共同規範 gameLayout 的頁首、進度列、視窗，以及呼吸游標（.bc）留在外面
        g.appendChild(n);
      });
      body.insertBefore(g, body.firstChild);
    }
    els.game = g;

    els.dim = h("div", "xf-dim");
    els.bg = h("div", "xf-bg");

    // 頂部列
    els.header = h("header", "xf-header");
    els.header.innerHTML =
      '<h1 class="xf-logo">' +
      (TEXT.logoImg
        ? '<img src="' + esc(TEXT.logoImg) + '" alt="' + esc(TEXT.logo) + '">'
        : esc(TEXT.logo)) +
      "</h1>" + // [S1]
      '<p class="xf-intro">' +
      phrases(game.intro || "") +
      "</p>" + // [S2]
      '<div class="xf-tools">' +
      '<button class="xf-icon-btn xf-settings" title="' +
      esc(TEXT.settingsLabel) +
      '" aria-label="' +
      esc(TEXT.settingsLabel) +
      '">' +
      ICONS.settings +
      "</button>" + // [S3]
      '<button class="xf-icon-btn xf-pause" title="' +
      esc(TEXT.pauseLabel) +
      '" aria-label="' +
      esc(TEXT.pauseLabel) +
      '">' +
      ICONS.pause +
      "</button>" + // [S4]
      "</div>";

    // 開始畫面
    els.start = h("section", "xf-start");
    els.start.innerHTML =
      '<div class="xf-left">' +
      '<div class="xf-visual">' +
      visualHTML(game.visual) +
      "</div>" + // [S5]
      '<div class="xf-step"><span class="xf-step-num"></span><span class="xf-step-text"></span></div>' + // [S6]
      '<div class="xf-step-dots">' +
      (game.steps || [])
        .map(function () {
          return "<i></i>";
        })
        .join("") +
      "</div>" +
      "</div>" +
      '<div class="xf-right">' +
      '<h2 class="xf-title">' +
      esc(game.title || "") +
      "</h2>" + // [S7]
      '<div class="xf-howto">' +
      (game.howto || [])
        .map(function (p) {
          return "<p>" + phrases(p) + "</p>";
        })
        .join("") +
      "</div>" + // [S8]
      '<p class="xf-cam">' +
      esc(game.cam || "") +
      "</p>" + // [S9]
      '<button class="xf-btn xf-go">' +
      esc(TEXT.startBtn) +
      "</button>" + // [S10]
      "</div>";

    // 結束畫面
    els.end = h("section", "xf-end");
    els.end.innerHTML =
      '<h2 class="xf-end-title">' +
      esc(TEXT.endTitle) +
      "</h2>" + // [E1]
      (SETTINGS.showEndLine && game.endLine
        ? '<p class="xf-end-line">' + phrases(game.endLine) + "</p>"
        : "") + // [E2]
      '<div class="xf-end-btns">' +
      '<button class="xf-btn xf-exit">' +
      esc(TEXT.exitBtn) +
      "</button>" + // [E3]
      '<button class="xf-btn xf-codex">' +
      esc(TEXT.codexBtn) +
      "</button>" + // [E4]
      "</div>";

    // 暫停畫面
    els.pausebox = h("section", "xf-pausebox");
    els.pausebox.innerHTML =
      "<h2>" +
      esc(TEXT.pauseTitle) +
      "</h2>" + // [P1]
      '<button class="xf-btn xf-resume">' +
      esc(TEXT.resumeBtn) +
      "</button>"; // [P2]

    els.closed = h("section", "xf-closedbox");
    els.closed.innerHTML =
      "<h2>" +
      esc(TEXT.closedTitle) +
      "</h2><p>" +
      esc(TEXT.closedText) +
      "</p>"; // [C1][C2]

    [
      els.dim,
      els.bg,
      els.start,
      els.end,
      els.header,
      els.pausebox,
      els.closed,
    ].forEach(function (e) {
      body.appendChild(e);
    });

    // 事件
    els.start.querySelector(".xf-go").addEventListener("click", start);
    els.end.querySelector(".xf-exit").addEventListener("click", exit);
    els.end.querySelector(".xf-codex").addEventListener("click", codex);
    els.header
      .querySelector(".xf-pause")
      .addEventListener("click", function () {
        paused ? resume() : pause();
      });
    els.pausebox
      .querySelector(".xf-resume")
      .addEventListener("click", function () {
        resume();
      }); // 不能直接傳 resume：點擊事件會被當成 silent，遊戲就不會收到「繼續」
    els.header
      .querySelector(".xf-settings")
      .addEventListener("click", function () {
        if (opts.onSettings) call(opts.onSettings);
        else window.dispatchEvent(new CustomEvent("xiuxing:settings"));
      });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && codexOpen) return closeCodex();
      if (e.key === "Escape" && state === "play" && window.GameLayout) {
        // 有 gameLayout 時，Esc 等於按它的暫停鈕（視窗開著時 Esc 由視窗自己關閉）
        if (!document.querySelector("dialog[open]")) {
          e.preventDefault(); // 不然同一下 Esc 會把剛打開的視窗又關掉
          document.getElementById("pauseToggle").click();
        }
        return;
      }
      if (e.key === "Escape" && state === "play") paused ? resume() : pause();
    });
  }

  /* ---------- 逐步指令輪播 [S6] ---------- */
  function showStep(i, instant) {
    var steps = game.steps || [];
    if (!steps.length) return;
    stepIndex = (i + steps.length) % steps.length;
    var box = els.start.querySelector(".xf-step");
    var dots = els.start.querySelectorAll(".xf-step-dots i");
    var apply = function () {
      box.querySelector(".xf-step-num").textContent =
        steps.length > 1 ? stepIndex + 1 : "";
      box.querySelector(".xf-step-num").style.display =
        steps.length > 1 ? "" : "none";
      box.querySelector(".xf-step-text").textContent = steps[stepIndex];
      for (var k = 0; k < dots.length; k++)
        dots[k].classList.toggle("on", k === stepIndex);
      box.classList.remove("is-out");
    };
    if (instant) {
      apply();
      return;
    }
    box.classList.add("is-out");
    setTimeout(apply, 380);
  }
  function runSteps() {
    clearTimeout(stepTimer);
    if (stepManual || state !== "start") return;
    var t =
      (game.stepTimes && game.stepTimes[stepIndex]) || SETTINGS.stepInterval;
    stepTimer = setTimeout(function () {
      showStep(stepIndex + 1);
      runSteps();
    }, t);
  }

  var waveTimer = null;
  function startWaves() {
    clearInterval(waveTimer);
    waveTimer = setInterval(function () {
      if (state !== "start") return clearInterval(waveTimer);
      ripple.wave(
        SETTINGS.startWaveOrigin[0],
        SETTINGS.startWaveOrigin[1],
        0.7,
      );
    }, SETTINGS.startWaveEvery);
  }

  /* ---------- 流程 ---------- */
  function start() {
    if (state !== "start") return;
    clearTimeout(stepTimer);
    setState("play"); // 說明畫面＋漣漪淡出、遊戲淡入（css transition）
    call(opts.onStart); // 在點擊當下就呼叫，鏡頭/麥克風權限才會順利跳出
    setTimeout(function () {
      if (state === "play") ripple.stop();
    }, 1200);
  }

  function complete() {
    if (state === "end") return;
    if (paused) resume(true);
    setState("end");
    if (window.GameLayout) GameLayout.complete(); // 共同規範的進度列填滿
    record();
    preloadCodex();
    ripple.start();
    setTimeout(function () {
      ripple.wave(0.5, 0.42, 1);
    }, SETTINGS.endTitleDelay); // 「休行成功」出現時從中間擴散一圈
    var b = document.body;
    setTimeout(function () {
      b.classList.add("xf-end-show-title");
    }, SETTINGS.endTitleDelay);
    setTimeout(function () {
      b.classList.add("xf-end-show-btns");
    }, SETTINGS.endButtonsDelay);
    call(opts.onComplete);
  }

  function pause() {
    if (state !== "play" || paused) return;
    paused = true;
    document.body.classList.add("xf-paused");
    call(opts.onPause);
  }
  function resume(silent) {
    if (!paused) return;
    paused = false;
    document.body.classList.remove("xf-paused");
    if (!silent) call(opts.onResume);
  }

  function exit() {
    if (opts.onExit) return call(opts.onExit);
    if (SETTINGS.exitUrl) {
      location.href = SETTINGS.exitUrl;
      return;
    }
    window.close();
    // 瀏覽器只允許關閉「用程式開出來的視窗」，關不掉時改顯示提示
    setTimeout(function () {
      if (window.closed) return;
      document.body.classList.add("xf-closed");
    }, 250);
  }
  /* ---------- 過關紀錄（和圖鑑共用） ---------- */
  function record() {
    try {
      var k = SETTINGS.recordKey,
        rec = JSON.parse(localStorage.getItem(k) || "{}") || {},
        t = Date.now();
      var r = rec[gameId] || { count: 0, first: t };
      r.count = (r.count || 0) + 1;
      r.last = t;
      rec[gameId] = r;
      localStorage.setItem(k, JSON.stringify(rec));
    } catch (e) {}
  }

  /* ---------- 圖鑑（在同一個視窗裡淡入淡出） [E4] ---------- */
  var codexBox = null,
    codexFrame = null,
    codexReady = false,
    codexOpen = false;
  function preloadCodex() {
    if (codexBox || !SETTINGS.codexUrl || opts.onCodex) return;
    codexBox = h("div", "xf-codexbox");
    codexBox.style.setProperty("--xf-codex-fade", SETTINGS.codexFade + "ms");
    codexFrame = h("iframe");
    codexFrame.title = TEXT.codexBtn;
    codexFrame.addEventListener("load", function () {
      codexReady = true;
      if (codexOpen) codexBox.classList.add("is-ready");
    });
    codexFrame.src = SETTINGS.codexUrl; // 先在背後載好，按下去就能馬上淡入
    codexBox.appendChild(codexFrame);
    document.body.appendChild(codexBox);
  }
  function codex() {
    if (opts.onCodex) return call(opts.onCodex);
    if (!SETTINGS.codexUrl) return;
    preloadCodex();
    codexOpen = true;
    document.body.classList.add("xf-codex-open"); // 結束畫面淡出（變黑）
    setTimeout(function () {
      // 再讓圖鑑淡入
      if (codexOpen && codexReady) codexBox.classList.add("is-ready");
    }, SETTINGS.codexFade);
  }
  function closeCodex() {
    if (!codexOpen) return;
    codexOpen = false;
    codexBox.classList.remove("is-ready"); // 圖鑑淡出
    setTimeout(function () {
      document.body.classList.remove("xf-codex-open");
    }, SETTINGS.codexFade); // 結束畫面淡回來
  }
  // 圖鑑右上角的「關閉」會送這個訊息過來
  window.addEventListener("message", function (e) {
    if (e.data && e.data.type === "xiuxing:closeCodex") closeCodex();
  });

/* ---------- 逐步指令輪播 [S6] ---------- */
function showStep(i, instant) {
  var steps = game.steps || [];
  if (!steps.length) return;
  stepIndex = (i + steps.length) % steps.length;
  var box = els.start.querySelector('.xf-step');
  var dots = els.start.querySelectorAll('.xf-step-dots > *');
  var apply = function () {
    box.querySelector('.xf-step-num').textContent = steps.length > 1 ? (stepIndex + 1) : '';
    box.querySelector('.xf-step-num').style.display = steps.length > 1 ? '' : 'none';
    box.querySelector('.xf-step-text').textContent = steps[stepIndex];
    for (var k = 0; k < dots.length; k++) {
      dots[k].classList.toggle('on', k === stepIndex);
      if (dots[k].tagName === 'BUTTON') {
        if (k === stepIndex) dots[k].setAttribute('aria-current', 'step');
        else dots[k].removeAttribute('aria-current');
      }
    }
    if (opts.onStep) opts.onStep(stepIndex);
    box.classList.remove('is-out');
  };
  if (instant) { apply(); return; }
  box.classList.add('is-out');
  setTimeout(apply, 380);
}
function runSteps() {
  clearTimeout(stepTimer);
  if (stepManual || paused || state !== 'start' || !game.steps?.length) return;
  var t = (game.stepTimes && game.stepTimes[stepIndex]) || SETTINGS.stepInterval;
  stepTimer = setTimeout(function () { showStep(stepIndex + 1); runSteps(); }, t);
}

var waveTimer = null;
function startWaves() {
  clearInterval(waveTimer);
  waveTimer = setInterval(function () {
    if (state !== 'start') return clearInterval(waveTimer);
    ripple.wave(SETTINGS.startWaveOrigin[0], SETTINGS.startWaveOrigin[1], 0.7);
  }, SETTINGS.startWaveEvery);
}

/* ---------- 流程 ---------- */
function start() {
  if (state !== 'start') return;
  if (opts.screens) { call(opts.onStart); return; }
  enterPlay();
  call(opts.onStart);
}

var playTimer, endTitleTimer, endButtonsTimer;
function enterPlay() {
  clearTimeout(stepTimer);
  clearTimeout(playTimer);
  clearTimeout(endTitleTimer);
  clearTimeout(endButtonsTimer);
  document.body.classList.remove('xf-end-show-title', 'xf-end-show-btns');
  if (opts.screens) { els.start.inert = true; els.end.inert = true; }
  setState('play');
  playTimer = setTimeout(function () { if (state === 'play') ripple.stop(); }, 1200);
}
function showStart() {
  clearTimeout(playTimer);
  clearTimeout(endTitleTimer);
  clearTimeout(endButtonsTimer);
  document.body.classList.remove('xf-end-show-title', 'xf-end-show-btns');
  els.start.inert = false;
  els.end.inert = true;
  setState('start');
  showStep(0, true);
  runSteps();
  ripple.start();
}
function complete() {
  if (state === 'end') return;
  if (paused) resume(true);
  setState('end');
  if (opts.screens) els.end.inert = false;
  else {
    if (window.GameLayout) GameLayout.complete();
    record();
    preloadCodex();
  }
  ripple.start();
  var b = document.body;
  endTitleTimer = setTimeout(function () { ripple.wave(0.5, 0.42, 1); b.classList.add('xf-end-show-title'); }, SETTINGS.endTitleDelay);
  endButtonsTimer = setTimeout(function () {
    b.classList.add('xf-end-show-btns');
    if (opts.screens) els.end.querySelector('.xf-btn')?.focus();
  }, SETTINGS.endButtonsDelay);
  call(opts.onComplete);
}
function pause() {
  if ((!opts.screens && state !== 'play') || paused) return;
  paused = true; document.body.classList.add('xf-paused');
  if (opts.screens) clearTimeout(stepTimer);
  call(opts.onPause);
}
function resume(silent) {
  if (!paused) return;
  paused = false; document.body.classList.remove('xf-paused');
  if (!silent) call(opts.onResume);
  if (opts.screens) runSteps();
}
function exit() {
  if (opts.onExit) return call(opts.onExit);
  if (SETTINGS.exitUrl) { location.href = SETTINGS.exitUrl; return; }
  window.close();
  setTimeout(function () { if (window.closed) return; document.body.classList.add('xf-closed'); }, 250);
}
/* ---------- 過關紀錄（和圖鑑共用） ---------- */
function record() {
  try {
    var k = SETTINGS.recordKey, rec = JSON.parse(localStorage.getItem(k) || '{}') || {}, t = Date.now();
    var r = rec[gameId] || { count: 0, first: t };
    r.count = (r.count || 0) + 1; r.last = t;
    rec[gameId] = r;
    localStorage.setItem(k, JSON.stringify(rec));
  } catch (e) {}
}
/* ---------- 圖鑑（在同一個視窗裡淡入淡出） [E4] ---------- */
var codexBox = null, codexFrame = null, codexReady = false, codexOpen = false;
function preloadCodex() {
  if (codexBox || !SETTINGS.codexUrl || opts.onCodex) return;
  codexBox = h('div', 'xf-codexbox');
  codexBox.style.setProperty('--xf-codex-fade', SETTINGS.codexFade + 'ms');
  codexFrame = h('iframe');
  codexFrame.title = TEXT.codexBtn;
  codexFrame.addEventListener('load', function () { codexReady = true; if (codexOpen) codexBox.classList.add('is-ready'); });
  codexFrame.src = SETTINGS.codexUrl;
  codexBox.appendChild(codexFrame);
  document.body.appendChild(codexBox);
}
function codex() {
  if (opts.onCodex) return call(opts.onCodex);
  if (!SETTINGS.codexUrl) return;
  preloadCodex();
  codexOpen = true;
  document.body.classList.add('xf-codex-open');
  setTimeout(function () { if (codexOpen && codexReady) codexBox.classList.add('is-ready'); }, SETTINGS.codexFade);
}
function closeCodex() {
  if (!codexOpen) return;
  codexOpen = false;
  codexBox.classList.remove('is-ready');
  setTimeout(function () { document.body.classList.remove('xf-codex-open'); }, SETTINGS.codexFade);
}
window.addEventListener('message', function (e) { if (e.data && e.data.type === 'xiuxing:closeCodex') closeCodex(); });

/* ---------- 網點漣漪背景（使用 grainRipple.js） ---------- */
var ripple = {
  ok: function () { return !!window.GrainRipple; },
  init: function () {
    if (!this.ok()) { console.warn('[XiuxingFrame] 沒有載入 grainRipple.js，背景不會有漣漪'); return; }
    GrainRipple.init(Object.assign({}, SETTINGS.grain, { background: null, zIndex: 0 }));
    var cv = document.getElementById('grain-ripple');
    if (cv) els.bg.appendChild(cv);
  },
  start: function () { if (this.ok() && GrainRipple.start) GrainRipple.start(); },
  stop: function () { if (this.ok() && GrainRipple.stop) GrainRipple.stop(); },
  wave: function (fx, fy, s) { if (this.ok()) GrainRipple.wave(innerWidth * fx, innerHeight * fy, s); }
};

/* ---------- 接上共同規範 gameLayout（js/gameLayout.js） ---------- */
function bridgeGameLayout() {
  if (!window.GameLayout) return;
  document.addEventListener('game-layout:pause', pause);
  document.addEventListener('game-layout:resume', function () {
    if (opts.screens || state === 'play') resume();
    afterDialog();
  });
  document.addEventListener('game-layout:reset', function () {
    if (opts.screens) { paused = false; document.body.classList.remove('xf-paused'); call(opts.onReset); }
    else location.reload();
  });
}
function afterDialog() {
  setTimeout(function () {
    ripple.init();
    if (state === 'play') ripple.stop();
  }, 0);
}
/* ---------- 對外 API ---------- */
window.XiuxingFrame = {
  init: function (o) {
    opts = o || {};
    var id = opts.game || new URLSearchParams(location.search).get('game') || Object.keys(GAMES)[0];
    gameId = id;
    game = GAMES[id];
    if (!game) { console.warn('[XiuxingFrame] 找不到遊戲 id：' + id + '，可用的有：' + Object.keys(GAMES).join(', ')); game = GAMES[Object.keys(GAMES)[0]]; }
    if (opts.intro) game = opts.intro;
    var go = function () {
      build();
      setState('start');
      if (opts.screens) els.end.inert = true;
      showStep(0, true); runSteps();
      ripple.init();
      bridgeGameLayout();
      if (SETTINGS.startWaveEvery) startWaves();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  },
  enterPlay: enterPlay,
  showStart: showStart,
  complete: complete,
  openCodex: codex, closeCodex: closeCodex,
  pause: pause, resume: resume,
  setStep: function (i) { stepManual = true; clearTimeout(stepTimer); showStep(i); },
  get state() { return state; },
  get paused() { return paused; },
  get gameEl() { return els.game; },
  GAMES: GAMES, TEXT: TEXT, SETTINGS: SETTINGS
};

  /* ---------- 對外 API ---------- */
  window.XiuxingFrame = {
    /* init({ game, onStart, onComplete, onPause, onResume, onExit, onCodex, onSettings }) */
    init: function (o) {
      opts = o || {};
      var id =
        opts.game ||
        new URLSearchParams(location.search).get("game") ||
        Object.keys(GAMES)[0];
      gameId = id;
      game = GAMES[id];
      if (!game) {
        console.warn(
          "[XiuxingFrame] 找不到遊戲 id：" +
            id +
            "，可用的有：" +
            Object.keys(GAMES).join(", "),
        );
        game = GAMES[Object.keys(GAMES)[0]];
      }
      var go = function () {
        build();
        setState("start");
        showStep(0, true);
        runSteps();
        ripple.init();
        bridgeGameLayout();
        if (SETTINGS.startWaveEvery) startWaves();
      };
      if (document.readyState === "loading")
        document.addEventListener("DOMContentLoaded", go);
      else go();
    },
    complete: complete, // 過關時呼叫
    openCodex: codex,
    closeCodex: closeCodex,
    pause: pause,
    resume: resume,
    setStep: function (i) {
      stepManual = true;
      clearTimeout(stepTimer);
      showStep(i);
    }, // 想讓指令跟著動畫切換時用
    get state() {
      return state;
    }, // 'start' | 'play' | 'end'
    get paused() {
      return paused;
    },
    get gameEl() {
      return els.game;
    },
    GAMES: GAMES,
    TEXT: TEXT,
    SETTINGS: SETTINGS,
  };
})();
