/* =========================================================
   休行・結束畫面＋圖鑑  ｜ xiuxingEnd.js

   用法（每個遊戲的 html 裡）：
     <head> 裡   ：<link rel="stylesheet" href="xiuxingEnd/xiuxingEnd.css">
     </body> 前  ：<script src="xiuxingEnd/xiuxingEnd.js"></script>
     遊戲完成時  ：XiuxingEnd.complete('eye');      ← 換成該關的 id

   ★ 所有畫面上的文字都在下面「文字編輯區」，
     每一行後面的 [A1]、[B3]… 編號，對照「文字位置對照圖」就知道是畫面上哪裡。
   ========================================================= */
(function(){
'use strict';

/* ╔═══════════════════════════════════════════════════════╗
   ║                 ✎  文字編輯區（可以改）                  ║
   ╚═══════════════════════════════════════════════════════╝ */
const TEXT = {
  /* ── A｜結束畫面 ── */
  endTitle    : '休行成功',                    // [A1] 大標題
  endGot      : '獲得圖鑑',                    // [A2] 框的最下面一行，後面會自動接上關卡名稱
  endCount    : '已收集',                      // [A3] 右上角，後面自動接「07 / 12」
  btnExit     : '結束休行',                    // [A4] 左邊按鈕
  btnCodex    : '查看圖鑑',                    // [A5] 右邊按鈕
  /* 左上角的關卡編號會自動帶入 */

  /* ── B｜圖鑑（正面） ── */
  codexTitle  : '休行圖鑑',                    // [B1] 左上大標
  codexSub    : '每一次休息，都會開出一朵花',     // [B2] 大標下面的小字
  progress    : '收集進度',                    // [B3] 進度條上方
  close       : '關閉',                        // [B4] 右上角按鈕
  flipToBack  : '翻面看動作',                   // [B5] 卡片下方按鈕（正面時）
  timesBefore : '休行',                        // [B7] 卡片右下「休行 3 次」的前半
  timesAfter  : '次',                          // [B8] 卡片右下「休行 3 次」的後半
  objLabel    : '休行物件',                    // [B9] 卡片下方說明區的小標籤
  legendDone  : '已收錄',                      // [B10] 圖例
  legendTodo  : '未收錄',                      // [B11] 圖例
  todoCard    : '未收錄',                      // [B12] 還沒收集的卡片上的字
  todoTip     : '還沒開花・完成這關就會收錄',     // [B13] 滑鼠移到未收錄卡片時的提示
  emptyName   : '還沒有花',                    // [B14] 一朵都還沒收集時，卡片上的名稱
  emptyDesc   : '完成一次休行，這裡就會開出第一朵花。', // [B15] 一朵都還沒收集時的說明

  /* ── C｜圖鑑（背面：動作） ── */
  backLabel   : '動作示範',                    // [C1] 背面左上角
  flipToFront : '翻回圖鑑',                    // [C2] 卡片下方按鈕（背面時）
  /* 背面的步驟文字在下面 LEVELS 每一關的 steps */

  /* ── D｜按「結束休行」但瀏覽器不允許關閉分頁時 ── */
  byeTitle    : '辛苦了',                      // [D1]
  byeSub      : '已結束休行，可以關閉這個分頁了。', // [D2]
};

/* 分類：圖鑑每一列是一個分類，名稱顯示在每列左邊直排 [B16] */
const CATEGORIES = [
  { id:'eye',     name:'用眼' },
  { id:'posture', name:'姿勢' },
  { id:'stretch', name:'伸展' },
  { id:'daily',   name:'日常' },
];

/* 每一關的資料（圖鑑會照這個順序、每列 3 個排列）
   id    ：程式用的代號，遊戲結束時 XiuxingEnd.complete('這個id')
   name  ：[L1] 關卡名稱（卡片、大卡、結束畫面都會用）
   obj   ：[L2] 休行物件
   desc  ：[L3] 卡片下方的說明
   steps ：[L4] 背面的動作步驟，一個字串一行，最多 3 行
   words ：（只有吐納）呼吸動畫中間顯示的字
   cat   ：屬於哪個分類（填上面 CATEGORIES 的 id）
   color ：這關的代表色（填下面 COLORS 的名稱）
   flower：花的樣子（不想改可以不用管）
   actionHTML：想換成自己做的動作動畫，就把 <svg>…</svg> 或 <img src="…"> 貼在這裡（留空就用內建動畫） */
const LEVELS = [
  { id:'eye',     cat:'eye',     color:'sky',    name:'凝眸', obj:'螢幕',
    desc :'跟著光球轉動雙眼，讓盯著螢幕的眼睛重新對焦。',
    steps:['頭不動，眼睛跟著光球移動','十字、對角、畫圓、畫無限','眨一下眼，換下一段'],
    flower:{layers:[{n:8,s:'almond',st:'line'},{n:8,s:'almond',k:.66,r:22.5,st:'fill'}], ctr:'orb'}, actionHTML:'' },
  { id:'rest',    cat:'eye',     color:'peach',  name:'歇息', obj:'桌面',
    desc :'闔上眼睛二十秒，什麼都不做也是休行。',
    steps:['輕輕閉上眼睛','慢慢數到二十再睜開'],
    flower:{layers:[{n:5,s:'notch',st:'line'},{n:5,s:'notch',k:.58,r:36,st:'dots'}], ctr:'dot'}, actionHTML:'' },
  { id:'phone',   cat:'eye',     color:'lav',    name:'離機', obj:'手機',
    desc :'把手機翻面放下，給自己一段不被打擾的時間。',
    steps:['把手機螢幕朝下','放在桌上，先不要碰它'],
    flower:{layers:[{n:5,s:'notch',st:'fill'},{n:5,s:'notch',k:.5,r:36,st:'line'}], ctr:'stamen'}, actionHTML:'' },

  { id:'posture', cat:'posture', color:'pink',   name:'正坐', obj:'椅子',
    desc :'背貼椅背、雙腳踩地，把身體放回中線。',
    steps:['背貼椅背，坐到椅子深處','雙腳平放，肩膀放鬆'],
    flower:{layers:[{n:5,s:'round',st:'fill'},{n:5,s:'round',k:.52,r:36,st:'line'}], ctr:'stamen'}, actionHTML:'' },
  { id:'neck',    cat:'posture', color:'mint',   name:'轉頸', obj:'肩膀',
    desc :'肩上來了一位客人，把頭歪過去夾住它，鬆開低頭太久的脖子。',
    steps:['肩膀放鬆，頭往一側肩膀歪','耳朵靠近肩膀，停住三秒','左右輪流，一共六次'],
    flower:{layers:[{n:7,s:'swirl',st:'line'},{n:7,s:'swirl',k:.62,r:20,st:'fill'}], ctr:'dot'}, actionHTML:'' },
  { id:'desk',    cat:'posture', color:'butter', name:'起身', obj:'桌子',
    desc :'雙手撐桌站起來，離開座位走一走。',
    steps:['雙手撐著桌面','慢慢站起來'],
    flower:{layers:[{n:20,s:'narrow',st:'fill'},{n:20,s:'narrow',k:.8,r:9,st:'line'}], ctr:'seed'}, actionHTML:'' },

  { id:'twist',   cat:'stretch', color:'butter', name:'轉體', obj:'腰背',
    desc :'上半身慢慢左右轉，鬆開久坐僵硬的腰背。',
    steps:['坐正，雙手抱在胸前','上半身慢慢轉向左，再轉向右'],
    flower:{layers:[{n:16,s:'narrow',st:'line'},{n:16,s:'narrow',k:.7,r:11.25,st:'fill'}], ctr:'dot'}, actionHTML:'' },
  { id:'keys',    cat:'stretch', color:'pink',   name:'鬆指', obj:'鍵盤',
    desc :'張開、握拳、甩甩手指，照顧打字的雙手。',
    steps:['手掌用力張開','握拳，再張開，重複五次'],
    flower:{layers:[{n:4,s:'round',k:.95,st:'fill'},{n:4,s:'round',k:.95,r:45,st:'line'}], ctr:'dot'}, actionHTML:'' },
  { id:'wrist',   cat:'stretch', color:'sky',    name:'轉腕', obj:'手腕',
    desc :'手腕畫圓，正轉十圈、反轉十圈。',
    steps:['手腕慢慢畫圓','正轉十圈、反轉十圈'],
    flower:{layers:[{n:12,s:'almond',st:'line'},{n:6,s:'almond',k:.75,r:15,st:'fill'},{n:6,s:'almond',k:.45,r:45,st:'dots'}], ctr:'stamen'}, actionHTML:'' },

  { id:'breath',  cat:'daily',   color:'mint',   name:'吐納', obj:'胸口',
    desc :'吸四拍、停四拍、吐六拍，讓呼吸慢下來。',
    steps:['吸氣四拍','停住四拍','吐氣六拍'], words:['吸','停','吐'],
    flower:{layers:[{n:6,s:'round',st:'line'},{n:6,s:'round',k:.66,r:30,st:'dots'},{n:6,s:'round',k:.36,st:'line'}], ctr:'ring'}, actionHTML:'' },
  { id:'water',   cat:'daily',   color:'lav',    name:'飲水', obj:'杯子',
    desc :'舉起杯子喝一口水，順便讓手離開鍵盤。',
    steps:['拿起桌上的杯子','慢慢喝一口水'],
    flower:{layers:[{n:4,s:'fan',st:'fill'},{n:4,s:'almond',k:.7,r:45,st:'line'}], ctr:'ring'}, actionHTML:'' },
  { id:'pen',     cat:'daily',   color:'peach',  name:'執筆', obj:'筆',
    desc :'用筆在空中寫字，活動手腕與專注力。',
    steps:['拿起筆，在空中畫 ∞','讓手腕跟著慢慢轉'],
    flower:{layers:[{n:3,s:'almond',k:1.12,st:'line'},{n:3,s:'narrow',k:.85,r:60,st:'fill'}], ctr:'stamen'}, actionHTML:'' },
];

/* 馬卡龍色（可以改色碼） */
const COLORS = { pink:'#F2BCD2', mint:'#AEE3DA', lav:'#C9B8F0', butter:'#F2E2A0', sky:'#B6D4F2', peach:'#F7C4AE', pistachio:'#BDE3B4' };   // 和眼球遊戲同一組

/* 其他設定 */
const SETTINGS = {
  exit       : 'close',  // 按「結束休行」：'close' = 關閉整個分頁（瀏覽器不允許時改顯示 [D1][D2]）
  background : 'auto',   // 結束畫面底色：'auto' = 跟著遊戲畫面；也可以直接填色碼，例如 '#ffffff'
  codexWave  : 0.35,     // 圖鑑頁的網點漣漪強度（1 = 跟結束畫面一樣，越小越淡）
};
/* ═════════════════════  以下不用改  ═════════════════════ */


/* ---------- 花 ---------- */
const P = {
  almond:'M0 0C-12 -12 -10 -32 0 -42C10 -32 12 -12 0 0Z',
  round :'M0 0C-17 -9 -16 -34 0 -36C16 -34 17 -9 0 0Z',
  narrow:'M0 0C-4.5 -14 -3.5 -30 0 -42C3.5 -30 4.5 -14 0 0Z',
  notch :'M0 0C-16 -10 -16 -32 -6 -37L0 -31L6 -37C16 -32 16 -10 0 0Z',
  swirl :'M0 0C-12 -6 -20 -26 -9 -41C0 -32 7 -15 0 0Z',
  fan   :'M0 0C-14 -12 -22 -28 -16 -38Q0 -46 16 -38C22 -28 14 -12 0 0Z',
};
LEVELS.forEach((l,i)=>{ l.no=i+1; l.c=COLORS[l.color]||COLORS.mint; });
const catOf = l => CATEGORIES.find(c=>c.id===l.cat) || {name:''};

function center(type, sw){
  const s=`stroke="currentColor" stroke-width="${sw}"`;
  switch(type){
    case 'ring':   return `<circle r="7" style="fill:var(--xe-cbg)" ${s}/><circle r="2.6" style="fill:currentColor"/>`;
    case 'stamen': { let o=''; for(let i=0;i<7;i++){const a=i/7*Math.PI*2; o+=`<circle cx="${(Math.cos(a)*7.5).toFixed(2)}" cy="${(Math.sin(a)*7.5).toFixed(2)}" r="1.5" style="fill:currentColor"/>`;}
                     return o+`<circle r="3.4" style="fill:var(--lc)" ${s}/>`; }
    case 'seed':   { let o=`<circle r="12" style="fill:var(--xe-cbg)" ${s}/><circle r="1.8" style="fill:currentColor"/>`;
                     for(let i=0;i<6;i++){const a=i/6*Math.PI*2; o+=`<circle cx="${(Math.cos(a)*6.5).toFixed(2)}" cy="${(Math.sin(a)*6.5).toFixed(2)}" r="1.7" style="fill:currentColor"/>`;} return o; }
    case 'orb':    return `<circle r="11" style="fill:var(--lc);opacity:.35"/><circle r="6.5" style="fill:var(--lc)" ${s}/><circle cx="2" cy="-2" r="1.6" style="fill:currentColor"/>`;
    default:       return `<circle r="3.8" style="fill:currentColor"/>`;
  }
}
function flower(lv, o={}){
  const size=o.size||100, sw=(o.px||1.5)/(size/100), base=o.delay||0, f=lv.flower;
  const dots = o.ink==='k' ? 'url(#xe-dk)' : 'url(#xe-dw)';
  let out='';
  f.layers.forEach((ly,li)=>{
    const k=ly.k||1, r0=ly.r||0, fill = ly.st==='fill'?'var(--lc)': ly.st==='dots'?dots:'none';
    for(let i=0;i<ly.n;i++){
      const d=(base+li*.3+i*(.5/ly.n)).toFixed(3);
      out+=`<g transform="rotate(${r0+i*360/ly.n}) scale(${k})"><path class="xe-p" pathLength="1" d="${P[ly.s]}" style="fill:${fill};--d:${d}" stroke-width="${(sw/k).toFixed(3)}"/></g>`;
    }
  });
  out+=`<g class="xe-ctr" style="--d:${(base+f.layers.length*.3+.3).toFixed(2)}">${center(f.ctr, sw)}</g>`;
  return `<svg class="xe-fl${o.bloom?' xe-bloom':''}" viewBox="-50 -50 100 100" width="${size}" height="${size}" style="--lc:${lv.c}" aria-hidden="true">${out}</svg>`;
}
function bud(size){
  const sw=(1.2/(size/100)).toFixed(2);
  return `<svg class="xe-fl" viewBox="-50 -50 100 100" width="${size}" height="${size}" aria-hidden="true" fill="none">
    <path d="M0 20V40" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round"/>
    <path d="M0 31C6 27 12 27 16 23" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round"/>
    <path d="M0 20C-14 10 -12 -10 0 -24C12 -10 14 10 0 20Z" stroke="currentColor" stroke-width="${sw}" stroke-dasharray="3 3"/>
    <path d="M0 20C-5 8 -4 -6 0 -14" stroke="currentColor" stroke-width="${sw}" opacity=".6" stroke-linecap="round"/></svg>`;
}

/* ---------- 動作動畫（背面） ---------- */
const INF='M100 100C80 60 40 60 40 100C40 140 80 140 100 100C120 60 160 60 160 100C160 140 120 140 100 100Z';
const EYE='M28 100Q100 38 172 100Q100 162 28 100Z';
/* 凝眸：照眼球遊戲的畫法──網點光球（白 → 馬卡龍 → 小網點）＋右上角那對網點眼睛，眨眼時推出網點漣漪 */
function eyeAction(cv, accHex){
  const ctx=cv.getContext('2d'), TAU=Math.PI*2, cs=getComputedStyle(root);
  const toRGB=h=>{const c=parseColor(h)||{r:255,g:255,b:255}; return [c.r,c.g,c.b];};
  const ink=toRGB(cs.getPropertyValue('--xe-ink').trim()), bg=toRGB(cs.getPropertyValue('--xe-bg').trim()), acc=toRGB(accHex), WHITE=[255,253,248];
  const mixc=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k], rgb=(c,a=1)=>`rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`;
  const easeS=k=>.5-.5*Math.cos(Math.PI*k), sm=k=>{k=Math.max(0,Math.min(1,k)); return k*k*(3-2*k);};
  /* 路徑和遊戲一樣：十字 → 對角 → 畫圓 → 無限 → 眨眼 */
  const KEYS=[[.6,0,0],[.8,-1,0],[.35],[1.2,1,0],[.35],[.7,0,0],[.7,0,-1],[.35],[1.2,0,1],[.35],[.7,0,0],
              [.8,-1,-1],[.3],[1.3,1,1],[.3],[.8,1,-1],[.3],[1.3,-1,1],[.3],[.8,0,0]];
  let T=0, prev=[0,0]; const segs=KEYS.map(([d,x,y])=>{ const b=[x??prev[0], y??prev[1]], g={t0:T,t1:T+d,a:prev,b}; T+=d; prev=b; return g; });
  const T1=T, CIRC=3.6, INF=4.2, REST=2, TOTAL=T1+CIRC+INF+REST;
  function path(t){
    if(t<T1){ for(const g of segs) if(t<=g.t1){ const k=easeS((t-g.t0)/(g.t1-g.t0)); return [g.a[0]+(g.b[0]-g.a[0])*k, g.a[1]+(g.b[1]-g.a[1])*k]; } }
    t-=T1; if(t<CIRC){ const q=t/CIRC, r=sm(q/.15)*sm((1-q)/.15), th=TAU*easeS(q); return [Math.sin(th)*r, -Math.cos(th)*r]; }
    t-=CIRC; if(t<INF){ const q=t/INF, a=sm(q/.12)*sm((1-q)/.12), ph=easeS(q); return [Math.sin(ph*TAU)*a, Math.sin(2*ph*TAU)*.75*a]; }
    return [0,0];
  }
  const S=220, C=110, cell=13, start=performance.now(); let look=[0,0], lid=0;
  const step=6.2, c45=Math.SQRT1_2;
  function frame(now){
    if(!cv.isConnected) return; requestAnimationFrame(frame);
    const t=((now-start)/1000)%TOTAL, p=path(t), ox=C+p[0]*74, oy=C+p[1]*62;
    const rt=t-(T1+CIRC+INF);
    lid += ((rt>.25&&rt<.85 ? Math.sin((rt-.25)/.6*Math.PI) : 0) - lid)*.35;
    const ripR = rt>.5 ? (rt-.5)*95 : -99, ripA = rt>.5 ? Math.max(0,1-(rt-.5)/1.4) : 0;
    ctx.setTransform(cv.width/S,0,0,cv.width/S,0,0); ctx.clearRect(0,0,S,S);
    /* 網點光球（45° 網格，和遊戲一樣） */
    const pw=new Path2D(), pa=new Path2D(), pb=new Path2D(), sig=17;
    for(let u=-170;u<=170;u+=step) for(let v=-170;v<=170;v+=step){
      const x=C+(u-v)*c45, y=C+(u+v)*c45, dc=Math.hypot(x-C,y-C); if(dc>106) continue;
      const d2=(x-ox)**2+(y-oy)**2; let I=1.35*Math.exp(-d2/(2*sig*sig));
      const w=(Math.hypot(x-C,y-C)-ripR)/8; const rI=ripA*.75*Math.exp(-w*w); I+=rI;
      I+= .05*(1-dc/106);                                   // 底下淡淡的網點
      const r=step*.5*Math.sqrt(Math.min(I,1.4)); if(r<.35) continue;
      const path2 = I>1.05&&rI<.3 ? pw : (I>.16||rI>.2) ? pa : pb;
      path2.moveTo(x+r,y); path2.arc(x,y,r,0,TAU);
    }
    ctx.fillStyle=rgb(mixc(bg,WHITE,.22)); ctx.fill(pb);
    ctx.fillStyle=rgb(acc); ctx.fill(pa);
    ctx.fillStyle=rgb(WHITE); ctx.fill(pw);
    /* 一對放鬆、半瞇的網點眼睛（同遊戲右上角） */
    const tg=[(ox-C)/74,(oy-C)/62]; look=[look[0]+(tg[0]-look[0])*.18, look[1]+(tg[1]-look[1])*.18];
    const ew=cell*1.7, eh=cell*.62, gap=cell*1.1, cy=C+2, dr=cell*.15;
    for(const side of [-1,1]){
      const ex=C+side*(ew+gap); const dot=(x,y,r,col)=>{ ctx.fillStyle=rgb(bg); ctx.beginPath(); ctx.arc(x,y,r+1.6,0,TAU); ctx.fill(); ctx.fillStyle=col; ctx.beginPath(); ctx.arc(x,y,r,0,TAU); ctx.fill(); };
      const lidCol=rgb(ink,.9);
      if(lid>.85){ for(let i=0;i<=8;i++){ const x=i/8*2-1; dot(ex+x*ew, cy+eh*.5*(1-x*x), dr, lidCol); } continue; }
      for(let i=0;i<=8;i++){ const x=i/8*2-1, s2=1-x*x, yl=eh*s2*.7, yu=-eh*s2*(1-lid)+yl*lid;
        dot(ex+x*ew, cy+yu, dr, lidCol); if(i>0&&i<8) dot(ex+x*ew, cy+yl, dr, lidCol); }
      const open=1-lid; dot(ex+look[0]*ew*.45, cy+eh*.12+look[1]*eh*.25, cell*.34*Math.min(1,open*1.4), rgb(mixc(WHITE,acc,.5),open));
    }
  }
  requestAnimationFrame(frame);
}

function action(lv){
  if(lv.actionHTML) return lv.actionHTML;
  if(lv.id==='eye') return '<canvas class="xe-eyecv" width="440" height="440"></canvas>';
  const w = lv.words || ['吸','停','吐'];
  const A = {
    eye:`<defs><clipPath id="xe-eyeclip"><path d="${EYE}"/></clipPath></defs>
      <g clip-path="url(#xe-eyeclip)"><g class="iris"><circle cx="100" cy="100" r="26" class="af"/><circle cx="100" cy="100" r="11" class="ai"/><circle cx="106" cy="94" r="4" style="fill:var(--xe-bg)"/></g></g>
      <path data-s d="${EYE}"/><g class="orb"><circle cx="100" cy="100" r="15" class="af" opacity=".35"/><circle cx="100" cy="100" r="8" class="af"/></g>`,
    posture:`<path data-s d="M62 70V172M62 132H130M126 132V172"/><path data-s d="M84 128H128V168"/>
      <g class="torso"><path data-s d="M84 128V76"/><circle data-s class="af" cx="84" cy="58" r="14"/></g>`,
    breath:`<circle data-s cx="100" cy="100" r="80" stroke-dasharray="2 9" opacity=".5"/>
      <g class="lung"><circle cx="100" cy="100" r="70" class="af" opacity=".6"/><circle data-s cx="100" cy="100" r="70"/></g>
      <text class="w1" x="100" y="100">${w[0]}</text><text class="w2" x="100" y="100">${w[1]}</text><text class="w3" x="100" y="100">${w[2]}</text>`,
    twist:`<ellipse data-s cx="100" cy="112" rx="58" ry="13" stroke-dasharray="2 8" opacity=".55"/>
      <path data-s d="M100 132L84 174M100 132L116 174M82 132H118"/>
      <g class="tw"><path data-s d="M100 66V132M62 80H138"/><path data-s d="M62 80L74 108L100 98M138 80L126 108L100 98"/></g>
      <g class="hd"><circle data-s class="af" cx="100" cy="48" r="14"/><circle class="ai nose" cx="100" cy="50" r="2.6"/></g>
      <circle class="af" r="6"><animateMotion dur="4s" repeatCount="indefinite" path="M42 112A58 13 0 1 0 158 112A58 13 0 1 0 42 112"/></circle>`,
    stretch:`<circle data-s class="af" cx="100" cy="58" r="14"/><path data-s d="M100 74V132M100 132L84 172M100 132L116 172"/>
      <path class="armL" data-s d="M100 82V126"/><path class="armR" data-s d="M100 82V126"/>`,
    water:`<path data-s d="M40 166H160" opacity=".4"/>
      <g class="cup"><path class="af" d="M81 126H119L116 162H84Z"/><path data-s d="M76 92H124L118 162H82Z"/></g>`,
    rest:`<g class="lid"><path data-s d="M30 100Q100 44 170 100Q100 156 30 100Z"/><circle cx="100" cy="100" r="20" class="af"/><circle cx="100" cy="100" r="8" class="ai"/></g>
      <circle class="zz ai" cx="146" cy="70" r="3"/><circle class="zz ai" cx="156" cy="62" r="4.5"/><circle class="zz ai" cx="168" cy="52" r="6"/>`,
    neck:`<path data-s d="M40 182Q100 144 160 182"/>
      <g class="bl"><circle cx="54" cy="148" r="12" style="fill:#F2E2A0"/><circle data-s cx="54" cy="148" r="12"/><path d="M64 146L72 149L64 152Z" style="fill:#F2BCD2"/><circle class="ai" cx="59" cy="145" r="1.8"/></g>
      <g class="br"><circle cx="146" cy="148" r="12" style="fill:#F2E2A0"/><circle data-s cx="146" cy="148" r="12"/><path d="M136 146L128 149L136 152Z" style="fill:#F2BCD2"/><circle class="ai" cx="141" cy="145" r="1.8"/></g>
      <g class="nk"><path data-s d="M100 152V122"/><circle data-s class="af" cx="100" cy="90" r="32"/>
        <circle class="ai" cx="89" cy="88" r="3.2"/><circle class="ai" cx="111" cy="88" r="3.2"/><path data-s d="M93 102Q100 107 107 102"/>
        <circle cx="82" cy="99" r="5" style="fill:#F2BCD2"/><circle cx="118" cy="99" r="5" style="fill:#F2BCD2"/></g>`,
    phone:`<path data-s d="M40 172H160" opacity=".4"/><g class="ph">
      <g class="front"><rect data-s x="72" y="44" width="56" height="112" rx="13"/><rect class="af" x="80" y="58" width="40" height="80" rx="5"/><circle class="ai" cx="100" cy="147" r="3"/></g>
      <g class="back"><rect class="ai" x="72" y="44" width="56" height="112" rx="13" opacity=".14"/><rect data-s x="72" y="44" width="56" height="112" rx="13"/><circle data-s cx="88" cy="62" r="6"/></g></g>`,
    keys:`<circle class="af" cx="102" cy="134" r="12" opacity=".7"/><rect data-s x="74" y="106" width="56" height="52" rx="22"/>
      <g class="fing"><path data-s d="M84 108V68M97 108V58M110 108V62M122 108V74"/></g><path class="thumb" data-s d="M76 128L56 106"/>`,
    pen:`<path data-s d="${INF}" stroke-dasharray="2 8" opacity=".35"/><path class="trace" pathLength="1" d="${INF}" fill="none" stroke-linecap="round"/>
      <g><g transform="rotate(35)"><rect data-s x="-6" y="-64" width="12" height="50" rx="4"/><path class="af" d="M-6 -14L0 0L6 -14Z"/></g>
        <animateMotion dur="5s" repeatCount="indefinite" path="${INF}" keyPoints="0;1;1" keyTimes="0;0.9;1" calcMode="linear"/></g>`,
    desk:`<g class="body"><circle data-s class="af" cx="100" cy="64" r="14"/><path data-s d="M100 80V128M100 94L76 130M100 94L124 130"/></g>
      <path data-s d="M36 132H164M50 132V176M150 132V176"/>`,
    wrist:`<circle data-s cx="112" cy="100" r="30" stroke-dasharray="2 7" opacity=".45"/><path data-s d="M30 114L106 101"/>
      <g class="hand"><circle class="af" cx="130" cy="100" r="15"/><circle data-s cx="130" cy="100" r="15"/></g>`,
  };
  return `<svg class="xe-a xe-a-${lv.id}" viewBox="0 0 200 200" style="--lc:${lv.c}" aria-hidden="true">${A[lv.id]||''}</svg>`;
}

/* ---------- 收集紀錄（瀏覽器 localStorage） ---------- */
const KEY='xiuxing.codex';
function load(){ try{ return JSON.parse(localStorage.getItem(KEY)||'{}')||{}; }catch(e){ return {}; } }
function save(r){ try{ localStorage.setItem(KEY, JSON.stringify(r)); }catch(e){} }
let rec=load();
const has = id => !!rec[id];
const total = () => LEVELS.filter(l=>has(l.id)).length;
const pad = n => String(n).padStart(2,'0');
const fmtDate = (t,time) => { const d=new Date(t); return `${d.getFullYear()}.${pad(d.getMonth()+1)}.${pad(d.getDate())}`+(time?`　${pad(d.getHours())}:${pad(d.getMinutes())}`:''); };
const esc = s => String(s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---------- 底色：跟著遊戲畫面 ---------- */
function parseColor(str){
  const m=String(str).match(/rgba?\(([^)]+)\)/); if(m){ const v=m[1].split(/[\s,/]+/).map(Number); return {r:v[0],g:v[1],b:v[2],a:v[3]===undefined?1:v[3]}; }
  const h=String(str).replace('#',''); if(/^[0-9a-f]{3,8}$/i.test(h)){ const f=h.length<6?h.split('').map(x=>x+x).join(''):h; return {r:parseInt(f.slice(0,2),16),g:parseInt(f.slice(2,4),16),b:parseInt(f.slice(4,6),16),a:1}; }
  return null;
}
function detectBg(){
  const pick = el => { if(!el||el===root||root.contains(el)) return null; const c=parseColor(getComputedStyle(el).backgroundColor); return c&&c.a>.5?c:null; };
  const pts=[[.5,.5],[.1,.1],[.9,.9]];
  for(const [x,y] of pts){
    for(const el of document.elementsFromPoint(innerWidth*x, innerHeight*y)){ const c=pick(el); if(c) return c; }
  }
  return pick(document.body) || pick(document.documentElement) || {r:255,g:255,b:255,a:1};
}
let theme='dark', inkRGB='243,241,236';
function applyTheme(){
  const bg = SETTINGS.background==='auto' ? detectBg() : (parseColor(SETTINGS.background)||{r:255,g:255,b:255});
  const lum = (0.299*bg.r+0.587*bg.g+0.114*bg.b)/255;
  theme = lum<.5 ? 'dark' : 'light';
  inkRGB = theme==='dark' ? '243,241,236' : '20,20,20';
  const css = `rgb(${bg.r},${bg.g},${bg.b})`, s=root.style;
  s.setProperty('--xe-bg', css);
  s.setProperty('--xe-ink', `rgb(${inkRGB})`);
  s.setProperty('--xe-line', `rgba(${inkRGB},.85)`);
  s.setProperty('--xe-mute', `rgba(${inkRGB},.55)`);
  s.setProperty('--xe-faint', `rgba(${inkRGB},.18)`);
  s.setProperty('--xe-card', `color-mix(in srgb, rgb(${inkRGB}) ${theme==='dark'?10:12}%, ${css})`);
  root.dataset.theme = theme;
  root.querySelector('#xe-dw circle').setAttribute('fill', `rgb(${inkRGB})`);
  drawFields();
}

/* ---------- 網點（真的有大小變化的 halftone） ---------- */
function halftone(cv, blobs, color, step, maxR){
  const ctx=cv.getContext('2d'); ctx.clearRect(0,0,cv.width,cv.height); ctx.fillStyle=color;
  for(let y=step/2; y<cv.height; y+=step){
    for(let x=step/2 + ((y/step|0)%2?step/2:0); x<cv.width; x+=step){
      let v=0; for(const b of blobs){ const d=Math.hypot(x-b.x,y-b.y); v=Math.max(v,(1-d/b.r)*(b.k||1)); }
      if(v<=0) continue; const r=maxR*Math.pow(Math.min(v,1),1.15); if(r<.45) continue;
      ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
    }
  }
}
function drawFields(){ field.setColors(`rgba(${inkRGB},${theme==='dark'?.55:.5})`); }

/* ---------- 會動的網點場：光波＋滑鼠互動 ---------- */
const field=(()=>{
  /* 背景是一層很細的噪點顆粒；光波和滑鼠經過時，那一圈顆粒會亮起來、帶上這關的顏色 */
  const W=1920, H=1080, reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const GRAIN = { base:[.035,.16], spark:[.22,.16] };   // 顆粒密度 [最少, 角落額外增加]，數字越大越密
  let ctx=null, raf=0, waves=[], mouse=null, mouseS=0, auto=null, lastAuto=0, gain=1, gainT=1;
  let ink='rgba(243,241,236,.5)', acc=[174,227,218], base=null, spark=null, tinted=null, fx=null, fctx=null;
  const now=()=>performance.now()/1000;
  const mk=()=>{ const c=document.createElement('canvas'); c.width=W; c.height=H; return c; };
  function grain([d0,d1]){
    const c=mk(), g=c.getContext('2d'), img=g.createImageData(W,H), d=img.data;
    const blobs=[{x:60,y:1060,r:900},{x:1880,y:40,r:800}];
    for(let y=0;y<H;y++) for(let x=0;x<W;x++){
      let v=0; for(const bb of blobs){ const dx=x-bb.x, dy=y-bb.y; v=Math.max(v,1-Math.sqrt(dx*dx+dy*dy)/bb.r); }
      if(Math.random() < d0+d1*v*v){ const i=(y*W+x)*4; d[i]=d[i+1]=d[i+2]=255; d[i+3]=70+Math.random()*185; }
    }
    g.putImageData(img,0,0); return c;
  }
  function tint(src,color){ const c=mk(), g=c.getContext('2d'); g.drawImage(src,0,0); g.globalCompositeOperation='source-in'; g.fillStyle=color; g.fillRect(0,0,W,H); return c; }
  const A=(a)=>`rgba(${acc[0]},${acc[1]},${acc[2]},${a})`;
  function draw(){
    const t=now();
    if(auto && t-lastAuto>auto.every){ lastAuto=t; wave(auto.x,auto.y,auto.s); }
    waves=waves.filter(w=>t-w.t0<w.life);
    mouseS+=((mouse?1:0)-mouseS)*.08; gain+=(gainT-gain)*.14;
    ctx.clearRect(0,0,W,H); ctx.drawImage(tinted,0,0);
    if(!waves.length && mouseS<.01) return;
    fctx.globalCompositeOperation='source-over'; fctx.clearRect(0,0,W,H);
    for(const w of waves){
      const age=t-w.t0, R=age*w.speed, a=Math.min(1, w.s*Math.pow(1-age/w.life,1.3)*gain);
      const i0=Math.max(0,R-w.width*2), o=R+w.width*2, gr=fctx.createRadialGradient(w.x,w.y,i0,w.x,w.y,o);
      gr.addColorStop(0,A(0)); gr.addColorStop(.5,A(a)); gr.addColorStop(1,A(0));
      fctx.fillStyle=gr; fctx.fillRect(w.x-o,w.y-o,o*2,o*2);
    }
    if(mouse && mouseS>.01){
      const gr=fctx.createRadialGradient(mouse.x,mouse.y,0,mouse.x,mouse.y,190);
      gr.addColorStop(0,A(.85*mouseS*gain)); gr.addColorStop(1,A(0));
      fctx.fillStyle=gr; fctx.fillRect(mouse.x-190,mouse.y-190,380,380);
    }
    fctx.globalCompositeOperation='destination-in'; fctx.drawImage(spark,0,0);
    ctx.drawImage(fx,0,0);
  }
  function loop(){ draw(); raf=requestAnimationFrame(loop); }
  function wave(x=959,y=365,s=1){ if(reduce) return; waves.push({x,y,s,t0:now(),speed:480,width:44,life:3.6}); if(waves.length>7) waves.shift(); }
  return {
    start(){
      if(!ctx){ ctx=$('xe-field').getContext('2d'); base=grain(GRAIN.base); spark=grain(GRAIN.spark); tinted=tint(base,ink); fx=mk(); fctx=fx.getContext('2d'); }
      if(reduce){ draw(); return; } if(!raf) loop();
    },
    stop(){ cancelAnimationFrame(raf); raf=0; },
    wave, setMouse(m){ mouse=m; },
    setAuto(a){ auto=a; lastAuto=now(); },
    setGain(v){ gainT=v; },
    setColors(i,a){
      if(i && i!==ink){ ink=i; if(base) tinted=tint(base,ink); }
      if(a){ const c=parseColor(a); if(c) acc=[c.r,c.g,c.b]; }
      if(reduce&&ctx) draw();
    },
  };
})();
function drawDisk(cv, color){
  const ctx=cv.getContext('2d'), c=cv.width/2; ctx.clearRect(0,0,cv.width,cv.width); ctx.fillStyle=color;
  const step=10;
  for(let y=step/2;y<cv.height;y+=step) for(let x=step/2+((y/step|0)%2?step/2:0);x<cv.width;x+=step){
    const d=Math.hypot(x-c,y-c); let v = d<c ? Math.sin(Math.PI*Math.min(d/c,1)) : 0;   // 中間淡、外圈淡、中段最密
    v*=d<c*.35? d/(c*.35):1; const r=4.2*Math.pow(v,1.3); if(r<.5) continue;
    ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
  }
}
function drawBar(ratio, color){
  const cv=$('xe-barCv'), ctx=cv.getContext('2d'), W=cv.width, H=cv.height, fw=Math.round(W*ratio);
  ctx.clearRect(0,0,W,H); if(fw<=0) return;
  ctx.fillStyle=color; const step=7;
  for(let x=step/2; x<fw; x+=step){
    const t=x/fw, r=step*.56*(1-0.88*Math.pow(t,0.9));       // 從起點的大網點，漸漸變小到目前進度
    if(r<.4) continue;
    for(let y=step/2 + ((x/step|0)%2?step/2:0); y<H; y+=step){ ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill(); }
  }
}

/* ---------- 建立畫面 ---------- */
function ripplesSVG(){
  const cx=959, cy=167+48+150; let c='';
  for(let r=340;r<1400;r+=80) c+=`<circle cx="${cx}" cy="${cy}" r="${r}"/>`;
  for(let k=0;k<3;k++) c+=`<circle class="xe-rip" cx="${cx}" cy="${cy}" r="300" vector-effect="non-scaling-stroke" style="--k:${k}"/>`;
  return `<svg class="xe-ripples" viewBox="0 0 1920 1080" aria-hidden="true">${c}</svg>`;
}
const FLIP_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3"/><path d="M18 3v4h-4M6 21v-4h4"/></svg>';

const root=document.createElement('div');
root.id='xe-root'; root.setAttribute('role','dialog');
root.innerHTML=`
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <pattern id="xe-dw" width="3.2" height="3.2" patternUnits="userSpaceOnUse"><circle cx="1.6" cy="1.6" r=".85" fill="#f3f1ec"/></pattern>
  <pattern id="xe-dk" width="3.2" height="3.2" patternUnits="userSpaceOnUse"><circle cx="1.6" cy="1.6" r=".85" fill="#1a1a1a"/></pattern>
</defs></svg>
<div class="xe-stage">
  <canvas class="xe-ht" id="xe-field" width="1920" height="1080"></canvas>
  <section class="xe-screen" id="xe-end">
    <div class="xe-layer" id="xe-fps"></div>
    <div class="xe-box xe-endbox">
      <div class="xe-emb"><div class="xe-glow"></div><canvas class="xe-disk" id="xe-eDisk" width="440" height="440"></canvas>
        <div class="xe-orbit"><i class="xe-orb"></i></div>
        <div class="xe-flwrap xe-breathe xe-slowspin" id="xe-eFl"></div></div>
      <div class="xe-title" id="xe-eTitle"></div>
      <div class="xe-sub" id="xe-eSub"></div>
      <div class="xe-dotline"></div>
      <span class="xe-m xe-m-tl" id="xe-eNo"></span><span class="xe-m xe-m-tr" id="xe-eCnt"></span>
    </div>
    <button class="xe-btn" id="xe-bExit"  style="left:628px;top:803px"></button>
    <button class="xe-btn" id="xe-bCodex" style="left:986px;top:803px"></button>
  </section>

  <section class="xe-screen" id="xe-codex">
    <div class="xe-ctitle"><span id="xe-tTitle"></span><small id="xe-tSub"></small></div>
    <div class="xe-prog"><div class="xe-prog-h"><span id="xe-tProg"></span><b id="xe-pCnt"></b></div>
      <div class="xe-bar"><canvas id="xe-barCv" width="795" height="26"></canvas></div></div>
    <button class="xe-btn xe-close" id="xe-bClose"></button>
    <div class="xe-flip" id="xe-flip">
      <div class="xe-flipper">
        <div class="xe-face xe-ff">
          <div class="xe-emb"><div class="xe-glow"></div><canvas class="xe-disk" id="xe-dDisk" width="440" height="440"></canvas><div class="xe-flwrap xe-slowspin" id="xe-dFl"></div></div>
          <div class="xe-dname" id="xe-dName"></div><div class="xe-times" id="xe-dTimes"></div>
          <span class="xe-m xe-m-tl" id="xe-dCat"></span><span class="xe-m xe-m-tr" id="xe-dNo"></span>
        </div>
        <div class="xe-face xe-fb">
          <span class="xe-m xe-m-tl" id="xe-bLabel"></span><span class="xe-m xe-m-tr" id="xe-bNo"></span>
          <div class="xe-act"><canvas class="xe-disk" id="xe-bDisk" width="440" height="440"></canvas><div id="xe-bAct" style="display:contents"></div></div>
          <ol class="xe-steps" id="xe-bSteps"></ol>
        </div>
      </div>
      <button class="xe-flipbtn" id="xe-bFlip"></button>
    </div>
    <div class="xe-desc" id="xe-desc"><div class="xe-obj" id="xe-dObj"></div><p id="xe-dDesc"></p></div>
    <div class="xe-legend"><span><i></i><em id="xe-tLgDone" style="font-style:normal"></em></span><span><i class="lg-todo"></i><em id="xe-tLgTodo" style="font-style:normal"></em></span></div>
    <div class="xe-scroll" id="xe-scroll"><div class="xe-gridin" id="xe-gridin"><div id="xe-cats"></div><div class="xe-grid" id="xe-grid"></div></div></div>
  </section>

  <section class="xe-screen xe-bye" id="xe-bye"><div id="xe-byeFl"></div><h2 id="xe-tBye"></h2><p id="xe-tByeSub"></p></section>
</div>`;

const $ = id => root.querySelector('#'+id);
const stage = root.querySelector('.xe-stage');
const CALM=SETTINGS.codexWave, GRID_TOP=14, GRID_BOTTOM=150;   // 捲到最底時，最後一排下方的空白
let current=null, sel=null, from='end', opts={}, mounted=false;

function fillStaticText(){
  $('xe-bExit').textContent=TEXT.btnExit; $('xe-bCodex').textContent=TEXT.btnCodex;
  $('xe-tTitle').textContent=TEXT.codexTitle; $('xe-tSub').textContent=TEXT.codexSub;
  $('xe-tProg').textContent=TEXT.progress; $('xe-bClose').textContent=TEXT.close;
  $('xe-bLabel').textContent=TEXT.backLabel;
  $('xe-tLgDone').textContent=TEXT.legendDone; $('xe-tLgTodo').textContent=TEXT.legendTodo;
  $('xe-tBye').textContent=TEXT.byeTitle; $('xe-tByeSub').textContent=TEXT.byeSub;
}
function mount(){
  if(mounted) return; mounted=true;
  loadFonts(); document.body.appendChild(root); fillStaticText();
  addEventListener('resize', fit);
  $('xe-bExit').onclick  = exit;
  $('xe-bCodex').onclick = () => openCodex(current && current.id, 'end');
  $('xe-bClose').onclick = closeCodex;
  $('xe-bFlip').onclick  = () => setFlip(!$('xe-flip').classList.contains('xe-back'));
  const toStage=e=>{ const r=stage.getBoundingClientRect(), k=r.width/1920; return {x:(e.clientX-r.left)/k, y:(e.clientY-r.top)/k}; };
  stage.addEventListener('pointermove', e=>field.setMouse(toStage(e)));
  stage.addEventListener('pointerleave', ()=>field.setMouse(null));
  stage.addEventListener('pointerdown', e=>{ const p=toStage(e); field.wave(p.x,p.y,1); });   // 點畫面任何地方都會推出一圈光波
  document.addEventListener('keydown', e=>{
    if(!root.classList.contains('xe-show')) return;
    e.stopPropagation();                                   // 結束畫面打開時，按鍵不會傳到後面的遊戲
    if(e.key==='Escape' && $('xe-codex').classList.contains('xe-on')){ e.preventDefault(); closeCodex(); }
  }, true);
}
function loadFonts(){ /* 字體統一用宙黑體，由 xiuxingEnd.css 載入本機檔案 */ }
function fit(){ const k=Math.min(innerWidth/1920, innerHeight/1080); stage.style.transform=`translate(-50%,-50%) scale(${k})`; }
function accent(lv){ root.style.setProperty('--xe-accent', lv.c); field.setColors(null, lv.c); }
function open(){ mount(); applyTheme(); fit(); field.start(); root.classList.add('xe-show'); requestAnimationFrame(()=>requestAnimationFrame(()=>root.classList.add('xe-in'))); }
function hide(){ root.classList.remove('xe-in'); setTimeout(()=>{ root.classList.remove('xe-show'); field.stop(); }, 600); }
function screen(id){ root.querySelectorAll('.xe-screen').forEach(s=>s.classList.remove('xe-on')); const el=$(id); void el.offsetWidth; el.classList.add('xe-on'); }

function ambient(lv){
  let h='';
  for(let i=0;i<40;i++){
    const s=(1.5+Math.random()*3.5).toFixed(1), c=i%4===0?lv.c:Object.values(COLORS)[i%6], useInk=i%3!==0;
    h+=`<i class="xe-pt" style="left:${(Math.random()*1920)|0}px;width:${s}px;height:${s}px;background:${useInk?'var(--xe-ink)':c};--o:${(.25+Math.random()*.45).toFixed(2)};--t:${(14+Math.random()*16).toFixed(1)}s;--dl:${(-Math.random()*26).toFixed(1)}s;--dx:${(Math.random()*160-80)|0}px"></i>`;
  }
  h='';
  const shape=P[lv.flower.layers[0].s];
  for(let i=0;i<9;i++){
    const sz=(18+Math.random()*18)|0, filled=i%3!==0;
    h+=`<span class="xe-fp" style="left:${(80+Math.random()*1760)|0}px;--o:${filled?.8:.5};--t:${(16+Math.random()*12).toFixed(1)}s;--dl:${(i*2.1+Math.random()).toFixed(1)}s;--dx:${(Math.random()*300-150)|0}px">
      <svg viewBox="-25 -46 50 50" width="${sz}" height="${sz}"><path d="${shape}" style="fill:${filled?lv.c:'none'};stroke:${filled?'none':'var(--xe-ink)'}" stroke-width="1.6"/></svg></span>`;
  }
  $('xe-fps').innerHTML=h;
}

/* ---------- 結束畫面 ---------- */
function complete(id){
  const lv=LEVELS.find(l=>l.id===id);
  if(!lv){ console.warn('[XiuxingEnd] 找不到關卡：', id, '（請確認 LEVELS 裡有這個 id）'); return; }
  const now=Date.now(), r=rec[id];
  rec[id]={count:(r?r.count:0)+1, first:r?r.first:now, last:now}; save(rec);
  current=lv; mount(); accent(lv);
  $('xe-eFl').innerHTML = flower(lv,{size:250, px:1.6, bloom:true, delay:.45});
  drawDisk($('xe-eDisk'), lv.c);
  $('xe-eTitle').innerHTML = [...TEXT.endTitle].map((ch,i)=>`<span style="--i:${i}">${esc(ch)}</span>`).join('');
  $('xe-eSub').innerHTML = `${esc(TEXT.endGot)} ・ <b>${esc(lv.name)}</b>`;
  $('xe-eNo').innerHTML = `<span class="xe-n">No.${pad(lv.no)}</span>`;
  $('xe-eCnt').innerHTML = `${esc(TEXT.endCount)}　<b>${pad(total())}</b> <span class="xe-n">/ ${pad(LEVELS.length)}</span>`;
  ambient(lv); open(); screen('xe-end');
  field.setGain(1); field.setAuto(null); setTimeout(()=>field.wave(959,387,1.7), 500);   // 花開時的第一道光波
  setTimeout(()=>field.setAuto({x:959,y:365,s:.8,every:5}), 600);      // 之後像呼吸一樣，每 5 秒一道
}
function exit(){
  if(opts.onExit) return opts.onExit(current);
  if(opts.exitUrl) { location.href=opts.exitUrl; return; }
  if(SETTINGS.exit==='close'){
    try{ window.close(); }catch(e){}
    setTimeout(()=>{ if(!window.closed) bye(); }, 300);
  } else hide();
}
function bye(){
  $('xe-byeFl').innerHTML = current ? flower(current,{size:150, px:1.4, bloom:true}) : '';
  screen('xe-bye');
}

/* ---------- 圖鑑 ---------- */
const cardPos = i => ({x:(i%3)*282, y:Math.floor(i/3)*231});
function openCodex(focusId, src){
  from=src||'alone'; if(from==='alone'){ current=null; open(); }
  field.setGain(CALM); field.setAuto(null); field.wave(486,474,1.3);
  const n=total();
  $('xe-pCnt').innerHTML = `${pad(n)} <i>/ ${pad(LEVELS.length)}</i>`;
  drawBar(n/LEVELS.length, `rgb(${inkRGB})`);
  $('xe-cats').innerHTML = CATEGORIES.map((c,i)=>{
    const first=LEVELS.findIndex(l=>l.cat===c.id); if(first<0) return '';
    return `<div class="xe-cat" style="top:${GRID_TOP+Math.floor(first/3)*231+90}px;transform:translateY(-50%);--c:${LEVELS[first].c}"><i></i><span>${esc(c.name)}</span></div>`;
  }).join('');
  const rows=Math.ceil(LEVELS.length/3), gh=rows*231-50;
  $('xe-grid').style.height=gh+'px';
  $('xe-gridin').style.height=(GRID_TOP+gh+GRID_BOTTOM)+'px';   // 最下面留和上面一樣的空白
  $('xe-scroll').scrollTop=0;
  const g=$('xe-grid'); g.innerHTML='<div class="xe-tip" id="xe-tip"></div>';
  LEVELS.forEach((lv,i)=>{
    const p=cardPos(i), el=document.createElement('div');
    el.className='xe-card'; el.dataset.id=lv.id;
    el.style.cssText=`left:${p.x}px;top:${p.y}px;--c:${lv.c};--k:${i}`;
    if(has(lv.id)){
      el.classList.add('xe-done');
      el.innerHTML=`<span class="xe-no">${pad(lv.no)}</span>${flower(lv,{size:84, px:1.2})}<span>${esc(lv.name)}</span>`+
        (current&&lv.id===current.id?'<span class="xe-new">NEW</span>':'');
      el.onclick=()=>select(lv);
    } else {
      el.classList.add('xe-todo'); el.innerHTML=`<span class="xe-no">${pad(lv.no)}</span>${bud(70)}<span>${esc(TEXT.todoCard)}</span>`;
      el.onmouseenter=()=>tip(i,true); el.onmouseleave=()=>tip(i,false);
    }
    g.appendChild(el);
  });
  const first=LEVELS.find(l=>l.id===focusId&&has(l.id)) || LEVELS.find(l=>has(l.id));
  if(first) select(first); else emptyDetail();
  screen('xe-codex');
}
function tip(i,on){
  const t=$('xe-tip'), p=cardPos(i);
  if(on){ t.textContent=TEXT.todoTip; t.style.left=(p.x+116)+'px';
    const down = p.y - $('xe-scroll').scrollTop < 40;            // 太靠上會被切到，就改顯示在卡片下方
    t.style.top=(down? p.y+181 : p.y)+'px'; t.classList.toggle('xe-tipdown', down); }
  t.classList.toggle('xe-tipon', on);
}
function setFlip(back, silent){
  if(!silent) field.wave(486,474,1.1);
  $('xe-flip').classList.toggle('xe-back', back);
  $('xe-bFlip').innerHTML = FLIP_ICON + esc(back?TEXT.flipToFront:TEXT.flipToBack);
}
function select(lv){
  const cel=root.querySelector(`.xe-card[data-id="${lv.id}"]`);
  if(sel && sel!==lv && cel){                                     // 從點的那張卡片發出光波
    const r=cel.getBoundingClientRect(), sr=stage.getBoundingClientRect(), k=sr.width/1920;
    field.wave((r.left+r.width/2-sr.left)/k, (r.top+r.height/2-sr.top)/k, 1.1);
  }
  sel=lv; accent(lv); setFlip(false,true); $('xe-bFlip').hidden=false;
  const r=rec[lv.id];
  $('xe-dFl').innerHTML = flower(lv,{size:270, px:1.6, bloom:true, delay:.1});
  drawDisk($('xe-dDisk'), lv.c); drawDisk($('xe-bDisk'), lv.c);
  $('xe-dName').textContent = lv.name;
  $('xe-dCat').textContent = catOf(lv).name;
  $('xe-dNo').innerHTML = $('xe-bNo').innerHTML = `<span class="xe-n">No.${pad(lv.no)}</span>`;
  $('xe-dTimes').innerHTML = `${esc(TEXT.timesBefore)} <b>${r.count}</b> ${esc(TEXT.timesAfter)}`;
  $('xe-bAct').innerHTML = action(lv);
  if(lv.id==='eye' && !lv.actionHTML) eyeAction($('xe-bAct').parentNode.querySelector('.xe-eyecv'), lv.c);
  $('xe-bSteps').innerHTML = (lv.steps||[]).slice(0,3).map((s,i)=>`<li data-n="${i+1}" style="--i:${i}">${esc(s)}</li>`).join('');
  $('xe-dObj').innerHTML = `${esc(TEXT.objLabel)} <b>${esc(lv.obj)}</b>`;
  $('xe-dDesc').textContent = lv.desc;
  ['xe-dName','xe-desc'].forEach(id=>{ const e=$(id); e.classList.remove('xe-swap'); void e.offsetWidth; e.classList.add('xe-swap'); });
  root.querySelectorAll('.xe-card').forEach(c=>c.classList.toggle('xe-sel', c.dataset.id===lv.id));
}
function emptyDetail(){
  setFlip(false,true); $('xe-bFlip').hidden=true;
  $('xe-dFl').innerHTML=bud(200); $('xe-dName').textContent=TEXT.emptyName;
  ['xe-dCat','xe-dNo','xe-dTimes'].forEach(id=>$(id).textContent='');
  $('xe-dDisk').getContext('2d').clearRect(0,0,440,440);
  $('xe-dObj').textContent=TEXT.legendTodo; $('xe-dDesc').textContent=TEXT.emptyDesc;
}
function closeCodex(){
  if(opts.onCloseCodex) return opts.onCloseCodex();
  if(from==='end') exit(); else hide();   // 從結束畫面進來：按「關閉」也是結束整個頁面；從首頁單獨打開：只關掉圖鑑
}

/* ---------- 對外 API ---------- */
window.XiuxingEnd = {
  init(o){ opts=o||{}; if(opts.background) SETTINGS.background=opts.background; if(opts.exit) SETTINGS.exit=opts.exit; },
  complete,                               // XiuxingEnd.complete('eye')
  openCodex:(id)=>openCodex(id,'alone'),  // 首頁也可以單獨打開圖鑑
  hide,
  wave:(x,y,s)=>field.wave(x,y,s),     // 也可以自己觸發光波（座標以 1920×1080 為準）
  reset(){ rec={}; save(rec); },
  _seed(ids){ const t=Date.now(); ids.forEach((id,i)=>rec[id]={count:1+(i*7)%5, first:t-86400000*(ids.length-i), last:t}); save(rec); },
  TEXT, LEVELS, CATEGORIES,
};
})();
