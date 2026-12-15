/* ╔═══════════════════════════════════════════════════════╗
║                 ✎  文字編輯區（可以改）                  ║
╚═══════════════════════════════════════════════════════╝ */
   const TEXT = {
     tabCards: "圖鑑",
     tabAch: "成就",
     ipLabel: "IP 角色",
     ipHint: "（待繪）",
     lv: "等級",
     curTitle: "頭銜",
     toNext: "距離下一級",
     ringTip: "再休行",
     ringTip2: "次升級",
     noTitle: "還沒有頭銜",
     xpLeft: "距離下一級",
     sessions: "次休行",
     flowers: "張卡牌",
     all: "全部",
     hint: "左右滑動",
     lockName: "未開",
     view: "查看 →",
     locked: "尚未收集",
     achSub: "完成休行，就能拿到成就",
     got: "已獲得",
     notYet: "未獲得",
     artNote: "動作圖（待繪）",
     purpose: "此動作的目的",
     demo: "動作示範",
     howTo: "動作說明",
     animLabel: "動作動畫",
     animHint: "（待繪）",
     flipBack: "輕點卡片翻面",
     flipFront: "輕點翻回正面",
     parts: "用到",
     dose: "練到",
     done: "已休行",
     times: "次",
     start: "開始休行",
     tbd: "（文案待補）",
     gain: "修行收穫",
   };
   const LEVEL = {
     points: (s, c) => s + c * 2,
     steps: [0, 6, 16, 30, 50, 80],
     ranks: [
       "初來乍到",
       "見習休行者",
       "休行者",
       "熟練休行者",
       "休行達人",
       "休行宗師",
     ],
   };
   /* 字體
FONT_ZH：中文。FONT_NUM：數字和英文。
Adobe 的字（maxular、ttglobs、riquet、alightslab）要先加進你們的 Adobe Fonts 專案（kit ivn7ymw），
再確認 Adobe 給的 CSS 名稱，跟下面 FONTS_NUM 裡寫的一樣就會生效 */
   const FONT_ZH = "notosans"; // 'notosans' 思源黑體 | 'jinxuan' 金萱 | 'wenkai' 霞鶩文楷
   const FONT_NUM = "grotesk"; // 'grotesk' Space Grotesk | 'maxular' | 'ttglobs' | 'riquet' | 'alightslab' | 'faustina'
   const FONTS_ZH = {
     notosans: "'Noto Sans TC'",
     jinxuan: "'jf-jinxuan'",
     wenkai: "'LXGW WenKai TC'",
   };
   /* 等級圈的樣子：'halftone' 網點匯集圈（跟 loading 同一套）｜ 'dots' 一圈小點 */
   let RING_STYLE = "dots";
   let RING_MACARON = false; // true＝亮起來的那段用馬卡龍漸層，false＝白色
   const FONTS_NUM = {
     grotesk: "'Space Grotesk'",
     maxular: "'maxular'",
     ttglobs: "'tt-globs'",
     riquet: "'riquet'",
     alightslab: "'alight-slab'",
     faustina: "'faustina','Faustina'",
   };

   const CATEGORIES = [
     { id: "head", name: "頭部", color: "lav" },
     { id: "breath", name: "呼吸", color: "mint" },
     { id: "body", name: "身體", color: "pink" },
     { id: "hand", name: "手部", color: "butter" },
   ];
   /* 依「文案」表整理。name＝休行名稱（先用第一個），others＝其他候選，要換就把喜歡的搬到 name
title＝修行內容；parts＝伸展部位；keys＝關鍵字；gain＝增加能量值；purpose＝遊戲 concept 說明；steps＝遊戲指引
art：圖鑑顯示主圖、anim：教學動畫，填檔案路徑；留空先用睡蓮葉代替
artOpen：點開卡片後彈窗裡的圖（可另設 artOpenScale）；留空就沿用 art
game：卡片彈窗裡「開始休行」要打開的遊戲網址，例如 'neckStretch.html'
view：true＝不管有沒有玩過都可以點開看；false＝要玩過（收集到）才能點開 */
   const CARDS = [
     {
       id: "qigong",
       view: true,
       cat: "hand",
       color: "sky",
       name: "練5功",
       others: ["腕轉乾坤", "氣定神閒"],
       title: "氣功",
       parts: "手腕",
       keys: "",
       gain: "",
       purpose: "",
       steps: ["推的動作"],
       art: "",
       artScale: 2,
       artOpen: "",
       artOpenScale: 1,
       anim: "",
       animScale: 1,
       game: "",
     },
     {
       id: "neck",
       view: true,
       cat: "body",
       color: "mint",
       name: "夾耳恭聽",
       others: ["夾耳恭聽"],
       title: "夾脖子打電話",
       parts: "脖子",
       keys: "肩頸放鬆、側頸伸展",
       gain: "夾脖子功力 +1",
       purpose: "你是不是覺得脖子時常很僵硬？這關帶你把脖子好好舒展開來。",
       steps: [
         "物件會隨機出現在你的左肩或右肩上",
         "把頭歪向物件出現的那側肩膀",
         "耳朵靠近肩膀，進到粉紅區就停住，就成功夾住物件了",
       ],
       art: "",
       artScale: 2,
       artOpen: "",
       artOpenScale: 1,
       anim: "",
       animScale: 1,
       game: "neckStretch.html",
     },
     {
       id: "eye",
       view: false,
       cat: "head",
       color: "lav",
       name: "眉來眼去",
       others: ["眼觀四方", "(眉)來眼去"],
       title: "眼球移動",
       parts: "眼睛",
       keys: "",
       gain: "",
       purpose: "",
       steps: ["眼球跟著小鳥飛過去的方向移動"],
       art: "",
       artScale: 2,
       artOpen: "",
       artOpenScale: 1,
       anim: "",
       animScale: 1,
       game: "eyeExercise.html",
     },
     {
       id: "beads",
       view: true,
       cat: "hand",
       color: "butter",
       name: "盤珠格格",
       others: ["指日可盤", "盤盤俱到", "盤珠格格"],
       title: "盤佛珠",
       parts: "手指",
       keys: "",
       gain: "",
       purpose: "",
       steps: ["用手指轉動佛珠"],
       art: "",
       artScale: 2,
       artOpen: "",
       artOpenScale: 1,
       anim: "",
       animScale: 1,
       game: "",
     },
     {
       id: "ear",
       view: true,
       cat: "head",
       color: "pink",
       name: "摸耳莊園",
       others: ["耳根圓通", "耳根清淨", "摸耳狀元"],
       title: "佛祖捏耳朵",
       parts: "耳朵",
       keys: "捏耳垂、提神醒腦",
       gain: "福氣 +1",
       purpose: "捏捏耳垂幫助血液循環吧！",
       steps: [
         "佛祖揪住你的耳朵啦！",
         "用食指和拇指捏住對應的耳垂",
         "維持 5 秒就是完成一次休行",
       ],
       art: "",
       artScale: 2,
       artOpen: "img/collection/earOpen.svg",
       artOpenScale: 1.5,
       anim: "",
       animScale: 1,
       game: "",
     },
     {
       id: "cat",
       view: true,
       cat: "hand",
       color: "peach",
       name: "喵手回春",
       others: ["敲敲財運門", "招財進喵", "喵手回春"],
       title: "招財喵",
       parts: "手腕",
       keys: "手腕活動、節奏",
       gain: "財運 +1",
       purpose:
         "滑鼠用一整天，手腕又痠又僵。讓我們跟著招財貓敲敲財運門，活動手腕，順便把財運敲進來。",
       steps: [
         "招財貓示範揮手節奏",
         "照著節奏敲畫面上的門",
         "敲對了，財運進門！",
       ],
       art: "img/collection/cat.webp",
       artScale: 1,
       artOpen: "",
       artOpenScale: 1,
       anim: "img/collection/catAnim.svg",
       animScale: 1,
       game: "meow.html",
     },
     {
       id: "twist",
       view: true,
       cat: "body",
       color: "butter",
       name: "閃身步",
       others: ["飄移術", "閃避要急", "腰身一變"],
       title: "上身閃身步",
       parts: "腰",
       keys: "",
       gain: "",
       purpose: "",
       steps: ["上半身轉向一邊"],
       art: "img/collection/monkeyBack.svg",
       artScale: 1,
       artOpen: ["img/collection/backTurnRight.svg", "img/collection/backTurnLeft.svg"],
       artOpenScale: 1,
       anim: "",
       animScale: 1,
       game: "upperBodyTwist.html",
     },
     {
       id: "face",
       view: true,
       cat: "head",
       color: "mint",
       name: "比一壓壓",
       others: ["點臉成金", "挽臉", "壓8斯基", "比一壓壓"],
       title: "點穴除蚊",
       parts: "臉部",
       keys: "",
       gain: "",
       purpose:
         "這關蚊子會停在你臉上的穴位，你必須要眼明手快地點下去，擰死蚊子，也順便幫臉按摩一下。",
       steps: [
         "蚊子會飛到你臉上的穴位",
         "用食指點住蚊子停的地方",
         "按住 5 秒，點穴除害！",
       ],
       art: "",
       artScale: 2,
       artOpen: "",
       artOpenScale: 1,
       anim: "",
       animScale: 1,
       game: "",
     },
     {
       id: "shrug",
       view: true,
       cat: "body",
       color: "lav",
       name: "不要碰我肩膀",
       others: ["歪頭殺", "此起彼落"],
       title: "聳肩",
       parts: "肩膀",
       keys: "",
       gain: "",
       purpose: "",
       steps: ["肩膀左右輪流抬起"],
       art: "",
       artScale: 2,
       artOpen: "",
       artOpenScale: 1,
       anim: "",
       animScale: 1,
       game: "shoulderSeesaw.html",
     },
     {
       id: "muyu",
       view: true,
       cat: "hand",
       color: "sky",
       name: "我敲棒",
       others: ["功德+100", "積點功德"],
       title: "敲木魚",
       parts: "手指",
       keys: "手指放鬆、節奏敲擊",
       gain: "功德 +100",
       purpose:
         "打字、滑手機一整天，手指和手腕都很緊繃。讓我們跟著節奏敲木魚，活動一下手指及手腕，順便累積功德。",
       steps: [
         "拿起手邊的筆或筷子",
         "跟著節奏對準畫面中的木魚敲下去",
         "敲中就功德 +1！",
       ],
       art: "img/collection/muyu.svg",
       artScale: 2,
       artOpen: "img/collection/muyu.svg",
       artOpenScale: 2,
       anim: "",
       animScale: 1,
       game: "",
     },
     {
       id: "candle",
       view: true,
       cat: "breath",
       color: "peach",
       name: "不費吹燭之力",
       others: ["不費吹燭之力", "煙消雲散"],
       title: "吹蠟燭",
       parts: "嘴巴",
       keys: "深呼吸、吐氣",
       gain: "內力 +1",
       purpose: "忙起來常常忘了好好呼吸。這關帶你慢慢吐氣，把心靜下來。",
       steps: [
         "當蠟燭在螢幕中出現時",
         "嘴巴呈現 O 型並吹氣",
         "蠟燭就會熄滅",
       ],
       art: "img/collection/candleSingleThumb.svg",
       artScale: 2,
       artOpen: "img/collection/candleThumb.svg",
       artOpenScale: 2,
       anim: "img/collection/candleAnim.svg",
       animScale: 1,
       game: "",
     },
     {
       id: "lotus",
       view: true,
       cat: "breath",
       color: "pink",
       name: "拈花吹草",
       others: ["拈花一笑"],
       title: "拈花吹氣",
       parts: "嘴巴",
       keys: "心平氣和、輕柔吐氣",
       gain: "定力 +1",
       purpose:
         "生活忙亂，心也跟著浮躁。這關學佛祖擺出蓮花手，輕輕吹一口氣，找回心平氣和。",
       steps: [
         "手擺出蓮花手，拿起耳機",
         "對著耳機隨著節拍輕輕吹氣",
         "花會慢慢綻放",
       ],
       art: "img/collection/lotusHand.svg",
       artScale: 1,
       artOpen: "",
       artOpenScale: 1,
       anim: "",
       animScale: 1,
       game: "blow.html",
     },
   ];
   /* 成就：一個遊戲一個成就，完成那個遊戲就拿到（名稱暫定，可以改）
game＝對應的遊戲 id（和上面 CARDS 的 id 一樣）；name＝成就名稱；desc＝滑過時的說明（留空就顯示「完成「遊戲名」」）
color＝荷葉顏色，留空就用那張卡的顏色
★ 結束畫面「成就」那一行在 js/xiuxingFrame.js 的 GAMES › ach，改名稱時兩邊一起改 */
   const ACHIEVEMENTS = [
     { game: "candle", name: "一吹即滅", desc: "", color: "" },
     { game: "neck", name: "歪頭接線", desc: "", color: "" },
     { game: "ear", name: "捏耳醒腦", desc: "", color: "" },
     { game: "cat", name: "敲門招財", desc: "", color: "" },
     { game: "face", name: "點穴除蚊", desc: "", color: "" },
     { game: "muyu", name: "木魚功德", desc: "", color: "" },
     { game: "lotus", name: "拈花一笑", desc: "", color: "" },
     { game: "qigong", name: "推掌運氣", desc: "", color: "" },
     { game: "eye", name: "觀星望斗", desc: "", color: "" },
     { game: "beads", name: "指間盤珠", desc: "", color: "" },
     { game: "twist", name: "轉身閃避", desc: "", color: "" },
     { game: "shrug", name: "聳肩卸力", desc: "", color: "" },
   ];
   /* 成就在池塘裡的位置：[x, y, 葉子大小]，順序對應上面的 ACHIEVEMENTS（畫面 1920×1080） */
   const POND = [
     [880, 350, 140],
     [1130, 350, 140],
     [1380, 350, 140],
     [1630, 350, 140],
     [1005, 610, 140],
     [1255, 610, 140],
     [1505, 610, 140],
     [1755, 610, 140],
     [880, 870, 140],
     [1130, 870, 140],
     [1380, 870, 140],
     [1630, 870, 140],
   ];
   /* 圖還沒畫好時的佔位圖（睡蓮葉）。換成自己的圖：在卡片的 art 填路徑就好 */
   const PLACEHOLDER = (c) =>
       `img/collection/lily${c.charAt(0).toUpperCase() + c.slice(1)}.png`,
     PLACEHOLDER_LOCKED = "img/collection/lily.png";
   /* ═════════════════════  以下不用改  ═════════════════════ */

   const $ = (id) => document.getElementById(id),
     stage = $("stage");
   const pad = (n) => String(n).padStart(2, "0"),
     esc = (s) =>
       String(s).replace(
         /[&<>"]/g,
         (c) =>
           ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
       );
   const COL = {
     pink: "#F2BCD2",
     mint: "#AEE3DA",
     lav: "#C9B8F0",
     butter: "#F2E2A0",
     sky: "#B6D4F2",
     peach: "#F7C4AE",
   };
   const catOf = (id) =>
     CATEGORIES.find((c) => c.id === id) || { name: "", color: "mint" };
   CARDS.forEach((c, i) => {
     c.no = i + 1;
     c.c = COL[c.color];
   });

   /* 佔位葉子：每張卡固定一個角度 */
   const rot = (i) => ((i * 137) % 360) - 180;
   const leaf = (src, i) =>
     `<img class="leaf" src="${src}" alt="" style="--r:${rot(i)}deg;--k:${i}">`;
   /* artScale：圖本身留白很多時可以放大，例如 1.8 */
   const media = (src, fallback, scale = 1) =>
     !src
       ? fallback
       : /\.(mp4|webm)$/i.test(src)
         ? `<video src="${esc(src)}" autoplay loop muted playsinline style="width:100%;height:100%;object-fit:contain;transform:scale(${scale})"></video>`
         : `<img src="${esc(src)}" alt="" style="width:100%;height:100%;object-fit:contain;transform:scale(${scale})">`;

   /* 紀錄（和結束畫面共用） */
   const KEY = "xiuxing.codex";
   let rec = {};
   try {
     rec = JSON.parse(localStorage.getItem(KEY) || "{}") || {};
   } catch (e) {}
   const save = () => {
     try {
       localStorage.setItem(KEY, JSON.stringify(rec));
     } catch (e) {}
   };
   const has = (id) => !!rec[id],
     /* 能不能點開看：卡片 view: true 就一律可以，否則要收集過 */
     canView = (c) => c.view === true || has(c.id),
     sessions = () =>
       Object.values(rec).reduce((s, r) => s + (r.count || 0), 0),
     got = () => CARDS.filter((c) => has(c.id)).length;
   const newest = () => {
     let b = null;
     for (const [id, r] of Object.entries(rec))
       if (!b || r.last > b.last) b = { id, last: r.last };
     return b && b.id;
   };
   /* 成就：完成對應的遊戲就解鎖。回傳 [目前, 目標]，維持原本格式給畫面使用 */
   const cardOf = (id) => CARDS.find((c) => c.id === id);
   const achDone = (a) => [has(a.game) ? 1 : 0, 1];
   const achColor = (a) => COL[a.color] || (cardOf(a.game) || {}).c || COL.mint;
   const achDesc = (a) =>
     a.desc || `完成「${(cardOf(a.game) || {}).name || a.game}」`;

   /* 靜態文字 */
   function setFont(zh, num) {
     return; /* 字型已統一為宙黑體（依「字型設定」），不再切換 */
     const R = document.documentElement.style;
     R.setProperty(
       "--zh",
       (FONTS_ZH[zh] || FONTS_ZH.notosans) + ",'Noto Sans TC',sans-serif",
     );
     R.setProperty(
       "--num",
       (FONTS_NUM[num] || FONTS_NUM.grotesk) +
         ",'Space Grotesk','Noto Sans TC',sans-serif",
     );
     curZh = zh;
     curNum = num;
     document
       .querySelectorAll("#d-fonts button")
       .forEach((b) => (b.style.opacity = b.dataset.f === zh ? 1 : 0.5));
     document
       .querySelectorAll("#d-nums button")
       .forEach((b) => (b.style.opacity = b.dataset.f === num ? 1 : 0.5));
   }
   let curZh = FONT_ZH,
     curNum = FONT_NUM;
   $("d-fonts").innerHTML = [
     ["notosans", "思源黑"],
     ["jinxuan", "金萱"],
     ["wenkai", "文楷"],
   ]
     .map(([k, n]) => `<button data-f="${k}">${n}</button>`)
     .join("");
   $("d-nums").innerHTML = [
     ["grotesk", "Grotesk"],
     ["maxular", "Maxular"],
     ["ttglobs", "TT Globs"],
     ["riquet", "Riquet"],
     ["alightslab", "Alight Slab"],
     ["faustina", "Faustina"],
   ]
     .map(([k, n]) => `<button data-f="${k}">${n}</button>`)
     .join("");
   $("d-fonts")
     .querySelectorAll("button")
     .forEach((b) => (b.onclick = () => setFont(b.dataset.f, curNum)));
   $("d-nums")
     .querySelectorAll("button")
     .forEach((b) => (b.onclick = () => setFont(curZh, b.dataset.f)));
   setFont(FONT_ZH, FONT_NUM);

   /* 顆粒光暈：光是用噪點一顆顆堆出來的（每個顏色先畫好一張） */
   const GLOW = {};
   function glowURL(hex, density = 1) {
     const key = hex + density;
     if (GLOW[key]) return GLOW[key];
     const S = 360,
       c = document.createElement("canvas");
     c.width = c.height = S;
     const g = c.getContext("2d"),
       img = g.createImageData(S, S),
       d = img.data;
     const rr = parseInt(hex.slice(1, 3), 16),
       gg = parseInt(hex.slice(3, 5), 16),
       bb = parseInt(hex.slice(5, 7), 16);
     for (let y = 0; y < S; y++)
       for (let x = 0; x < S; x++) {
         const dx = (x - S / 2) / (S / 2),
           dy = (y - S / 2) / (S / 2),
           r = Math.sqrt(dx * dx + dy * dy);
         if (r >= 1) continue;
         const v = Math.pow(1 - r, 2.1),
           p = v * 0.95 * density;
         if (Math.random() < p) {
           const i = (y * S + x) * 4,
             w = Math.random() < 0.25 ? 1 : 0;
           d[i] = w ? 255 : rr;
           d[i + 1] = w ? 255 : gg;
           d[i + 2] = w ? 255 : bb;
           d[i + 3] =
             (90 + Math.random() * 165) * Math.min(1, v * 1.6 + 0.15);
         }
       }
     g.putImageData(img, 0, 0);
     return (GLOW[key] = `url(${c.toDataURL()})`);
   }
   const glowVar = (hex, dens) => `--glow:${glowURL(hex, dens)}`;

   $("start-t").textContent = TEXT.start;
   let curGame = "";
   $("start").onclick = () => {
     if (curGame) window.open(curGame);
   };
   const closeButton = $("close");
   closeButton.addEventListener("click", async () => {
     if (closeButton.hasAttribute("data-returning")) return;
     closeButton.setAttribute("data-returning", "");
     if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
       const press = closeButton.animate(
         [{ scale: 1 }, { scale: .94 }, { scale: 1 }],
         { duration: 220, easing: "ease-in-out" }
       );
       await press.finished.catch(() => {});
     }
     closeButton.removeAttribute("data-returning");
     // 遊戲內嵌圖鑑只關閉覆蓋層，獨立頁面直接回首頁。
     if (window.parent !== window) {
       window.parent.postMessage({ type: "xiuxing:closeCodex" }, "*");
       return;
     }
     location.assign("index.html");
   });
   $("ip-lbl").innerHTML =
     `<div><b>${esc(TEXT.ipLabel)}</b>${esc(TEXT.ipHint)}</div>`;
   $("hint").textContent = TEXT.hint;
   $("ach-sub").textContent = TEXT.achSub;

   let RING = { r: 0, next: 0 };
   function renderSide() {
     const s = sessions(),
       c = got(),
       p = LEVEL.points(s, c);
     let lv = 0;
     while (lv + 1 < LEVEL.steps.length && p >= LEVEL.steps[lv + 1]) lv++;
     $("lv-l").textContent = TEXT.lv;
     $("lv-num").textContent = pad(lv + 1);
     $("rank").textContent = LEVEL.ranks[lv];
     const ok = ACHIEVEMENTS.filter((a) => {
       const [x, n] = achDone(a);
       return x >= n;
     });
     /* 頭銜＝最近一次完成的遊戲的成就 */
     const latest = ok.reduce(
       (b, a) => (!b || (rec[a.game].last || 0) > (rec[b.game].last || 0) ? a : b),
       null,
     );
     $("ttl").innerHTML = latest
       ? `${esc(TEXT.curTitle)}<em>${esc(latest.name)}</em>`
       : esc(TEXT.noTitle);
     const nx = LEVEL.steps[lv + 1],
       a = LEVEL.steps[lv],
       r = nx === undefined ? 1 : (p - a) / (nx - a);
     RING.r = r;
     RING.left = nx === undefined ? 0 : nx - p;
     $("xpt").innerHTML =
       nx === undefined
         ? ""
         : `${esc(TEXT.toNext)}　<span class="i">${p - a} / ${nx - a}</span>`;
     $("ip-tip").innerHTML =
       nx === undefined
         ? ""
         : `${esc(TEXT.ringTip)} <span class="i">${nx - p}</span> ${esc(TEXT.ringTip2)}`;
     $("stats").innerHTML =
       `<span><span class="i">${s}</span>${esc(TEXT.sessions)}</span><span><span class="i">${pad(c)}</span><small>/ ${CARDS.length}</small>${esc(TEXT.flowers)}</span>`;
     $("tab-cards").textContent = TEXT.tabCards;
     $("tab-ach").textContent = TEXT.tabAch;
   }
   $("ip-glow").setAttribute("style", glowVar("#F2E2A0", 0.4));

   /* 等級光環 A：一圈小點，亮起來的部分＝目前經驗。滑鼠靠近，顆粒會像水面一樣被推開 */
   (function () {
     const ACTIVE = () => RING_STYLE === "dots";
     const cv = $("ring"),
       g = cv.getContext("2d"),
       N = 96,
       R = 500,
       C = 580;
     let m = null,
       mt = 0,
       t0 = performance.now();
     const ip = $("ip");
     ip.addEventListener("pointermove", (e) => {
       const b = ip.getBoundingClientRect(),
         k = b.width / 580;
       m = {
         x: ((e.clientX - b.left) / k) * 2,
         y: ((e.clientY - b.top) / k) * 2,
       };
     });
     ip.addEventListener("pointerleave", () => (m = null));
     const seeds = [...Array(N)].map(() => Math.random() * Math.PI * 2);
     function draw() {
       requestAnimationFrame(draw);
       if (!ACTIVE()) return;
       const t = (performance.now() - t0) / 1000;
       mt += ((m ? 1 : 0) - mt) * 0.08;
       g.clearRect(0, 0, 1160, 1160);
       const fill = Math.round(RING.r * N);
       for (let i = 0; i < N; i++) {
         const a = -Math.PI / 2 + (i / N) * Math.PI * 2;
         let rr = R + Math.sin(t * 1.2 + seeds[i]) * 3;
         let x = C + Math.cos(a) * rr,
           y = C + Math.sin(a) * rr;
         if (m && mt > 0.01) {
           const dx = x - m.x,
             dy = y - m.y,
             d = Math.hypot(dx, dy),
             push = Math.max(0, 1 - d / 180) * 28 * mt;
           rr += push;
           x = C + Math.cos(a) * rr;
           y = C + Math.sin(a) * rr;
         }
         const on = i < fill,
           head = i === fill;
         if (head) {
           drawRingPulse(g, x, y, t);
           continue;
         }
         g.fillStyle = on ? "rgba(244,243,240,.95)" : "rgba(244,243,240,.16)";
         g.beginPath();
         g.arc(x, y, on ? 4.2 : 3.4, 0, 7);
         g.fill();
         if (on) {
           g.fillStyle = "rgba(242,226,160,.18)";
           g.beginPath();
           g.arc(x, y, 9, 0, 7);
           g.fill();
         }
       }
     }
     draw();
   })();

   /* 等級光環 B：網點匯集圈（取自 loading）。
進場時網點從四周旋進來組成圓環，接著亮起來的那段掃到目前經驗；
亮的那段越往前越粗，最前端會呼吸。未亮的部分是很細的淡網點。滑鼠靠近，附近網點會放大、被推開。 */
   (function () {
     const cv = $("ring"),
       g = cv.getContext("2d"),
       TAU = Math.PI * 2,
       C = 580,
       R = 500,
       HW = 58,
       SP = 7,
       maxR = SP * 0.46;
     const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
       smooth = (a, b, v) => {
         const t = clamp((v - a) / (b - a));
         return t * t * (3 - 2 * t);
       };
     const easeIO = (t) =>
         t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
       mod1 = (v) => ((v % 1) + 1) % 1,
       soft = (o, w) => Math.exp(-Math.pow(o / w, 2) * 1.5);
     const MAC = ["#F2BCD2", "#C9B8F0", "#AEE3DA", "#F2E2A0"];
     const dots = [];
     const c = Math.SQRT1_2,
       n = Math.ceil(((R + HW * 2.4) / SP) * 1.5);
     for (let u = -n; u <= n; u++)
       for (let v = -n; v <= n; v++) {
         const x = (u - v) * SP * c,
           y = (u + v) * SP * c,
           rr = Math.hypot(x, y),
           off = Math.abs(rr - R);
         if (off > HW * 2.2) continue;
         const ang = mod1(Math.atan2(y, x) / TAU + 0.25); // 0＝12 點鐘，順時針
         dots.push({
           x: C + x,
           y: C + y,
           off,
           ang,
           seed: Math.random(),
           delay: clamp(0.62 * ang + 0.3 * Math.random()),
         });
       }
     const far = 900;
     for (const p of dots) {
       const a = Math.random() * TAU,
         d = far * (0.4 + 0.8 * Math.random());
       p.sx = C + Math.cos(a) * d;
       p.sy = C + Math.sin(a) * d;
       const vx = p.x - p.sx,
         vy = p.y - p.sy,
         L = Math.hypot(vx, vy) || 1,
         bend = L * (0.25 + 0.3 * Math.random());
       p.cx = (p.sx + p.x) / 2 - (vy / L) * bend;
       p.cy = (p.sy + p.y) / 2 + (vx / L) * bend;
     }
     let m = null,
       mt = 0,
       t0 = performance.now(),
       started = false;
     const GATHER = 2.2,
       FILL = 1.4;
     const ip = $("ip");
     ip.addEventListener("pointermove", (e) => {
       const b = ip.getBoundingClientRect(),
         k = b.width / 580;
       m = {
         x: ((e.clientX - b.left) / k) * 2,
         y: ((e.clientY - b.top) / k) * 2,
       };
     });
     ip.addEventListener("pointerleave", () => (m = null));
     window.replayRing = () => {
       t0 = performance.now();
     };
     function draw() {
       requestAnimationFrame(draw);
       if (RING_STYLE !== "halftone") return;
       const t = (performance.now() - t0) / 1000;
       mt += ((m ? 1 : 0) - mt) * 0.08;
       g.clearRect(0, 0, 1160, 1160);
       const fillTo = RING.r * smooth(0, 1, (t - GATHER * 0.75) / FILL),
         head = fillTo,
         breath = 0.5 + 0.5 * Math.sin(t * 2.4);
       const paths = MAC.map(() => new Path2D()),
         white = new Path2D(),
         faint = new Path2D();
       for (const p of dots) {
         let x = p.x,
           y = p.y,
           r;
         const prof = soft(p.off, HW),
           uni =
             maxR *
             0.36 *
             Math.sqrt(prof) *
             smooth(p.seed * 0.5, p.seed * 0.5 + 0.1, prof);
         const gt = clamp((t / GATHER - p.delay * 0.58) / 0.42);
         if (gt <= 0) continue;
         if (gt < 1) {
           const e = easeIO(gt),
             a = 1 - e;
           x = a * a * p.sx + 2 * a * e * p.cx + e * e * p.x;
           y = a * a * p.sy + 2 * a * e * p.cy + e * e * p.y;
         }
         let lit = 0;
         if (p.ang <= head && head > 0) {
           const u = p.ang / Math.max(head, 0.0001); // 0＝起點，1＝最前端
           const taper = HW * (0.5 + 0.5 * u),
             I =
               soft(p.off, taper * 1.25) * (0.35 + 0.65 * Math.pow(u, 0.8)),
             drop = smooth(p.seed * 0.4, p.seed * 0.4 + 0.06, I);
           lit = maxR * Math.sqrt(I) * drop;
           const tip = smooth(head - 0.035, head, p.ang);
           lit *= 1 + tip * (0.25 + 0.35 * breath);
         }
         r = Math.max(uni, lit) * (gt < 1 ? 0.6 : 1);
         if (gt < 1) r = Math.max(r, maxR * 0.2);
         if (m && mt > 0.01) {
           const dx = x - m.x,
             dy = y - m.y,
             d = Math.hypot(dx, dy),
             f = Math.max(0, 1 - d / 220) * mt;
           if (f > 0) {
             r *= 1 + f * 0.9;
             x += (dx / (d || 1)) * f * 16;
             y += (dy / (d || 1)) * f * 16;
           }
         }
         if (r < 0.25) continue;
         const P =
           lit > uni
             ? RING_MACARON
               ? paths[
                   Math.min(
                     3,
                     Math.floor(
                       (p.ang / Math.max(head, 0.0001)) * 4 * 0.999,
                     ),
                   )
                 ]
               : white
             : faint;
         P.moveTo(x + r, y);
         P.arc(x, y, r, 0, TAU);
       }
       g.globalAlpha = 0.32;
       g.fillStyle = "#f4f3f0";
       g.fill(faint);
       g.globalAlpha = 1;
       g.fill(white);
       paths.forEach((pa, i) => {
         g.fillStyle = MAC[i];
         g.fill(pa);
       });
     }
     draw();
   })();

   let filter = "all";
   function renderCards() {
     const L =
         filter === "all" ? CARDS : CARDS.filter((c) => c.cat === filter),
       nw = newest(),
       Y = [0, 40, 14, 54, 26];
     $("filters").innerHTML = [{ id: "all", name: TEXT.all }]
       .concat(CATEGORIES)
       .map(
         (c) =>
           `<button class="flt ${filter === c.id ? "on" : ""}" data-c="${c.id}" style="--c:${c.color ? COL[c.color] : ""}"><i></i>${esc(c.name)}</button>`,
       )
       .join("");
     $("filters")
       .querySelectorAll(".flt")
       .forEach(
         (b) =>
           (b.onclick = () => {
             filter = b.dataset.c;
             renderCards();
           }),
       );
     $("count").innerHTML =
       `${pad(L.filter((c) => has(c.id)).length)} <small>/ ${pad(L.length)}</small>`;
     $("row").innerHTML = L.map((c, k) => {
       const on = canView(c);
       return `<div class="sp ${on ? "" : "lock"}" data-id="${c.id}" data-k="${k}" style="--c:${on ? c.c : "#888"};--y:${Y[k % 5]}px;--k:${k}">
   <div class="art">${on ? `<i class="glow" style="${glowVar(c.c)}"></i><div class="ripples"><i></i><i></i></div>` : ""}${on && c.id === nw ? `<span class="new">NEW</span>` : ""}
     <div class="fl">${c.art ? media(c.art, "", c.artScale || 1) : leaf(on ? PLACEHOLDER(c.color) : PLACEHOLDER_LOCKED, c.no)}</div>${on && !c.art ? `<div class="art-note">${esc(TEXT.artNote)}</div>` : ""}</div>
   <div class="cap"><span class="i">${pad(c.no)}</span><b>${esc(c.name)}</b></div>
   <div class="sub"><span class="ds">${esc(c.title)}　·　${esc(c.parts)}</span><span class="go">${esc(on ? TEXT.view : TEXT.locked)}</span></div></div>`;
     }).join("");
     $("row")
       .querySelectorAll(".sp")
       .forEach((el) =>
         el.addEventListener("mouseenter", () => {
           if (!window.fieldWave) return;
           const b = el.querySelector(".fl").getBoundingClientRect(),
             sb = stage.getBoundingClientRect(),
             k = sb.width / 1920;
           window.fieldWave(
             (b.left + b.width / 2 - sb.left) / k,
             (b.top + b.height / 2 - sb.top) / k,
             el.classList.contains("lock") ? 0.4 : 0.9,
           );
         }),
       );
     $("row")
       .querySelectorAll(".sp:not(.lock)")
       .forEach((el) => (el.onclick = () => openCard(el.dataset.id)));
     $("strip").scrollLeft = 0;
     restart($("v-cards"));
     hintPos();
   }
   const strip = $("strip");
   strip.addEventListener(
     "wheel",
     (e) => {
       if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
         strip.scrollLeft += e.deltaY;
         e.preventDefault();
       }
     },
     { passive: false },
   );
   let drag = null;
   strip.addEventListener("pointerdown", (e) => {
     drag = { x: e.clientX, s: strip.scrollLeft, moved: false };
   });
   addEventListener("pointermove", (e) => {
     if (!drag) return;
     const k = stage.getBoundingClientRect().width / 1920,
       dx = (e.clientX - drag.x) / k;
     if (Math.abs(dx) > 4) drag.moved = true;
     strip.scrollLeft = drag.s - dx;
   });
   addEventListener("pointerup", () => {
     setTimeout(() => (drag = null), 0);
   });
   strip.addEventListener(
     "click",
     (e) => {
       if (drag && drag.moved) {
         e.stopPropagation();
         e.preventDefault();
       }
     },
     true,
   );
   function hintPos() {
     const m = strip.scrollWidth - strip.clientWidth;
     $("hint-i").style.left =
       (m > 0 ? (strip.scrollLeft / m) * 70 : 0) + "%";
   }
   strip.addEventListener("scroll", hintPos);

   function renderAch() {
     let n = 0;
     $("pond").innerHTML = ACHIEVEMENTS.map((a, k) => {
       const [x, t] = achDone(a),
         ok = x >= t,
         [px, py, sz] = POND[k] || [900 + k * 60, 500, 140];
       if (ok) n++;
       return `<div class="pad ${ok ? "got" : ""}" data-x="${px}" data-y="${py}" style="left:${px}px;top:${py}px;--s:${sz}px;--c:${achColor(a)};--k:${k}">
   <i class="glow" style="${glowVar(achColor(a))}"></i><div class="ripples"><i></i><i></i></div><div class="pl">${leaf(ok ? PLACEHOLDER(a.color || (cardOf(a.game) || {}).color || "mint") : PLACEHOLDER_LOCKED, k + 3)}</div>
   <div class="pc"><span class="i">${pad(k + 1)}</span><b>${esc(a.name)}</b>
     <div class="sub"><span class="pg">${ok ? "<i></i>" : ""}${esc(ok ? TEXT.got : TEXT.notYet)}</span><span class="pd">${esc(achDesc(a))}</span></div></div></div>`;
     }).join("");
     $("pond")
       .querySelectorAll(".pad")
       .forEach(
         (el) =>
           (el.onmouseenter = () =>
             window.fieldWave &&
             window.fieldWave(+el.dataset.x, +el.dataset.y, 0.8)),
       );
     $("ach-count").innerHTML =
       `${pad(n)} <small>/ ${pad(ACHIEVEMENTS.length)}</small>`;
     restart($("v-ach"));
   }
   function restart(el) {
     el.classList.remove("on");
     void el.offsetWidth;
     el.classList.add("on");
   }
   document.querySelectorAll(".tab").forEach(
     (t) =>
       (t.onclick = () => {
         document
           .querySelectorAll(".tab")
           .forEach((x) => x.classList.toggle("on", x === t));
         document
           .querySelectorAll(".view")
           .forEach((v) => v.classList.remove("on"));
         t.dataset.v === "cards" ? renderCards() : renderAch();
       }),
   );

   /* 彈窗 */
   const FLIP =
     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3"/><path d="M18 3v4h-4M6 21v-4h4"/></svg>';
   function setFlip(b) {
     $("big").classList.remove("peek");
     $("big").classList.toggle("back", b);
   }
   $("f-tap").innerHTML = FLIP + esc(TEXT.flipBack);
   $("b-tap").innerHTML = FLIP + esc(TEXT.flipFront);
   function openCard(id) {
     const c = CARDS.find((x) => x.id === id);
     if (!c) return;
     curGame = c.game || "";
     $("start").classList.toggle("nogame", !curGame);
     $("start").title = curGame ? "" : "還沒填 game 網址";
     $("modal").style.setProperty("--c", c.c);
     $("f-glow").setAttribute("style", glowVar(c.c, 0.9));
     $("b-glow").setAttribute("style", glowVar(c.c, 0.6));
     /* artOpen 可以填陣列，例如 ["img/collection/a.svg", "img/collection/b.svg"]，會左右並排 */
     $("f-art").innerHTML = Array.isArray(c.artOpen)
       ? `<div style="display:flex;width:100%;height:100%">${c.artOpen
           .map(
             (s) =>
               `<div style="flex:1;min-width:0;height:100%">${media(s, "", c.artOpenScale || 1)}</div>`,
           )
           .join("")}</div>`
       : c.artOpen
         ? media(c.artOpen, "", c.artOpenScale || c.artScale || 1)
         : c.art
           ? media(c.art, "", c.artScale || 1)
           : `<div class="ripples"><i></i><i></i><i></i></div>` +
             leaf(PLACEHOLDER(c.color), c.no) +
             `<div class="note">${esc(TEXT.artNote)}</div>`;
     $("f-no").textContent = $("b-no").textContent = "No." + pad(c.no);
     $("f-cat").innerHTML = `<i></i>${esc(catOf(c.cat).name)}`;
     $("b-tag").innerHTML = `<i></i>${esc(TEXT.demo)}`;
     $("f-name").textContent = c.name;
     $("f-name").classList.toggle("long", [...c.name].length > 6);
     $("f-lab").textContent = TEXT.purpose;
     $("f-txt").textContent = c.purpose || TEXT.tbd;
     $("f-txt").classList.toggle("tbd", !c.purpose);
     $("f-gain").innerHTML = c.gain
       ? `${esc(TEXT.gain)}<em>${esc(c.gain)}</em>`
       : "";
     $("b-anim").classList.toggle("has", !!c.anim);
     $("b-anim").innerHTML = c.anim
       ? media(c.anim, "", c.animScale || 1)
       : `<div><b>${esc(TEXT.animLabel)}</b>${esc(TEXT.animHint)}</div>`;
     $("b-lab").textContent = TEXT.howTo;
     $("b-steps").innerHTML = c.steps
       .map((s, i) => `<li><span class="i">${i + 1}</span>${esc(s)}</li>`)
       .join("");
     $("under").innerHTML =
       `<span>${esc(TEXT.parts)}<em>${esc(c.parts)}</em></span>${c.keys ? `<span>${esc(TEXT.dose)}<em>${esc(c.keys)}</em></span>` : ""}<span>${esc(TEXT.done)}<span class="i">${rec[c.id] ? rec[c.id].count : 0}</span>${esc(TEXT.times)}</span>`;
     setFlip(false);
     $("modal").classList.add("on");
     clearTimeout(window.__peek);
     window.__peek = setTimeout(() => {
       if (!$("big").classList.contains("back")) {
         restartPeek();
       }
     }, 900);
   }
   function restartPeek() {
     const b = $("big");
     b.classList.remove("peek");
     void b.offsetWidth;
     b.classList.add("peek");
   }
   $("big").onclick = () => setFlip(!$("big").classList.contains("back"));
   $("modal").addEventListener("click", (e) => {
     if (!e.target.closest(".big, .acts, .under"))
       $("modal").classList.remove("on");
   });
   addEventListener("keydown", (e) => {
     if (!$("modal").classList.contains("on")) return;
     if (e.key === "Escape") $("modal").classList.remove("on");
     if (e.key === " ") {
       e.preventDefault();
       $("big").click();
     }
   });

   /* 背景：細顆粒，滑鼠經過與點擊時那一圈顆粒會亮起（和結束畫面同一套）
      畫布鋪滿整個視窗（不跟 stage 一起縮放留黑邊）；
      內部仍以「設計稿 px」為單位（視窗寬高 ÷ stage 縮放倍率），顆粒大小、光圈半徑和原本一致。 */
   (function () {
     const cvs = $("field"),
       ctx = cvs.getContext("2d"),
       reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
     let W, H, k, base, spark, fx, f;
     const mk = () => {
       const c = document.createElement("canvas");
       c.width = W;
       c.height = H;
       return c;
     };
     function grain(d0, d1) {
       const c = mk(),
         g = c.getContext("2d"),
         img = g.createImageData(W, H),
         d = img.data,
         // 左下、右上兩團較密的顆粒，位置和半徑隨畫面比例調整
         bl = [
           { x: W * 0.03, y: H * 0.98, r: Math.max(W, H) * 0.47 },
           { x: W * 0.98, y: H * 0.04, r: Math.max(W, H) * 0.42 },
         ];
       for (let y = 0; y < H; y++)
         for (let x = 0; x < W; x++) {
           let v = 0;
           for (const b of bl) {
             const dx = x - b.x,
               dy = y - b.y;
             v = Math.max(v, 1 - Math.sqrt(dx * dx + dy * dy) / b.r);
           }
           if (Math.random() < d0 + d1 * v * v) {
             const i = (y * W + x) * 4;
             d[i] = d[i + 1] = d[i + 2] = 255;
             d[i + 3] = 70 + Math.random() * 185;
           }
         }
       g.putImageData(img, 0, 0);
       return c;
     }
     const tint = (src, col) => {
       const c = mk(),
         g = c.getContext("2d");
       g.drawImage(src, 0, 0);
       g.globalCompositeOperation = "source-in";
       g.fillStyle = col;
       g.fillRect(0, 0, W, H);
       return c;
     };
     function build() {
       k = Math.min(innerWidth / 1920, innerHeight / 1080);
       W = Math.ceil(innerWidth / k);
       H = Math.ceil(innerHeight / k);
       cvs.width = W;
       cvs.height = H;
       base = tint(grain(0.024, 0.11), "rgba(244,243,240,.12)");
       spark = grain(0.22, 0.16);
       fx = mk();
       f = fx.getContext("2d");
     }
     build();
     let rt;
     addEventListener("resize", () => {
       clearTimeout(rt);
       rt = setTimeout(build, 200);
     });
     let waves = [],
       mouse = null,
       ms = 0,
       acc = [201, 184, 240];
     const now = () => performance.now() / 1000,
       A = (a) => `rgba(${acc[0]},${acc[1]},${acc[2]},${a})`;
     // 視窗座標 → 畫布座標
     const toF = (e) => ({ x: e.clientX / k, y: e.clientY / k });
     addEventListener("pointermove", (e) => (mouse = toF(e)));
     document.addEventListener("pointerleave", () => (mouse = null));
     addEventListener("pointerdown", (e) => {
       const p = toF(e);
       wave(p.x, p.y, 1);
     });
     // 外部傳進來的是 stage 座標（1920×1080），換算成畫布座標
     window.fieldWave = (x, y, s) => {
       const r = stage.getBoundingClientRect();
       wave(x + r.left / k, y + r.top / k, s);
     };
     function wave(x, y, s) {
       if (reduce) return;
       waves.push({ x, y, s, t0: now() });
       if (waves.length > 6) waves.shift();
     }
     function frame() {
       requestAnimationFrame(frame);
       const t = now();
       waves = waves.filter((w) => t - w.t0 < 3.6);
       ms += ((mouse ? 1 : 0) - ms) * 0.08;
       ctx.clearRect(0, 0, W, H);
       ctx.drawImage(base, 0, 0);
       if (!waves.length && ms < 0.01) return;
       f.globalCompositeOperation = "source-over";
       f.clearRect(0, 0, W, H);
       for (const w of waves) {
         const age = t - w.t0,
           R = age * 480,
           a = 0.24 * Math.min(1, w.s * Math.pow(1 - age / 3.6, 1.3)),
           o = R + 88,
           g = f.createRadialGradient(
             w.x,
             w.y,
             Math.max(0, R - 88),
             w.x,
             w.y,
             o,
           );
         g.addColorStop(0, A(0));
         g.addColorStop(0.5, A(a));
         g.addColorStop(1, A(0));
         f.fillStyle = g;
         f.fillRect(w.x - o, w.y - o, o * 2, o * 2);
       }
       if (mouse && ms > 0.01) {
         const g = f.createRadialGradient(
           mouse.x,
           mouse.y,
           0,
           mouse.x,
           mouse.y,
           190,
         );
         g.addColorStop(0, A(0.3 * ms));
         g.addColorStop(1, A(0));
         f.fillStyle = g;
         f.fillRect(mouse.x - 190, mouse.y - 190, 380, 380);
       }
       f.globalCompositeOperation = "destination-in";
       f.drawImage(spark, 0, 0);
       ctx.drawImage(fx, 0, 0);
     }
     frame();
   })();

   function fit() {
     const k = Math.min(innerWidth / 1920, innerHeight / 1080);
     document.body.style.setProperty("--stageScale", k);
     stage.style.transform = `translate(-50%,-50%) scale(${k})`;
   }
   addEventListener("resize", fit);
   fit();
   function seed() {
     rec = {};
     const t = Date.now();
     CARDS.forEach((c, i) => {
       if (Math.random() < 0.6)
         rec[c.id] = {
           count: 1 + Math.floor(Math.random() * 6),
           first: t - i * 864e5,
           last: t - i * 1e5,
         };
     });
     save();
   }
   /* 正式版：沒有紀錄就是全部未收集。測試時可在瀏覽器 Console 輸入 demoSeed() 隨機收集、demoReset() 清空 */
   window.demoSeed = () => {
     seed();
     renderSide();
     renderCards();
   };
   window.demoReset = () => {
     rec = {};
     save();
     renderSide();
     renderCards();
   };
   $("d-seed").onclick = () => {
     seed();
     renderSide();
     renderCards();
   };
   $("d-reset").onclick = () => {
     rec = {};
     save();
     renderSide();
     renderCards();
   };
   renderSide();
   renderCards();
   /* 測試用：網址後面加 #卡片id（例如 collection.html#cat）會直接收集並打開那張卡 */
   function openFromHash() {
     const id = decodeURIComponent(location.hash.slice(1));
     if (!CARDS.some((c) => c.id === id)) return;
     if (!has(id)) {
       const t = Date.now();
       rec[id] = { count: 1, first: t, last: t };
       save();
       renderSide();
       renderCards();
     }
     openCard(id);
   }
   openFromHash();
   addEventListener("hashchange", openFromHash);
   function ringBtns() {
     $("d-ring1").style.opacity = RING_STYLE === "halftone" ? 1 : 0.5;
     $("d-ring2").style.opacity = RING_STYLE === "dots" ? 1 : 0.5;
     $("d-mac").style.opacity = RING_MACARON ? 1 : 0.5;
   }
   $("d-ring1").onclick = () => {
     RING_STYLE = "halftone";
     window.replayRing();
     ringBtns();
   };
   $("d-ring2").onclick = () => {
     RING_STYLE = "dots";
     ringBtns();
   };
   $("d-mac").onclick = () => {
     RING_MACARON = !RING_MACARON;
     ringBtns();
   };
   ringBtns();
