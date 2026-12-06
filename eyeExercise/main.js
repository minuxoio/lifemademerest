(()=>{
/* =====================================================================
   休行觀鳥｜眼球運動
   坐在樹林裡，頭不動，眼睛跟著小鳥飛。
   1 單飛：一隻小鳥從畫面邊緣飛進來，再從另一邊飛出去（三趟，練左右、斜線、上下）
   2 停枝：小鳥一隻一隻飛進來，繞一下停到樹枝上（樹枝在角落和邊緣，練伸展）
   3 群舞：全部飛起來，跟著第一隻繞大圓、畫無限符號
   4 四散：全部往不同方向飛出畫面
   有顏色的那隻就是要跟的那隻；停下來的鳥會變回灰色。
   圖片都在 assets/，換圖直接覆蓋同名檔案（背景透明）。
   ===================================================================== */
const TAU=Math.PI*2;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------------- 可調參數 ---------------- */
const CFG={
  speed:1,           // 整體速度（越小越慢）
  birdScale:.5,      // 小鳥大小（相對圖片）
  readTime:3.6,      // 開場文字停留秒數
  flySpeed:.24,      // 飛行速度：每秒飛過畫面對角線的幾分之幾（越小越慢）
  flapRate:2,        // 每秒拍幾次翅膀（實際會跟著飛行速度變：飛得慢拍得慢）
  cueLead:1.1,       // 邊緣提示亮多久之後小鳥才飛進來（秒）
  danceTime:16,      // 群舞秒數
  leaves:6,          // 同時飄落的葉子數量
  stainSpot:.75,     // 小鳥停下時，腳下樹枝染色的濃度（0~1）
  stainSpread:.22,   // 起飛後顏色擴散到整根樹枝的濃度（保持淺淺的）
  colorCycle:4,      // 開頭單飛的小鳥，每幾秒換一個顏色
  holdColor:1.6,     // 停好之後，顏色（和腳下的染色）先停留幾秒才慢慢變回黑白
  downstroke:.38,    // 拍翅膀時「往下拍」佔一拍的比例（越小越有力）
  branchBounce:1,    // 小鳥停上去、飛走時樹枝晃動的幅度（0 關掉）
};

/* ---------------- 顏色 ---------------- */
const MAC=['#C9B8F0','#BDE3B4','#F7C4AE','#B6D4F2','#F2E2A0','#F2BCD2'];   // 每隻鳥被跟的時候的顏色

/* ---------------- 圖片 ----------------
   小鳥三種，每種 19 幀：12 幀拍翅膀（一個循環）+ 7 幀收翅膀停好。
   同一種鳥每一幀的畫布一樣大、眼睛在同一個位置，換幀時頭不會跳。
   eye：眼睛在圖片裡的位置；foot：停好時身體碰到樹枝的位置                */
const SPECIES={
  bird1:{eye:[108.9,157.3],foot:[199,344]},
  bird2:{eye:[95.4,149.9],foot:[250,340]},
  bird3:{eye:[93.2,135.2],foot:[239,328]},
};
const FLAP_N=12, FOLD_N=7, DOWN_I=6;   // DOWN_I：翅膀往下的那一幀（滑翔、開始收翅膀都從這裡）
const pad=n=>String(n).padStart(2,'0');
const ASSET_NAMES=['branchLeft','branchMid','branchTrunk','branchTop','leafGinkgo_01','leafGinkgo_02','leafOval_01','leafOval_02'];
for(const sp in SPECIES){for(let k=0;k<FLAP_N;k++)ASSET_NAMES.push(sp+'Flap_'+pad(k+1));for(let k=1;k<=FOLD_N;k++)ASSET_NAMES.push(sp+'Fold_'+pad(k))}
const IMG={};let loaded=0;const total=ASSET_NAMES.length;
for(const k of ASSET_NAMES){const im=new Image();im.onload=()=>{loaded++;if(loaded===total)onAssets()};
  im.src=(window.ASSETS&&window.ASSETS[k])||('assets/'+k+'.webp');IMG[k]=im}

/* ---------------- 樹枝擺放（設計稿座標 1920×1080） ----------------
   side：貼齊畫面左邊(L)或右邊(R)，畫面比例不同時樹枝會跟著邊緣走
   perch：這根樹枝上可以停的位置（圖片內的座標）                      */
const BRANCHES=[
  {img:'branchTop',  x:-90,  y:-30, s:.78, flip:true,  side:'L', perch:[[180,193]]},                   // 左上（右上那根翻過來）
  {img:'branchLeft', x:0,    y:364, s:1,   flip:false, side:'L', perch:[[400,198],[620,212]]},         // 左中
  {img:'branchTop',  x:1115, y:0,   s:1,   flip:false, side:'R', perch:[[180,193]]},                   // 右上
  {img:'branchMid',  x:804,  y:369, s:1,   flip:false, side:'R', perch:[[240,431],[850,178],[530,386]]}, // 中下、右
  {img:'branchTrunk',x:1278, y:395, s:1,   flip:false, side:'R', perch:[]},                            // 右下樹幹
];
// 背景：同一批樹枝重複、縮小、變暗、模糊，排出遠近層次
//        [圖, x, y（畫面比例）, 大小, 翻轉, 模糊(px), 透明度]
const BG_FAR=[
  ['branchTrunk',-.14,.10,1.3,true,12,.09],
  ['branchMid',   .26,-.12,.9,true,9,.12],
  ['branchTop',  -.06,.42,.8,false,9,.11],
  ['branchTop',   .60,.26,.7,true,8,.11],
  ['branchLeft',  .52,.64,.9,true,9,.11],
  ['branchMid',   .70,-.20,.7,false,10,.09],
];
const BG_MID=[
  ['branchLeft',  .60,.40,.72,true,3.5,.24],
  ['branchMid',  -.14,.64,.68,false,3,.22],
  ['branchTop',   .27,.02,.62,true,3,.2],
];

/* ---------------- 畫面 ---------------- */
const cv=document.getElementById('cv'),g=cv.getContext('2d');
const bgC=document.createElement('canvas'),bg=bgC.getContext('2d');
let W,H,DPR,S,offY,perches=[];
function layout(){
  DPR=Math.min(2,devicePixelRatio||1);W=innerWidth;H=innerHeight;
  cv.width=Math.round(W*DPR);cv.height=Math.round(H*DPR);g.setTransform(DPR,0,0,DPR,0,0);
  S=Math.min(H/1080,W/1920*1.35);offY=(H-1080*S)/2;
  // 每根樹枝在畫面上的位置，算出停靠點
  perches=[];
  for(const b of BRANCHES){
    const im=IMG[b.img];if(!im.width)continue;
    const w=im.width*b.s*S,h=im.height*b.s*S;
    b.sx=b.side==='L'?b.x*S:W-(1920-b.x)*S;b.sy=offY+b.y*S;b.sw=w;b.sh=h;
    for(const [px,py] of b.perch){
      const lx=b.flip?(im.width-px):px;
      perches.push({x:b.sx+lx*b.s*S,y:b.sy+py*b.s*S,taken:false,br:b});
    }
    // 每根樹枝一張染色用的畫布
    b.bA=0;b.bT=-9;b.ph=Math.random()*9;
    b.px=b.side==='L'?b.sx:b.sx+b.sw; b.py=b.sy+b.sh*.35;   // 樹枝晃動的支點（貼著畫面邊緣那一端）
    b.stC=b.stC||document.createElement('canvas');b.stC.width=Math.ceil(w*DPR);b.stC.height=Math.ceil(h*DPR);b.stX=b.stC.getContext('2d');
  }
  buildBg();
}
function drawBranch(ctx,b){
  const im=IMG[b.img];ctx.save();ctx.translate(b.sx+(b.flip?b.sw:0),b.sy);ctx.scale(b.flip?-1:1,1);
  ctx.drawImage(im,0,0,b.sw,b.sh);ctx.restore();
}
// 背景：深色漸層 + 遠處模糊的樹枝（拿同一批樹枝放大、變暗、模糊，做出樹林的深度）
function buildBg(){
  bgC.width=cv.width;bgC.height=cv.height;bg.setTransform(DPR,0,0,DPR,0,0);
  const gr=bg.createLinearGradient(0,0,0,H);gr.addColorStop(0,'#17171a');gr.addColorStop(1,'#0f0f11');
  bg.fillStyle=gr;bg.fillRect(0,0,W,H);
  for(const layer of[BG_FAR,BG_MID])for(const [k,x,y,sc,fl,bl,al] of layer){
    const im=IMG[k],w=im.width*sc*S,h=im.height*sc*S;
    bg.save();bg.filter=`blur(${bl*S}px)`;bg.globalAlpha=al;bg.translate(x*W+(fl?w:0),y*H);bg.scale(fl?-1:1,1);bg.drawImage(im,0,0,w,h);bg.restore();
  }
}

/* ---------------- 底片顆粒 ---------------- */
const grains=[0,1,2].map(()=>{const c=document.createElement('canvas');c.width=c.height=200;const x=c.getContext('2d'),d=x.createImageData(200,200);
  for(let i=0;i<d.data.length;i+=4){const v=Math.random()*255;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=255}x.putImageData(d,0,0);return c});
let grainPats=null;

/* ---------------- 上色：把灰色的鳥換成馬卡龍色（保留原本的顆粒和亮邊） ---------------- */
const tsc=document.createElement('canvas'),tsx=tsc.getContext('2d');
function tintNow(im,col){   // 畫在共用的小畫布上，馬上拿去用
  if(tsc.width<im.width||tsc.height<im.height){tsc.width=Math.max(tsc.width,im.width);tsc.height=Math.max(tsc.height,im.height)}
  tsx.globalCompositeOperation='source-over';tsx.globalAlpha=1;tsx.clearRect(0,0,tsc.width,tsc.height);
  tsx.drawImage(im,0,0);
  tsx.globalCompositeOperation='color';tsx.fillStyle=col;tsx.fillRect(0,0,im.width,im.height);
  tsx.globalCompositeOperation='screen';tsx.globalAlpha=.18;tsx.fillRect(0,0,im.width,im.height);   // 深色身體也透出一點顏色
  tsx.globalAlpha=1;tsx.globalCompositeOperation='destination-in';tsx.drawImage(im,0,0);
  return tsc;
}
const hex2rgb=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
const rgb2hex=c=>'#'+c.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
function mixHex(a,b,t){const A=hex2rgb(a),B=hex2rgb(b);return rgb2hex(A.map((v,i)=>v+(B[i]-v)*t))}
const rgba=(h,a)=>{const c=hex2rgb(h);return`rgba(${c[0]},${c[1]},${c[2]},${a})`};
function cycleColor(t){const u=t/CFG.colorCycle,i=Math.floor(u),f=u-i,k=f*f*(3-2*f);return mixHex(MAC[i%MAC.length],MAC[(i+1)%MAC.length],k)}

/* ---------------- 樹枝被小鳥的顏色渲染 ----------------
   停下時：腳下那一小塊染上牠的顏色，跟著牠一起慢慢變回黑白
   起飛時：那一點重新亮起來，再慢慢擴散到整根樹枝（保持淺淺的）          */
let stains=[];
function stainLand(p,b){stains.push({br:p.br,x:p.x,y:p.y,col:b.col,r:0,a:0,mode:'spot',bird:b})}
function stainTakeoff(b){
  const s=stains.find(q=>q.bird===b&&q.mode==='spot');if(!s)return;
  s.mode='spread';s.r=Math.min(W,H)*.04;s.a=0;s.t0=T;s.col=b.col;
}
function updateStains(dt){
  for(const s of stains){
    if(s.mode==='spot'){s.r=lerp(s.r,Math.min(W,H)*.085,1-Math.exp(-dt*3));s.a=CFG.stainSpot*smooth((T-(s.t||(s.t=T)))/.45)*Math.min(1,s.bird.tintA*1.15)}
    else{const big=Math.hypot(s.br.sw,s.br.sh)*1.15;s.r+=(big-s.r)*(1-Math.exp(-dt*.35*CFG.speed));s.a=lerp(s.a,CFG.stainSpread,1-Math.exp(-dt*1.5))}
  }
}
function branchAngle(br){   // 樹枝被踩、被蹬的時候晃一下，平常幾乎不動
  const t=T-br.bT;
  return br.bA*Math.exp(-t*3.2)*Math.sin(t*12)+Math.sin(T*.55+br.ph)*.0016;
}
function kickBranch(br,amt){if(!br)return;br.bA=amt*CFG.branchBounce*(br.side==='L'?1:-1);br.bT=T}
function branchXform(ctx,br){const a=branchAngle(br);ctx.translate(br.px,br.py);ctx.rotate(a);ctx.translate(-br.px,-br.py)}
function drawBranches(){
  for(const br of BRANCHES){
    if(!br.sw)continue;
    g.save();branchXform(g,br);
    g.globalAlpha=.95;drawBranch(g,br);g.globalAlpha=1;
    const ss=stains.filter(s=>s.br===br&&s.a>.004);
    if(ss.length&&br.stX){
      const x=br.stX,c=br.stC;
      x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation='source-over';x.globalAlpha=1;x.clearRect(0,0,c.width,c.height);
      x.setTransform(DPR,0,0,DPR,-br.sx*DPR,-br.sy*DPR);      // 用畫面座標畫
      for(const s of ss){
        const rg=x.createRadialGradient(s.x,s.y,0,s.x,s.y,Math.max(1,s.r));
        rg.addColorStop(0,rgba(s.col,s.a));rg.addColorStop(.55,rgba(s.col,s.a*.75));rg.addColorStop(1,rgba(s.col,0));
        x.fillStyle=rg;x.fillRect(br.sx,br.sy,br.sw,br.sh);
      }
      x.globalCompositeOperation='destination-in';drawBranch(x,br);   // 只留在樹枝上
      g.globalCompositeOperation='color';g.drawImage(c,br.sx,br.sy,br.sw,br.sh);
      g.globalCompositeOperation='soft-light';g.globalAlpha=.7;g.drawImage(c,br.sx,br.sy,br.sw,br.sh);
    }
    g.restore();
  }
}

/* ---------------- 路徑工具 ---------------- */
const lerp=(a,b,k)=>a+(b-a)*k, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ease=k=>k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;
const smooth=k=>{k=clamp(k,0,1);return k*k*(3-2*k)};
const angN=a=>Math.atan2(Math.sin(a),Math.cos(a));   // 角度換成 -π~π
const P=(nx,ny)=>[nx*W,ny*H];   // 用畫面比例寫位置（0~1，可以超出畫面）
const diag=()=>Math.hypot(W,H);
// 平滑曲線：穿過每一個點（Catmull-Rom），再換算成「沿著曲線走了多遠」，鳥才會等速飛、不會忽快忽慢
function curve(pts){
  const Q=[pts[0],...pts,pts[pts.length-1]],samp=[];
  for(let i=1;i<Q.length-2;i++){const p0=Q[i-1],p1=Q[i],p2=Q[i+1],p3=Q[i+2];
    for(let k=0;k<28;k++){const t=k/28,t2=t*t,t3=t2*t,f=j=>.5*(2*p1[j]+(-p0[j]+p2[j])*t+(2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t2+(-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t3);
      samp.push([f(0),f(1)])}}
  samp.push(pts[pts.length-1]);
  const cum=[0];for(let i=1;i<samp.length;i++)cum.push(cum[i-1]+Math.hypot(samp[i][0]-samp[i-1][0],samp[i][1]-samp[i-1][1]));
  const L=cum[cum.length-1];
  return{L,at(s){s=clamp(s,0,L);let lo=0,hi=cum.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(cum[m]<s)lo=m;else hi=m}
    const k=(s-cum[lo])/Math.max(1e-6,cum[hi]-cum[lo]),A=samp[lo],B=samp[hi];
    return[lerp(A[0],B[0],k),lerp(A[1],B[1],k),Math.atan2(B[1]-A[1],B[0]-A[0])]}};
}
// 速度：開頭慢慢加速、中間等速、結尾減速（a、d 是加速、減速佔的時間比例）
function profile(k,a,d){
  if(k>=1)return 1;if(k<=0)return 0;
  const vm=1/(1-a/2-d/2);
  if(k<a)return vm*k*k/(2*a);
  const sa=vm*a/2;if(k<1-d)return sa+vm*(k-a);
  const q=k-(1-d);return sa+vm*(1-d-a)+vm*(q-q*q/(2*d));
}
function profileV(k,a,d){const vm=1/(1-a/2-d/2);if(k<a)return vm*k/a;if(k<1-d)return vm;return vm*Math.max(0,1-(k-(1-d))/d)}

/* ---------------- 小鳥 ---------------- */
let birds=[];
const SPECIES_ORDER=['bird1','bird2','bird3','bird1'];   // 第幾隻鳥用哪一種
function newBird(i){return{i,sp:SPECIES_ORDER[i%SPECIES_ORDER.length],x:-999,y:-999,vx:0,vy:0,state:'hidden',col:MAC[i%MAC.length],colCycle:false,tint:0,tintA:0,size:1,
  cv:null,s:0,v:0,perch:null,landed:0,phase:Math.random()*10,alpha:1,
  head:0,mir:true,flipT:-9,flipWait:0,flapPh:Math.random(),flapMul:.92+Math.random()*.16,glideT:1,gliding:false,glideW:0,perchMix:0,flare:0,
  idleNext:0,idle:null}}
const baseSpeed=()=>CFG.flySpeed*diag()*CFG.speed;
/* 飛行：沿著穿過 pts 的平滑曲線飛（座標是眼睛的位置），但速度不是固定的——
   拍翅膀時往前衝一下、滑翔時慢慢變慢、往下俯衝變快、往上爬變慢、急轉彎前先減速，
   要降落時先煞車（抬頭、翅膀快速往前拍），碰到樹枝才收翅膀。                       */
function fly(b,pts,opts={}){
  b.cv=curve(pts);b.s=0;b.state='fly';b.onDone=opts.done||null;b.land=opts.land||null;b.speedMul=opts.speed||1;
  b.v=opts.v0??baseSpeed()*b.speedMul;
  const [x,y,a]=b.cv.at(0);b.x=x;b.y=y;
  if(opts.v0==null){b.head=a;const dx=pts[pts.length-1][0]-pts[0][0];b.mir=Math.abs(Math.cos(a))>.2?Math.cos(a)>0:dx>0}
}
function flyStep(b,dt){
  const cv=b.cv,base=baseSpeed()*b.speedMul,L=cv.L;
  const [,,a1]=cv.at(b.s), look=Math.max(20,base*.4), [,,a2]=cv.at(b.s+look);
  const bend=Math.abs(angN(a2-a1));                                  // 前面要轉多大的彎
  const curvF=clamp(1/(1+bend*1.25),.5,1);
  const grav=clamp(1+.22*Math.sin(a1),.88,1.25);                     // 往下飛快、往上飛慢（畫面 y 往下為正）
  const p=((b.flapPh%1)+1)%1, D=CFG.downstroke;
  const surge=b.gliding?.88:(p<D?1.07:.97);                          // 往下拍的那一下往前衝
  let target=base*curvF*grav*surge;
  b.flare=0;
  if(b.land){const rem=L-b.s,fd=Math.min(W,H)*.2;
    if(rem<fd){const q=rem/fd;b.flare=1-q;target=Math.min(target,base*(.16+.84*q*q))}}
  b.v+=(target-b.v)*(1-Math.exp(-dt*(b.flare?6:2.6)));
  b.s=Math.min(L,b.s+b.v*dt);
  const [x,y,a]=cv.at(b.s);
  b.x=x;b.y=y;b.vx=Math.cos(a)*b.v;b.vy=Math.sin(a)*b.v;
  return b.s>=L;
}
function eyeForPerch(p,face,sp){   // 停在 p 上時，眼睛應該在哪裡（face=1 朝右、-1 朝左）
  const e=SPECIES[sp].eye,f=SPECIES[sp].foot,bs=CFG.birdScale*S;
  const dx=(f[0]-e[0])*bs;      // 圖片朝左：腳在眼睛右邊
  return[face<0?p.x-dx:p.x+dx, p.y-(f[1]-e[1])*bs];
}

/* ---------------- 進場提示：鳥飛進來之前，畫面邊緣先亮一小段 ---------------- */
let cues=[],sched=[];
function later(sec,fn){sched.push({at:T+sec/CFG.speed,fn})}
function cue(pt,col){
  const ox=pt[0]<0?-pt[0]:pt[0]>W?pt[0]-W:0, oy=pt[1]<0?-pt[1]:pt[1]>H?pt[1]-H:0;
  const side=ox>=oy?(pt[0]<0?'L':'R'):(pt[1]<0?'T':'B');
  cues.push({side,x:clamp(pt[0],0,W),y:clamp(pt[1],0,H),col,t0:T});
}
function drawCues(){
  const lead=CFG.cueLead/CFG.speed;
  cues=cues.filter(c=>T-c.t0<lead+1.6);
  for(const c of cues){
    const age=T-c.t0, fin=smooth(age/.4), fout=1-smooth((age-lead-.6)/.8);
    const a=fin*fout*(.8+.2*Math.sin(age*5.5));if(a<=0)continue;
    const vert=c.side==='L'||c.side==='R', len=(vert?H:W)*.24, th=Math.max(7,11*S);
    const cx=vert?(c.side==='L'?th/2:W-th/2):clamp(c.x,len/2,W-len/2), cy=vert?clamp(c.y,len/2,H-len/2):(c.side==='T'?th/2:H-th/2);
    const grad=(col,w)=>{const gr=vert?g.createLinearGradient(0,cy-len*w/2,0,cy+len*w/2):g.createLinearGradient(cx-len*w/2,0,cx+len*w/2,0);
      gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(.5,col);gr.addColorStop(1,'rgba(0,0,0,0)');return gr};
    const bar=(t,w)=>{if(vert)g.fillRect(cx-t/2,cy-len*w/2,t,len*w);else g.fillRect(cx-len*w/2,cy-t/2,len*w,t)};
    // 貼著邊緣的一團柔光（橢圓），中間一條亮白的芯
    const ex=vert?(c.side==='L'?0:W):cx, ey=vert?cy:(c.side==='T'?0:H), depth=90*S;
    g.save();g.globalAlpha=a;g.translate(ex,ey);g.scale(vert?depth:len*.6,vert?len*.6:depth);
    const rg=g.createRadialGradient(0,0,0,0,0,1);rg.addColorStop(0,c.col);rg.addColorStop(.35,c.col+'99');rg.addColorStop(1,c.col+'00');
    g.fillStyle=rg;g.beginPath();g.arc(0,0,1,0,TAU);g.fill();g.restore();
    g.save();g.globalAlpha=a;g.fillStyle=grad('rgba(255,253,248,.95)',.7);bar(th*.45,.7);
    g.restore();
  }
}

/* ---------------- 劇本 ---------------- */
let T=0,last=performance.now(),mode='intro',stepI=0,leader=null;
const steps=[];
// 1 單飛：三趟大範圍的路線（眼睛會被帶到四個角落和邊緣）
const PASS=[
  [[-.1,.55],[.12,.14],[.37,.84],[.63,.14],[.88,.84],[1.1,.45]],       // 左 → 右，上下大幅擺動
  [[1.08,-.08],[.82,.16],[.5,.46],[.18,.86],[-.08,1.08]],              // 右上 → 左下，對角線
  [[.1,1.1],[.08,.5],[.25,.09],[.5,.05],[.75,.09],[.92,.5],[.9,1.1]],  // 從左下沿著左邊往上、橫過頂端、沿右邊往下
];
// 2 停枝：每隻從不同邊緣飛進來，先飛到對角的遠處繞一下，再從外側降落到樹枝上
// 停靠點編號：0 左上、1 左中、2 左中尾端、3 右上、4 中下、5 右、6 中下偏右
const PERCH_PLAN=[   // [停靠點編號, 路線（畫面比例）]
  [0,[[1.08,.62],[.78,.86],[.42,.6],[.3,.3]]],          // 從右邊進來 → 停左上
  [5,[[-.08,1.05],[.18,.7],[.42,.18],[.66,.12]]],       // 從左下進來 → 停右邊
  [4,[[.3,-.1],[.12,.35],[.4,.62],[.75,.5]]],           // 從上面進來 → 停中下
  [3,[[-.08,.78],[.32,.92],[.62,.58],[.48,.42]]],       // 從左邊進來 → 停右上
];
function perchRoute(b,plan){
  const p=perches[plan[0]%perches.length];p.taken=true;b.perch=p;
  const face=p.x<W/2?1:-1;b.perchFace=face;              // 停好之後臉朝畫面中間
  const end=eyeForPerch(p,face,b.sp);
  const pts=plan[1].map(q=>P(...q));
  pts.push([end[0]-face*W*.15,end[1]+H*.03]);           // 從外側低低地滑進來……
  pts.push([end[0]-face*W*.05,end[1]+H*.012]);          // ……最後往上一抬，順勢煞車停到樹枝上
  pts.push(end);return pts;
}
function buildScript(){
  birds=PERCH_PLAN.map((_,i)=>newBird(i));leader=birds[0];
  steps.length=0;
  // 單飛：先在邊緣亮提示，再飛進來
  PASS.forEach((route,n)=>steps.push({wait:n?.3:0,run:done=>{const b=birds[0];b.tint=1;b.colCycle=true;b.col=cycleColor(T);const pts=route.map(q=>P(...q));
    cue(pts[0],b.col);later(CFG.cueLead,()=>fly(b,pts,{done:()=>{b.state='hidden';done()}}))}}));
  // 停枝
  birds.forEach((b,k)=>steps.push({wait:k?.3:.6,run:done=>{b.tint=1;b.colCycle=false;const pts=perchRoute(b,PERCH_PLAN[k]);
    cue(pts[0],b.col);later(CFG.cueLead,()=>fly(b,pts,{land:b.perch,done:()=>{stainLand(b.perch,b);done()}}))}}));
  // 群舞、四散、結束
  steps.push({wait:.9,run:done=>danceStart(done)});
  steps.push({wait:0,run:done=>scatter(done)});
  steps.push({wait:.8,run:done=>{mode='end';endT=0;
    if(window.XiuxingFrame)XiuxingFrame.complete();      // 共用的結束畫面（休行成功＋圖鑑）
    done()}});
}
let waitLeft=0,running=false;
function nextStep(){running=false;stepI++;if(stepI<steps.length)waitLeft=steps[stepI].wait}
function runSteps(dt){
  for(let i=sched.length-1;i>=0;i--)if(T>=sched[i].at){const s=sched.splice(i,1)[0];s.fn()}
  if(mode!=='play'||stepI>=steps.length||running)return;
  waitLeft-=dt*CFG.speed;if(waitLeft>0)return;
  running=true;steps[stepI].run(()=>nextStep());
}

/* ---------------- 3 群舞 ----------------
   第一隻帶頭：先繞一圈大圓，再畫一次無限符號；其他鳥跟在後面        */
let dance=null;
function leaderPath(u){
  const cx=W*.5,cy=H*.5,rx=W*.4,ry=H*.36;
  const A=.46;
  const circle=k=>{const th=TAU*k-Math.PI/2;return[cx+Math.cos(th)*rx,cy+Math.sin(th)*ry]};
  if(u<A)return circle(u/A);
  const k=(u-A)/(1-A),ph=TAU*k;
  const inf=[cx+Math.sin(ph)*rx,cy+Math.sin(2*ph)*ry*.8];
  const top=circle(1),blend=smooth(k/.14);                   // 從大圓頂端慢慢接到無限符號
  return[lerp(top[0],inf[0],blend),lerp(top[1],inf[1],blend)];
}
function danceStart(done){
  const pts=[];for(let k=0;k<=260;k++)pts.push(leaderPath(k/260));
  const cv=curve(pts);
  dance={cv,s:0,v:0,base:cv.L/(CFG.danceTime/CFG.speed),gap:Math.min(W,H)*.1,gather:2.4/CFG.speed,t0:T,done};
  birds.forEach((b,i)=>{b.tint=i===0?1:0;b.state='dance';b.from=[b.x,b.y];b.takeoff=T+i*.3/CFG.speed;b.speedMul=1;
    later(i*.3,()=>{stainTakeoff(b);kickBranch(b.perch&&b.perch.br,.012)});   // 起飛：那一點重新亮起來、樹枝被蹬一下
    later(i*.3+.02,()=>{if(b.perch)b.perch.taken=false;b.perch=null});
  });
}
function danceUpdate(){
  if(!dance)return;
  const d=dance,L=d.cv.L,[,,a1]=d.cv.at(d.s),[,,a2]=d.cv.at(d.s+d.base*.5);
  const p=((birds[0].flapPh%1)+1)%1;
  const target=d.base*clamp(1/(1+Math.abs(angN(a2-a1))*1.1),.55,1)*clamp(1+.28*Math.sin(a1),.8,1.28)*(birds[0].gliding?.88:(p<CFG.downstroke?1.12:.96))*smooth((T-d.t0)/1.2+.15);
  d.v+=(target-d.v)*(1-Math.exp(-DT*2.4));d.s+=d.v*DT;
  birds.forEach((b,i)=>{
    if(T<b.takeoff){return}
    const si=clamp(d.s-i*d.gap,0,L);
    let [x,y,a]=d.cv.at(si);
    if(i){const off=(i%2?1:-1)*Math.ceil(i/2)*H*.035;x+=Math.cos(a+Math.PI/2)*off;y+=Math.sin(a+Math.PI/2)*off}
    const gk=smooth((T-b.takeoff)/d.gather);
    const hop=Math.sin(clamp((T-b.takeoff)/(.45/CFG.speed),0,1)*Math.PI)*H*.03;   // 起飛前先往上跳一下
    setPos(b,lerp(b.from[0],x,gk),lerp(b.from[1],y,gk)-hop*(1-gk));
    b.size=i?.86:1;
  });
  if(d.s>=L){dance=null;d.done()}
}

/* ---------------- 4 四散 ---------------- */
function scatter(done){
  let left=birds.length;
  birds.forEach((b,i)=>{
    const ang=i===0?-Math.PI*.4:(i/(birds.length-1))*TAU+.9, far=diag()*.75;
    const st=[b.x,b.y],dir=[Math.cos(ang),Math.sin(ang)];
    const pts=[st,[st[0]+b.vx*.4,st[1]+b.vy*.4],[W/2+dir[0]*far*.55,H/2+dir[1]*far*.55],[W/2+dir[0]*far,H/2+dir[1]*far]];
    later(i===0?1.2:i*.25,()=>fly(b,pts,{v0:Math.hypot(b.vx,b.vy),speed:1.25,done:()=>{b.state='hidden';if(--left===0)done()}}));
  });
}

/* ---------------- 位置、朝向 ---------------- */
function setPos(b,x,y){
  const dt=Math.max(1e-3,DT);b.vx=lerp(b.vx,(x-b.x)/dt,.2);b.vy=lerp(b.vy,(y-b.y)/dt,.2);b.x=x;b.y=y;
}
const flapIndex=p=>{const D=CFG.downstroke;const f=p<D?p/D*DOWN_I:DOWN_I+(p-D)/(1-D)*(FLAP_N-DOWN_I);return Math.floor(f)%FLAP_N};
const GLIDE_P=()=>CFG.downstroke*.5;      // 滑翔時翅膀平張：往下拍到一半的那一幀
function updateBird(b){
  if(b.state==='fly'&&b.cv){
    if(flyStep(b,DT)){
      if(b.land){b.state='perch';b.landed=T;b.idleNext=T+2+Math.random()*2;b.vx=b.vy=0;kickBranch(b.land.br,.016)}
      else b.state='idle';
      const d=b.onDone;b.onDone=null;d&&d();
    }
  }
  const sp=Math.hypot(b.vx,b.vy), fs=baseSpeed();
  // 摺翅膀：碰到樹枝之後才收（.35 秒）；起飛時倒過來張開
  if(b.state==='perch')b.perchMix=smooth((T-b.landed)/.38);
  else if(b.state==='dance'){if(T>=b.takeoff)b.perchMix=Math.max(0,b.perchMix-DT*3.5)}
  else b.perchMix=0;
  // 方向：身體整個跟著飛行方向轉（往上飛就頭朝上），不是左右翻紙片
  if(b.state==='perch'){
    b.mir=b.perchFace>0;b.head=b.mir?0:Math.PI;
  }else if(sp>fs*.05){
    const want=Math.atan2(b.vy,b.vx);
    const da=angN(want-b.head);b.head=angN(b.head+clamp(da*(1-Math.exp(-DT*8)),-DT*5,DT*5));
    // 左右換邊只在「幾乎垂直」的那一刻做，並且挑翅膀舉高、輪廓最窄的那幀，一眨眼就換完
    const c=Math.cos(b.head),need=b.mir?c<-.18:c>.18;
    if(need){b.flipWait+=DT;const fi=flapIndex(((b.flapPh%1)+1)%1);
      if(b.gliding||fi>=FLAP_N-2||fi<=1||b.flipWait>.3){b.mir=!b.mir;b.flipT=T;b.flipWait=0}}
    else b.flipWait=0;
  }
  // 拍翅膀：往下快、往上慢；爬升時拍得比較急；往下飛和巡航時偶爾滑翔（翅膀平張）
  b.glideT-=DT;if(b.glideT<=0){b.gliding=!b.gliding;b.glideT=b.gliding?.6+Math.random()*.6:1.1+Math.random()*1}
  const climbing=b.vy<-sp*.35, diving=b.vy>sp*.4;
  const glide=b.state==='fly'||b.state==='dance'?((b.gliding&&!climbing)||diving)&&!b.flare:false;
  const p=((b.flapPh%1)+1)%1;
  // 拍翅膀的快慢跟著飛行速度：往上爬時拍得慢而深，不會猛拍卻只上升一點點
  const vr=b.state==='fly'?clamp(Math.sqrt(b.v/Math.max(1,baseSpeed()*(b.speedMul||1))),.72,1.12):1;
  let rate=CFG.flapRate*b.flapMul*vr*(climbing?.88:1)*(b.flare?1.35:1);
  if(glide&&Math.abs(p-GLIDE_P())<.035)rate=0;                 // 停在翅膀平張的那一幀
  else if(glide)rate*=1.3;
  if(b.state==='perch')rate=0;
  b.flapPh+=DT*rate;
  b.glideW=lerp(b.glideW,rate===0?1:0,1-Math.exp(-DT*6));
  if(b.colCycle)b.col=cycleColor(T);
  // 停著的時候：偶爾低頭啄一下、或跳一下換個方向
  if(b.state==='perch'&&T>b.idleNext&&mode==='play'&&T-b.landed>2.5){
    const turn=Math.random()<.35;b.idle={type:turn?'hop':(Math.random()<.5?'peck':'bob'),t0:T,turned:false};b.idleNext=T+2.4+Math.random()*3;
  }
  if(b.idle&&b.idle.type==='hop'&&!b.idle.turned&&T-b.idle.t0>.17&&b.perch){
    b.idle.turned=true;b.perchFace*=-1;const e=eyeForPerch(b.perch,b.perchFace,b.sp);b.x=e[0];b.y=e[1];kickBranch(b.perch.br,.006);
  }
  // 顏色：正在被跟的鳥有顏色；停好之後先亮一下，再慢慢變回灰色（腳下的染色跟著一起退）
  const want=(b.state==='perch'&&T-b.landed>CFG.holdColor)?0:b.tint;
  b.tintA=lerp(b.tintA,want,1-Math.exp(-DT*(want?5:.9)));
}
function birdFrame(b){
  const pm=b.perchMix;
  if(pm>.04)return b.sp+'Fold_'+pad(clamp(Math.round(pm*FOLD_N),1,FOLD_N));     // 收翅膀 / 張開翅膀
  return b.sp+'Flap_'+pad(flapIndex(((b.flapPh%1)+1)%1)+1);  // 檔名從 _01 開始
}
function drawBird(b){
  if(b.state==='hidden'||b.state==='idle'||b.x<-W||b.x>2*W)return;
  const im=IMG[birdFrame(b)],sp=SPECIES[b.sp],bs=CFG.birdScale*S*b.size;
  const pm=b.perchMix, perched=b.state==='perch';
  // 身體起伏：往下拍時被往上推，往上收翅膀時微微下沉；滑翔時平穩
  const p=((b.flapPh%1)+1)%1,D=CFG.downstroke;
  const lift=(p<D?-Math.sin(Math.PI*p/D)*5:Math.sin(Math.PI*(p-D)/(1-D))*2.5)*bs*(1-b.glideW)*(1-pm);
  // 角度
  let rot=perched?0:(b.mir?b.head:angN(b.head-Math.PI));
  let up=b.flare*.55;                                           // 降落前抬頭煞車
  if(b.state==='dance'&&pm>0)up+=.3*Math.sin(pm*Math.PI);
  let hop=0;
  if(perched){
    const t=T-b.landed;up+=-.22*Math.exp(-t*5)*Math.sin(t*12);  // 落地後身體前後晃一下
    if(b.idle){const it=T-b.idle.t0;
      if(b.idle.type==='peck'&&it<.5)up-=.32*Math.sin(Math.PI*it/.5);
      else if(b.idle.type==='bob'&&it<.7)up+=.1*Math.sin(TAU*it/.35)*(1-it/.7);
      else if(b.idle.type==='hop'&&it<.34)hop=-Math.sin(Math.PI*it/.34)*bs*26;
      if(it>.8)b.idle=null}
  }
  rot+=b.mir?-up:up;
  const settle=perched?Math.exp(-(T-b.landed)*6)*Math.sin((T-b.landed)*14)*.06:0;
  const breathe=perched?1+.014*Math.sin(T*2.2+b.phase):1;
  const pulse=1-.22*Math.exp(-(T-b.flipT)*16);                  // 換邊那一瞬間輕輕收一下
  g.save();
  if(perched&&b.perch&&b.perch.br)branchXform(g,b.perch.br);  // 跟著樹枝一起晃
  g.translate(b.x,b.y+lift+hop);
  g.rotate(rot);
  g.scale((b.mir?-1:1)*pulse*(1+settle),(1-settle)*breathe);
  const dx=-sp.eye[0]*bs,dy=-sp.eye[1]*bs,w=im.width*bs,h=im.height*bs;
  g.globalAlpha=b.alpha*(perched?.88:1);
  g.drawImage(im,dx,dy,w,h);
  if(b.tintA>.01){
    g.globalAlpha=b.alpha*b.tintA;
    if(b.tintA>.5&&pm<.5){g.shadowColor=b.col;g.shadowBlur=22*S}
    g.drawImage(tintNow(im,b.col),0,0,im.width,im.height,dx,dy,w,h);
  }
  g.restore();
}

/* ---------------- 飄落的葉子 ---------------- */
const LEAF=['leafGinkgo_01','leafGinkgo_02','leafOval_01','leafOval_02'];
let leaves=[];
function newLeaf(first){
  const near=Math.random()<.25;                 // 少數葉子在前景：比較大、比較模糊
  return{k:LEAF[Math.floor(Math.random()*4)],x:Math.random()*W,y:first?Math.random()*H:-H*.15,
    s:(near?.32:.11+Math.random()*.08),vy:(near?55:22+Math.random()*18),sw:Math.random()*TAU,rot:Math.random()*TAU,vr:(Math.random()-.5)*.8,
    a:near?.28:.32+Math.random()*.25,near}
}
const blurCache={};
function blurred(k){if(blurCache[k])return blurCache[k];const im=IMG[k],c=document.createElement('canvas');c.width=im.width+60;c.height=im.height+60;
  const x=c.getContext('2d');x.filter='blur(14px)';x.drawImage(im,30,30);return blurCache[k]=c}
function drawLeaves(dt,front){
  for(const l of leaves){
    if(l.near!==front)continue;
    if(dt){l.y+=l.vy*S*dt*CFG.speed;l.sw+=dt*.9;l.rot+=l.vr*dt;l.x+=Math.sin(l.sw)*S*18*dt}
    const im=l.near?blurred(l.k):IMG[l.k],sc=l.s*S;
    g.save();g.globalAlpha=l.a;g.translate(l.x+Math.sin(l.sw)*S*30,l.y);g.rotate(l.rot+Math.sin(l.sw*1.3)*.4);
    g.drawImage(im,-im.width*sc/2,-im.height*sc/2,im.width*sc,im.height*sc);g.restore();
  }
  if(front){for(let i=0;i<leaves.length;i++)if(leaves[i].y>H*1.2)leaves[i]=newLeaf(false)}
}

/* ---------------- 文字 ---------------- */
const TX={};['title','sub','hint','end','endSub'].forEach(id=>TX[id]=document.getElementById(id));
const shown={};function show(id,on){if(shown[id]===on)return;shown[id]=on;TX[id].classList.toggle('on',on)}
let endT=0;

/* ---------------- 聲音：鳥叫（很輕） ---------------- */
let ac=null,master=null,muted=false;
function ensureAudio(){if(ac){ac.resume&&ac.resume();return}try{ac=new(window.AudioContext||window.webkitAudioContext)();master=ac.createGain();master.gain.value=.06;master.connect(ac.destination)}catch(e){ac=null}}
function chirp(base=2600){if(!ac||muted)return;const t0=ac.currentTime;
  for(let i=0;i<2+Math.floor(Math.random()*2);i++){const o=ac.createOscillator(),gn=ac.createGain(),s=t0+i*.11;o.type='sine';
    o.frequency.setValueAtTime(base*(1+Math.random()*.15),s);o.frequency.exponentialRampToValueAtTime(base*1.5,s+.05);o.frequency.exponentialRampToValueAtTime(base*.9,s+.09);
    gn.gain.setValueAtTime(0,s);gn.gain.linearRampToValueAtTime(.5,s+.01);gn.gain.exponentialRampToValueAtTime(.0001,s+.1);o.connect(gn);gn.connect(master);o.start(s);o.stop(s+.12)}}
let nextChirp=2;

/* ---------------- 互動 ---------------- */
function tap(){if(!started||paused)return;ensureAudio();if(mode==='intro'&&T>.5){introT=CFG.readTime}else if(mode==='end'&&endT>2&&ownEnd){restart()}}
cv.addEventListener('pointerdown',tap);
addEventListener('keydown',e=>{ensureAudio();if(e.code==='Space'){e.preventDefault();tap()}if(e.key==='m'||e.key==='M')muted=!muted;
  if(e.key==='f'||e.key==='F'){try{document.fullscreenElement?document.exitFullscreen():cv.requestFullscreen().catch(()=>{})}catch(err){}}});
addEventListener('resize',()=>{if(loaded===total)layout()});

let introT=0;
function restart(){mode='intro';introT=0;stepI=0;running=false;waitLeft=0;dance=null;sched=[];cues=[];stains=[];perches.forEach(p=>p.taken=false);buildScript()}

/* ---------------- 主迴圈 ---------------- */
let DT=.016;
// 有共用開始畫面時，等按「開始休行」才開始；暫停時畫面停住
const ownEnd=!window.XiuxingFrame;                   // 有共用結束畫面時，不顯示這頁自己的「休行成功」
let started=ownEnd,paused=false;
window.EyeGame={
  start(){started=true;last=performance.now();ensureAudio()},
  pause(){paused=true},
  resume(){paused=false;last=performance.now()}
};
function frame(tn){
  if(!started||paused){last=tn;requestAnimationFrame(frame);return}
  DT=Math.max(1e-3,Math.min(.05,(tn-last)/1000));last=Math.max(last,tn);T+=DT;
  if(mode==='intro'){introT+=DT;if(introT>CFG.readTime+.6){mode='play';stepI=0;waitLeft=steps[0].wait}}
  if(mode==='end')endT+=DT;
  runSteps(DT);danceUpdate();
  // 共同規範的底部進度列：跟到第幾段（沒有時間限制，只顯示進度和次數）
  if(window.GameLayout&&mode!=='intro'){const n=steps.length,k=Math.min(stepI,n);GameLayout.setProgress(k,{duration:n,count:k,goal:n})}
  birds.forEach(updateBird);
  updateStains(DT);

  g.drawImage(bgC,0,0,W,H);
  drawBranches();
  drawLeaves(DT,false);
  drawCues();
  // 灰色的先畫，有顏色的（要跟的那隻）畫在最上面
  [...birds].sort((a,b)=>(a.tintA||0)-(b.tintA||0)).forEach(drawBird);
  drawLeaves(DT,true);
  // 顆粒
  g.save();g.globalCompositeOperation='overlay';g.globalAlpha=.09;
  g.translate(-(Math.random()*200|0),-(Math.random()*200|0));g.fillStyle=grainPats[(T*20|0)%3];g.fillRect(0,0,W+200,H+200);g.restore();

  // 鳥叫：有鳥在飛的時候偶爾叫一下
  if(mode==='play'&&T>nextChirp){if(birds.some(b=>b.state==='fly'||b.state==='dance'))chirp(2300+Math.random()*900);nextChirp=T+1.6+Math.random()*2.5}

  show('title',mode==='intro'&&introT<CFG.readTime);
  show('sub',mode==='intro'&&introT>.7&&introT<CFG.readTime);
  show('hint',!!dance&&T-dance.t0<3.2);
  show('end',ownEnd&&mode==='end'&&endT>.4);
  show('endSub',ownEnd&&mode==='end'&&endT>2);
  requestAnimationFrame(frame);
}
function onAssets(){
  grainPats=grains.map(c=>g.createPattern(c,'repeat'));
  layout();
  leaves=Array.from({length:CFG.leaves},()=>newLeaf(true));
  buildScript();
  requestAnimationFrame(frame);
}
})();
