(() => {
  /* =====================================================================
   光球目修 v5 — 約一分鐘的眼睛小休息
   1 十字伸展（同時學習你的眼睛）  2 對角伸展  3 畫圓 + 無限
   4 遠近：光點飄近 → 眨眼把它推遠      5 自由收集：用眼睛把小花收回來
   偵測：只判斷眼球轉的方向對不對；跟丟就停，眨眼或轉回來就繼續，6 秒自動恢復
   操作：點擊 / 空白 = 眨眼（第一次點擊同時開啟聲音）
        → 跳下一段　M 靜音　F 或雙擊 全螢幕　R 重新學習眼睛
        收集關卡沒有鏡頭時，可以直接點小花
   ===================================================================== */
  const TAU = Math.PI * 2;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const MP = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
  const MODEL =
    "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

  /* ---------------- 可調參數 ---------------- */
  const CFG = {
    AX: 0.44,
    AY: 0.4, // 光球移動範圍（佔畫面寬、高的比例，從中心算起）
    speed: 1, // 整體速度倍率，覺得暈就調小
    gazeLag: 200,
    /* ---- 偵測方式 ---- */
    waitForEyes: false, // false：光點照自己的節奏走，跟上時是馬卡龍色、沒跟上就褪成黑白
    // true ：沒跟上就停下來等你（舊的做法）
    pauseWhenAway: true, // 看不到臉（離開座位）時暫停
    /* ---- 偵測靈敏度（想更嚴格：調大 matchRatio、調小 lostAfter；想更寬鬆反過來） ---- */
    judgeFrom: 0.3, // 光球離中心多遠才開始判斷（0~1，越小判斷的範圍越大）
    matchRatio: 0.45, // 眼睛要轉到光球方向的幾成才算有跟上（0~1，越大越嚴格）
    lostAfter: 0.35, // 沒跟上持續幾秒，光球就停下來（越小越敏感）
    okAfter: 0.25, // 跟回來持續幾秒，光球才繼續
    strict: true, // true：轉得不夠也算沒跟上；false：只有看反方向才算
    blinkResume: false, // true：跟丟時眨一下眼就直接繼續（容易被自然眨眼觸發）
    autoResume: 15, // 停住幾秒後自動繼續，避免卡死（設 0 = 永遠不自動繼續）
    driftTau: 30, // 中心點自動校正的速度（秒，越大越不會被你亂看帶偏）
    blinkHi: 0.5,
    blinkLo: 0.3,
    focusCycles: 4, // 遠近關卡：推遠幾次
    dwell: 0.9, // 收集關卡：看著小花幾秒會收下
    collectMax: 35, // 收集關卡最長秒數
    helpAfter: 5, // 收集關卡：幾秒沒收到花，最近的花會飄向光點
    normDecay: 0.05, // 收集關卡：視線範圍自動縮放的速度
    maxBlooms: 18,
    dotScale: 0.6, // 網點大小（1 = 原本大小，越小網點越細）
    readTime: 3.6, // 開場文字至少停留幾秒
    cueMin: 1.1, // 換關提示出現多久後，眨眼才會換關（避免還沒看到字就換關）
  };

  /* ---------------- 色票：底色 / 深色 / 點綴 ---------------- */
  const hex = (h) => [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
  /* 主色黑白：底色近黑、深色純黑；馬卡龍只用在光點、花、完成的點
   每組依序是 [底色, 深色(眼皮), 馬卡龍點綴]，每關換下一組點綴色 */
  const BG = "#141416",
    DEEP = "#060607";
  const PALS = [
    [BG, DEEP, "#C9B8F0"], // 薰衣草
    [BG, DEEP, "#BDE3B4"], // 開心果
    [BG, DEEP, "#F7C4AE"], // 蜜桃
    [BG, DEEP, "#B6D4F2"], // 天空
    [BG, DEEP, "#F2E2A0"], // 檸檬
    [BG, DEEP, "#F2BCD2"], // 玫瑰
    [BG, DEEP, "#AEE3DA"], // 薄荷
  ].map((p) => p.map(hex));
  const WHITE = [255, 253, 248];
  const mix = (a, b, k) => [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
  const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  let palI = 0,
    cBg = [...PALS[0][0]],
    cDeep = [...PALS[0][1]],
    cAcc = [...PALS[0][2]],
    cAcc2 = [...PALS[1][2]];

  /* ---------------- 路徑 ---------------- */
  const ease = (k) =>
    k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  const easeS = (k) => 0.5 - 0.5 * Math.cos(Math.PI * k);
  const sm = (k) => {
    k = Math.max(0, Math.min(1, k));
    return k * k * (3 - 2 * k);
  };
  function seq(list, fn = easeS) {
    let T = 0,
      prev = [0, 0, 1];
    const holds = [];
    const segs = list.map(([d, x, y, s]) => {
      const b = [x ?? prev[0], y ?? prev[1], s ?? prev[2]];
      const g = { t0: T, t1: T + d, a: prev, b };
      if (g.a[0] === b[0] && g.a[1] === b[1])
        holds.push({ t0: T, t1: T + d, p: b });
      T += d;
      prev = b;
      return g;
    });
    return {
      dur: T,
      holds,
      at(t) {
        for (const g of segs)
          if (t <= g.t1) {
            const k = fn(Math.max(0, Math.min(1, (t - g.t0) / (g.t1 - g.t0))));
            return [
              g.a[0] + (g.b[0] - g.a[0]) * k,
              g.a[1] + (g.b[1] - g.a[1]) * k,
              g.a[2] + (g.b[2] - g.a[2]) * k,
            ];
          }
        return prev;
      },
    };
  }
  const CAL = [
    [0, 0],
    [-0.95, 0],
    [0.95, 0],
    [0, -0.92],
    [0, 0.92],
  ];
  const calIndexOf = (p) =>
    CAL.findIndex(
      (c) => Math.abs(c[0] - p[0]) < 0.01 && Math.abs(c[1] - p[1]) < 0.01,
    );
  // 1 十字：中 → 左 → 右 → 中 → 上 → 下 → 中，每個端點停住伸展
  const CROSS = seq([
    [1, 0, 0],
    [1.6, -0.95, 0],
    [1.3],
    [2.6, 0.95, 0],
    [1.3],
    [1.4, 0, 0],
    [1.4, 0, -0.92],
    [1.3],
    [2.4, 0, 0.92],
    [1.3],
    [1.4, 0, 0],
  ]);
  // 2 對角：↖ → ↘ → ↗ → ↙ → 中
  const DIAG = seq([
    [1.6, -0.95, -0.92],
    [1],
    [2.7, 0.95, 0.92],
    [1],
    [1.6, 0.95, -0.92],
    [1],
    [2.7, -0.95, 0.92],
    [1],
    [1.6, 0, 0],
  ]);
  // 3 畫圓一圈 → 無限一次
  const CIRCINF = {
    dur: 15,
    at(t) {
      if (t < 7) {
        const q = t / 7,
          r = sm(q / 0.15) * sm((1 - q) / 0.15),
          th = TAU * easeS(q);
        return [Math.sin(th) * r, -Math.cos(th) * r, 1];
      }
      const q = (t - 7) / 8,
        a = sm(q / 0.12) * sm((1 - q) / 0.12),
        ph = easeS(q);
      return [Math.sin(ph * TAU) * a, Math.sin(2 * ph * TAU) * 0.75 * a, 1];
    },
  };
  const STAGE = [
    { kind: "path", p: CROSS, learn: true },
    { kind: "path", p: DIAG },
    { kind: "path", p: CIRCINF },
    { kind: "focus" },
    { kind: "collect" },
  ];
  const SLOTS = [
    [-0.82, -0.62],
    [0, -0.78],
    [0.82, -0.62],
    [0.82, 0.62],
    [0, 0.78],
    [-0.82, 0.62],
  ]; // 收集關卡的六朵花

  const FS = `precision highp float;
uniform vec2 uRes; uniform float uT,uCell,uSig,uR,uSq,uAmp,uLid,uRipR,uRipA,uDim,uPull,uBloomA;
uniform vec3 uTr[12]; uniform vec4 uBl[18]; uniform vec3 uGz;
uniform vec2 uRipP; uniform vec3 uBg,uDeep,uAcc,uAcc2; uniform float uSat;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1.,0.)),u.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*vn(p);p=p*2.03+vec2(17.1,9.7);a*=.5;}return v;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float cov(float r,float d){return (1.-smoothstep(r-.9,r+.9,d))*smoothstep(0.,.7,r);} /* 半徑趨近 0 時不留殘點 */
vec2 field(vec2 p){
  float k=1./(2.*uSig*uSig),o=0.,b=0.;
  float sq=max(.07,1.-uSq);
  for(int i=0;i<12;i++){vec2 d=p-uTr[i].xy;d.y/=sq;o+=uTr[i].z*exp(-dot(d,d)*k);}
  o*=uAmp;
  float w=(length(p-uRipP)-uRipR)/(uCell*3.);
  o+=uRipA*exp(-w*w);
  vec2 dg=p-uGz.xy; o+=uGz.z*exp(-dot(dg,dg)/(2.*uCell*uCell*36.));
  if(uPull>.01){
    vec2 a=uGz.xy, ab=uTr[0].xy-a; float L=max(length(ab),1.);
    float s=clamp(dot(p-a,ab)/(L*L),0.,1.); float dd=length(p-(a+ab*s));
    float wave=.5+.5*sin(s*L/(uCell*2.4)-uT*4.);
    o+=uPull*.6*exp(-dd*dd/(uCell*uCell*4.))*wave*smoothstep(0.,.12,s)*(1.-smoothstep(.8,.95,s));
  }
  for(int i=0;i<18;i++){
    vec4 B=uBl[i]; if(B.z<=0.)continue;
    vec2 d=p-B.xy; float r=length(d)/B.z; if(r>2.6)continue;
    float sh=.28+.72*abs(cos(2.5*atan(d.y,d.x)+float(i)*1.3+uT*.08)); /* 花瓣更明顯 */
    b+=B.w*(exp(-r*r/(sh*sh+.05)*2.4)+.7*exp(-r*r*20.));
  }
  return vec2(o,b*uBloomA);
}
void main(){
  vec2 p=gl_FragCoord.xy;
  float cA=uCell; mat2 RA=rot(.7854);
  vec2 qA=RA*p, gA=(floor(qA/cA)+.5)*cA, pA=gA*RA;
  vec2 F=field(pA); float IA=F.x+F.y;
  float covA=cov(cA*.5*sqrt(clamp(IA,0.,1.5)),length(qA-gA));
  float cB=uCell*.78; mat2 RB=rot(.2618);
  vec2 qB=RB*p, idB=floor(qB/cB), gB=(idB+.5)*cB, pB=gB*RB;
  float n=fbm(pB/(uCell*16.)+vec2(uT*.012,-uT*.008));   /* 背景飄得很慢，降低暈感 */
  float NB=.03+.34*pow(n,2.4)+.04*h21(idB);               /* 每顆點固定，不閃爍 */
  vec2 dh=pB-uTr[0].xy;
  NB*=1.-smoothstep(.05,.55,uAmp*exp(-dot(dh,dh)/(2.*uSig*uSig*1.6)));
  float covB=cov(cB*.5*sqrt(NB),length(qB-gB));
  vec3 col=uBg;
  col=mix(col,mix(uBg,vec3(.93),.17),covB*(1.-covA)*(1.-.45*uDim));   /* 背景噪點：淺灰 */
  /* 光點：中心白 → 馬卡龍 → 第二個馬卡龍 → 網點變小融進黑色 */
  float gI=clamp(IA,0.,1.4);
  vec3 mac=mix(uAcc2,uAcc,smoothstep(.12,.55,gI));
  mac=mix(vec3(dot(mac,vec3(.299,.587,.114))),mac,uSat);   /* 沒跟上時褪成灰階 */
  vec3 orbC=mix(mac,vec3(1.,.992,.975),smoothstep(.78,1.25,gI)*.92);
  vec3 blC=mix(uAcc,vec3(1.,.985,.96),smoothstep(.8,1.6,IA));
  vec3 lightC=mix(orbC,blC,F.y/max(IA,.001));
  col=mix(col,lightC,covA*(1.-.6*uDim));
  vec2 dc=p-uTr[0].xy; dc.y/=max(.07,1.-uSq);
  col=mix(col,vec3(1.,.995,.98),exp(-dot(dc,dc)/(uR*uR*.55))*.7*(1.-.55*uDim));
  if(uLid>.001){
    float x=pA.x/uRes.x*2.-1.;
    float reach=uRes.y*.5*uLid*1.24*(.78+.42*(1.-x*x));
    float band=uCell*5.;
    float L=max(1.-smoothstep(reach-band,reach+band*.2,uRes.y-pA.y),1.-smoothstep(reach-band,reach+band*.2,pA.y));
    float cL=cov(cA*.5*sqrt(L*1.5),length(qA-gA));
    col=mix(col,uDeep,max(cL,smoothstep(.9,1.,L)));
  }
  vec2 uv=gl_FragCoord.xy/uRes;
  col*=1.-.14*dot(uv-.5,uv-.5);
  col+=(h21(gl_FragCoord.xy+floor(uT*10.)*.37)-.5)*.012;  /* 顆粒感：更淡、更新較慢 */
  gl_FragColor=vec4(col,1.);
}`;

  const glc = document.getElementById("gl"),
    ov = document.getElementById("ov"),
    o2 = ov.getContext("2d");
  const video = document.getElementById("cam");
  let gl = null,
    U = {};
  function initGL() {
    gl = glc.getContext("webgl", { antialias: false, alpha: false });
    if (!gl) return;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const pr = gl.createProgram();
    gl.attachShader(
      pr,
      sh(
        gl.VERTEX_SHADER,
        "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}",
      ),
    );
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    gl.useProgram(pr);
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const loc = gl.getAttribLocation(pr, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    "uRes uT uCell uSig uR uSq uAmp uLid uRipR uRipA uDim uPull uBloomA uTr uBl uGz uRipP uBg uDeep uAcc uAcc2 uSat"
      .split(" ")
      .forEach((n) => (U[n] = gl.getUniformLocation(pr, n)));
    gl.viewport(0, 0, glc.width, glc.height);
  }
  glc.addEventListener("webglcontextlost", (e) => e.preventDefault());
  glc.addEventListener("webglcontextrestored", () => initGL());

  let W, H, DPR;
  function resize() {
    DPR = Math.min(1.5, devicePixelRatio || 1);
    W = innerWidth;
    H = innerHeight;
    for (const c of [glc, ov]) {
      c.width = Math.round(W * DPR);
      c.height = Math.round(H * DPR);
    }
    o2.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (gl) gl.viewport(0, 0, glc.width, glc.height);
  }
  resize();
  initGL();
  addEventListener("resize", resize);
  const toPx = (nx, ny) => [W / 2 + nx * W * CFG.AX, H / 2 + ny * H * CFG.AY];
  const cellSize = () => Math.max(7, Math.min(W, H) / 88);

  /* ---------------- 聲音（第一次點擊後開啟） ---------------- */
  let ac = null,
    master = null,
    muted = false,
    lastChime = 0;
  const NOTES = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];
  function ensureAudio() {
    if (ac) {
      ac.resume && ac.resume();
      return;
    }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain();
      master.gain.value = 0.1;
      master.connect(ac.destination);
    } catch (e) {
      ac = null;
    }
  }
  function chime(f, vol = 1, dur = 2.4) {
    if (!ac || muted) return;
    const t0 = ac.currentTime;
    for (const [mult, v] of [
      [1, 0.5],
      [2.01, 0.12],
      [3.02, 0.04],
    ]) {
      const o = ac.createOscillator(),
        g = ac.createGain();
      o.type = "sine";
      o.frequency.value = f * mult;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(v * vol, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur / mult);
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.1);
    }
  }
  const noteAt = (nx) =>
    NOTES[
      Math.max(
        0,
        Math.min(
          NOTES.length - 1,
          Math.round(((nx + 1) / 2) * (NOTES.length - 1)),
        ),
      )
    ];

  /* ---------------- 鏡頭 + 臉部偵測 ---------------- */
  let camState = "pending",
    landmarker = null;
  const cam = {
    face: false,
    lastFace: 0,
    blink: 0,
    f: null,
    est: null,
    corr: 1,
    rawOff: [0, 0],
    bBase: 0.15,
    bHi: CFG.blinkHi,
    bLo: CFG.blinkLo,
  };
  const hist = [],
    orbHist = [];
  async function initCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
        audio: false,
      });
      video.srcObject = stream;
      await video.play();
      const { FaceLandmarker, FilesetResolver } = await import(
        MP + "/vision_bundle.mjs"
      );
      const fs = await FilesetResolver.forVisionTasks(MP + "/wasm");
      const opt = (d) => ({
        baseOptions: { modelAssetPath: MODEL, delegate: d },
        outputFaceBlendshapes: true,
        runningMode: "VIDEO",
        numFaces: 1,
      });
      try {
        landmarker = await FaceLandmarker.createFromOptions(fs, opt("GPU"));
      } catch (e) {
        landmarker = await FaceLandmarker.createFromOptions(fs, opt("CPU"));
      }
      camState = "on";
    } catch (e) {
      console.warn("沒有鏡頭，改用自動模式", e);
      camState = "off";
    }
  }
  initCamera();
  setTimeout(() => {
    if (camState === "pending") camState = "off";
  }, 12000);

  function orbAt(tt) {
    for (let i = orbHist.length - 1; i >= 0; i--)
      if (orbHist[i].t <= tt) return orbHist[i];
    return orbHist[0] || { nx: 0, ny: 0 };
  }
  function stats(arr, k) {
    let m = 0;
    for (const h of arr) m += h[k];
    m /= arr.length;
    let v = 0;
    for (const h of arr) v += (h[k] - m) ** 2;
    return { m, s: Math.sqrt(v / arr.length) };
  }
  function corr(arr, a, b) {
    const A = stats(arr, a),
      B = stats(arr, b);
    if (A.s < 1e-6 || B.s < 1e-6) return 0;
    let c = 0;
    for (const h of arr) c += (h[a] - A.m) * (h[b] - B.m);
    return c / arr.length / (A.s * B.s);
  }

  /* --- 第一關的端點停留時，學習眼睛往各方向轉的數值 --- */
  const calSamples = [];
  let axX = null,
    axY = null,
    holdIdx = -1;
  function buildAxis(keys, neg, pos, ext) {
    const g = (i) => calSamples.filter((s) => s.i === i);
    const C = g(0),
      N = g(neg),
      Pp = g(pos);
    if (C.length < 6 || N.length < 8 || Pp.length < 8) return null;
    const mean = (S, k) => S.reduce((a, s) => a + s.f[k], 0) / S.length;
    const sd = (S, k) => {
      const m = mean(S, k);
      return Math.sqrt(S.reduce((a, s) => a + (s.f[k] - m) ** 2, 0) / S.length);
    };
    const w = {},
      c = {};
    let good = 0;
    for (const k of keys) {
      const d = mean(Pp, k) - mean(N, k),
        noise = (sd(C, k) + sd(N, k) + sd(Pp, k)) / 3 + 1e-4,
        snr = Math.abs(d) / noise;
      w[k] = snr > 2 ? d / (noise * noise) : 0;
      c[k] = mean(C, k);
      if (snr > 2) good++;
    }
    if (!good) return null;
    const score = (f) => keys.reduce((a, k) => a + w[k] * (f[k] - c[k]), 0);
    const sN = N.reduce((a, s) => a + score(s.f), 0) / N.length,
      sP = Pp.reduce((a, s) => a + score(s.f), 0) / Pp.length;
    const half = (sP - sN) / 2;
    if (!(half > 0)) return null;
    return {
      off: (sP + sN) / 2,
      half,
      score,
      est(f) {
        return ((score(f) - this.off) / this.half) * ext;
      },
    };
  }
  function learnAxes() {
    axX = buildAxis(["gx", "ix", "lo", "ro"], 1, 2, 0.95);
    axY = buildAxis(["gy", "iy", "up", "dn"], 3, 4, 0.92);
    if (!axX) console.warn("左右方向學不起來，改用動作相關性");
    if (!axY) console.warn("上下方向學不起來");
  }

  let lastDet = 0,
    blinkHigh = false,
    blinkStart = 0,
    sf = null;
  function detect(tn) {
    if (camState !== "on" || tn - lastDet < 33 || video.readyState < 2) return;
    lastDet = tn;
    let r;
    try {
      r = landmarker.detectForVideo(video, tn);
    } catch (e) {
      return;
    }
    const lm = r.faceLandmarks && r.faceLandmarks[0];
    if (!lm) {
      cam.face = false;
      return;
    }
    cam.face = true;
    cam.lastFace = tn;
    const bs = {};
    (
      (r.faceBlendshapes &&
        r.faceBlendshapes[0] &&
        r.faceBlendshapes[0].categories) ||
      []
    ).forEach((c) => (bs[c.categoryName] = c.score));
    const g = (n) => bs[n] || 0;
    cam.blink = (g("eyeBlinkLeft") + g("eyeBlinkRight")) / 2;
    // 自適應眨眼門檻：鏡頭在螢幕上方、或往下看時，眼皮數值平常就偏高
    if (cam.blink < cam.bBase + 0.15)
      cam.bBase = Math.min(0.5, cam.bBase + (cam.blink - cam.bBase) * 0.03);
    cam.bHi = Math.min(0.85, cam.bBase + 0.32);
    cam.bLo = Math.min(0.7, cam.bBase + 0.13);
    const rx = (a, b, c) => (lm[c].x - lm[a].x) / (lm[b].x - lm[a].x || 1e-4);
    const ry = (a, b, c) => (lm[c].y - lm[a].y) / (lm[b].y - lm[a].y || 1e-4);
    const f = {
      gx:
        (g("eyeLookInLeft") -
          g("eyeLookOutLeft") +
          g("eyeLookOutRight") -
          g("eyeLookInRight")) /
        2,
      gy:
        (g("eyeLookDownLeft") +
          g("eyeLookDownRight") -
          g("eyeLookUpLeft") -
          g("eyeLookUpRight")) /
        2,
      ix: (rx(33, 133, 468) + rx(362, 263, 473)) / 2,
      iy: (ry(159, 145, 468) + ry(386, 374, 473)) / 2,
      lo: (g("eyeLookOutLeft") + g("eyeLookInRight")) / 2,
      ro: (g("eyeLookOutRight") + g("eyeLookInLeft")) / 2,
      up: (g("eyeLookUpLeft") + g("eyeLookUpRight")) / 2,
      dn: (g("eyeLookDownLeft") + g("eyeLookDownRight")) / 2,
    };
    if (!sf) sf = { ...f };
    else for (const k in f) sf[k] += (f[k] - sf[k]) * 0.4;
    cam.f = sf;
    if (!blinkHigh && cam.blink > cam.bHi) {
      blinkHigh = true;
      blinkStart = tn;
    }
    if (blinkHigh && cam.blink < cam.bLo) {
      blinkHigh = false;
      if (tn - blinkStart < 650) onBlink();
    }
    if (cam.blink > cam.bHi + 0.08) return; // 只有眼睛幾乎闔上才暫停估計
    const ex = axX
      ? axX.est(sf)
      : Math.max(-1, Math.min(1, sf.gx * 2.4)) - cam.rawOff[0];
    const ey = axY
      ? axY.est(sf)
      : Math.max(-1, Math.min(1, sf.gy * 2.4)) - cam.rawOff[1];
    cam.est = cam.est
      ? [
          cam.est[0] + (ex - cam.est[0]) * 0.35,
          cam.est[1] + (ey - cam.est[1]) * 0.35,
        ]
      : [ex, ey];
    if (
      mode === "run" &&
      STAGE[path] &&
      STAGE[path].kind === "path" &&
      !STAGE[path].learn &&
      status === "ok"
    ) {
      const k = 0.033 / CFG.driftTau;
      if (axX) axX.off += (axX.score(sf) - axX.off) * k;
      if (axY) axY.off += (axY.score(sf) - axY.off) * k;
    }
    if (mode === "run" && holdIdx >= 0)
      calSamples.push({ i: holdIdx, f: { ...sf } });
    const o = orbAt(tn - CFG.gazeLag);
    hist.push({ t: tn, ox: o.nx, oy: o.ny, ex: cam.est[0], ey: cam.est[1] });
    while (hist.length && tn - hist[0].t > 2000) hist.shift();
    if (hist.length >= 14) {
      const G = [];
      if (stats(hist, "ox").s > 0.1) G.push(corr(hist, "ox", "ex"));
      if (stats(hist, "oy").s > 0.1) G.push(corr(hist, "oy", "ey"));
      if (G.length)
        cam.corr += (G.reduce((a, b) => a + b, 0) / G.length - cam.corr) * 0.25;
    }
  }

  /* --- 狀態：ok 跟上 / lost 方向不對 / away 看不到臉 / auto 無鏡頭 --- */
  let badT = 0,
    goodT = 0,
    lostFor = 0,
    graceUntil = 0;
  function evalStatus(tn, dt) {
    if (camState !== "on") return "auto";
    if (tn - cam.lastFace > 900) return "away";
    if (status === "away") return "ok";
    const st = STAGE[path];
    if (mode !== "run" || !st || st.kind !== "path" || st.learn || !cam.est)
      return "ok";
    if (tn < graceUntil) return "ok";
    if (cam.blink > cam.bHi) return status;
    const o = orbAt(tn - CFG.gazeLag);
    let active = 0,
      match = 0,
      miss = 0;
    const check = (on, e, usable) => {
      if (!usable || Math.abs(on) < CFG.judgeFrom) return;
      active++;
      const ratio = e / on;
      if (ratio > CFG.matchRatio) match++;
      else if (CFG.strict || ratio < 0.08) miss++;
    };
    if (!axX && !axY) {
      const c = Math.abs(cam.corr);
      if (c < 0.3) {
        badT += dt;
        goodT = 0;
      } else if (c > 0.5) {
        goodT += dt;
        badT = 0;
      }
    } else {
      check(o.nx, cam.est[0], !!axX);
      check(o.ny, cam.est[1], !!axY);
      if (!active) return status;
      if (miss && !match) {
        badT += dt;
        goodT = 0;
      } else if (match === active) {
        goodT += dt;
        badT = 0;
      }
    }
    if (status === "lost") {
      lostFor += dt;
      if (
        goodT > CFG.okAfter ||
        (CFG.autoResume > 0 && lostFor > CFG.autoResume)
      ) {
        lostFor = 0;
        graceUntil = tn + 1500;
        return "ok";
      }
      return "lost";
    }
    if (badT > CFG.lostAfter) {
      lostFor = 0;
      return "lost";
    }
    return "ok";
  }

  /* ---------------- 網點花 ---------------- */
  let blooms = [];
  function plant(x, y, size, from) {
    for (const b of blooms)
      if (Math.hypot(b.tx - x, b.ty - y) < size * 0.9) return false;
    blooms.push({
      x: from ? from[0] : x,
      y: from ? from[1] : y,
      tx: x,
      ty: y,
      size,
      born: t,
      slot: -1,
      dwell: 0,
    });
    if (blooms.length > CFG.maxBlooms) blooms.shift();
    return true;
  }

  /* ---------------- 狀態機 ---------------- */
  let mode = "idle",
    path = 0,
    tau = 0,
    speed = 0,
    glow = 0.4,
    charge = 0,
    awaitT = 0,
    rest = 0,
    dim = 0,
    pull = 0,
    streak = 0;
  let fCycle = 0,
    fPhase = "grow",
    fT = 0; // 遠近關卡
  let collected = 0,
    collectT = 0,
    lantern = [0, 0],
    lookB = null; // 收集關卡
  const plantedHolds = new Set();
  let lidT = -1,
    lidCb = null,
    lidSwapped = false;
  let ox = innerWidth / 2,
    oy = innerHeight / 2,
    os = 1,
    t = 0,
    last = performance.now();
  let pvx = 0,
    pvy = 0,
    prevN = [0, 0];
  const rip = { x: 0, y: 0, r: 0, a: 0 };
  const trail = Array.from({ length: 12 }, () => [ox, oy]);
  let trailClock = 0;
  let status = "auto";
  const kind = () => (STAGE[path] ? STAGE[path].kind : "");

  function ripple(x, y) {
    rip.x = x;
    rip.y = y;
    rip.r = 0;
    rip.a = 1;
  }
  function onBlink() {
    ripple(ox, oy);
    if (mode === "run" && kind() === "path") {
      if (status === "lost" && CFG.blinkResume) {
        status = "ok";
        badT = 0;
        lostFor = 0;
        graceUntil = performance.now() + 1800;
      }
      if (plant(ox, oy, cellSize() * (3 + Math.random() * 1.5)))
        chime(noteAt((ox - W / 2) / (W * CFG.AX)) * 2, 0.55, 3);
    }
    if (mode === "run" && kind() === "focus" && fPhase === "wait")
      focusRelease();
    if (mode === "await" && awaitT > CFG.cueMin) {
      chime(523.25, 0.6);
      chime(783.99, 0.4);
      advance();
    }
  }
  function closeLids(cb) {
    if (lidT >= 0) return;
    lidT = 0;
    lidCb = cb;
    lidSwapped = false;
  }
  function advance() {
    if (lidT >= 0) return;
    closeLids(() => {
      if (STAGE[path] && STAGE[path].learn && camState === "on") learnAxes();
      path++;
      tau = 0;
      palI = (palI + 1) % PALS.length;
      mode = "run";
      if (kind() === "focus") {
        fCycle = 0;
        fPhase = "grow";
        fT = 0;
      }
      if (kind() === "collect") setupCollect();
      hist.length = 0;
      status = camState === "on" ? "ok" : "auto";
      badT = 0;
      graceUntil = performance.now() + 1500;
    });
  }
  function startRun() {
    mode = "run";
    path = 0;
    tau = 0;
    hist.length = 0;
    calSamples.length = 0;
    plantedHolds.clear();
    status = camState === "on" ? "ok" : "auto";
    graceUntil = performance.now() + 1500;
  }
  function restart() {
    closeLids(() => {
      mode = "idle";
      idleT = 0;
      path = 0;
      tau = 0;
      charge = 0;
      blooms = [];
      collected = 0;
      palI = (palI + 1) % PALS.length;
    });
  }

  /* 遠近：光點變大停住 → 眨眼 → 縮回遠方，並放出一朵花飛到外圈 */
  function focusRelease() {
    if (fPhase !== "wait") return;
    fPhase = "shrink";
    fT = 0;
    ripple(W / 2, H / 2);
    const s = SLOTS[(fCycle * 2 + 1) % SLOTS.length],
      [x, y] = toPx(
        s[0] * (0.75 + Math.random() * 0.2),
        s[1] * (0.75 + Math.random() * 0.2),
      );
    plant(x, y, cellSize() * 3.2, [W / 2, H / 2]);
    chime(NOTES[4 + (fCycle % 4)], 0.5, 3);
  }

  /* 收集：把所有花聚到外圈六個位置，用眼睛一朵一朵收回中心 */
  function setupCollect() {
    const cell = cellSize(),
      pool = blooms.slice();
    blooms = [];
    SLOTS.forEach((s, i) => {
      const [x, y] = toPx(s[0], s[1]);
      const src = pool.pop();
      blooms.push({
        x: src ? src.x : x,
        y: src ? src.y : y,
        tx: x,
        ty: y,
        size: cell * 4.6,
        born: src ? src.born : t,
        slot: i,
        dwell: 0,
      });
    });
    const merges = pool.slice(-12).map((b, i) => {
      const s = blooms[i % 6];
      return { ...b, tx: s.tx, ty: s.ty, merge: true };
    });
    blooms = merges.concat(blooms); // 多出來的花先排前面，飛到位置後融進那朵花
    collected = 0;
    collectT = 0;
    lantern = [W / 2, H / 2];
    lookB = null;
    gazeOrb = [ox, oy];
    collectZeroed = false;
    sinceTake = 0;
    help = 0;
    lastGp = null;
    helped = 0;
    blooms.push({
      x: W / 2,
      y: H / 2,
      tx: W / 2,
      ty: H / 2,
      size: cell * 7,
      sizeT: cell * 7,
      born: t,
      slot: -2,
      dwell: 0,
    }); // 中心的大花（排最後，不會被擠掉）
  }
  function take(b) {
    if (b.taken) return;
    if (b.helped) helped++;
    b.taken = true;
    sinceTake = 0;
    help = 0;
    b.tx = W / 2;
    b.ty = H / 2;
    b.d0 = Math.hypot(b.x - W / 2, b.y - H / 2) || 1;
    ripple(b.x, b.y);
    chime(NOTES[2 + b.slot], 0.55, 3);
  }
  function finish() {
    mode = "done";
    doneAt = t;
    const c = blooms.find((x) => x.slot === -2);
    blooms = [
      c || {
        x: W / 2,
        y: H / 2,
        tx: W / 2,
        ty: H / 2,
        size: cellSize() * (5 + collected * 1.1),
        born: t,
        slot: -2,
        dwell: 0,
      },
    ];
    blooms[0].sizeT = cellSize() * (8 + collected * 1.3);
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      setTimeout(() => chime(f, 0.45, 4), i * 180),
    );
    // ★ 接上休行結束畫面：中心大花先開 3.2 秒，再打開結束畫面＋圖鑑
    setTimeout(() => {
      if (window.XiuxingEnd) XiuxingEnd.complete("eye");
    }, 3200);
  }

  function tap(e) {
    ensureAudio();
    if (mode === "done") {
      restart();
      return;
    }
    if (mode === "idle") {
      charge = 1;
      idleT = CFG.readTime;
      return;
    }
    if (mode === "run" && kind() === "collect" && e && e.clientX != null) {
      const b = blooms.find(
        (b) =>
          b.slot >= 0 &&
          !b.taken &&
          Math.hypot(b.x - e.clientX, b.y - e.clientY) < b.size * 1.6,
      );
      if (b) {
        take(b);
        return;
      }
    }
    onBlink();
  }
  glc.addEventListener("pointerdown", tap);
  glc.addEventListener("dblclick", fs);
  addEventListener("keydown", (e) => {
    ensureAudio();
    if (e.code === "Space") {
      e.preventDefault();
      tap();
    }
    if (e.key === "ArrowRight" && (mode === "run" || mode === "await")) {
      if (kind() === "collect") finish();
      else advance();
    }
    if (e.key === "f" || e.key === "F") fs();
    if (e.key === "m" || e.key === "M") muted = !muted;
    if (e.key === "d" || e.key === "D") debug = !debug;
    if (
      (e.key === "r" || e.key === "R") &&
      camState === "on" &&
      mode !== "idle"
    ) {
      closeLids(() => {
        axX = axY = null;
        startRun();
      });
    }
  });
  function fs() {
    try {
      document.fullscreenElement
        ? document.exitFullscreen()
        : glc.requestFullscreen().catch(() => {});
    } catch (e) {}
  }

  /* ---------------- 右上角：一對放鬆、半瞇的網點眼睛 ---------------- */
  let eLid = 0,
    eLook = [0, 0];
  function drawEyes(cell, dark) {
    if (camState !== "on") return;
    const away = status === "away";
    const b = away ? 1 : Math.max(0, Math.min(1, (cam.blink - 0.2) / 0.4));
    eLid += (b - eLid) * 0.3;
    const tgt = cam.est || [0, 0];
    eLook = [
      eLook[0] + (Math.max(-1, Math.min(1, tgt[0])) - eLook[0]) * 0.2,
      eLook[1] + (Math.max(-1, Math.min(1, tgt[1])) - eLook[1]) * 0.2,
    ];
    const cx = W - 74,
      cy = 44,
      ew = cell * 1.7,
      eh = cell * 0.62,
      gap = cell * 1.1;
    o2.save();
    o2.globalAlpha = away ? 0.5 : 0.9;
    for (const side of [-1, 1]) {
      const ex = cx + side * (ew + gap);
      o2.fillStyle = rgb(dark, 0.8);
      if (eLid > 0.85) {
        for (let i = 0; i <= 8; i++) {
          const x = (i / 8) * 2 - 1;
          o2.beginPath();
          o2.arc(ex + x * ew, cy + eh * 0.5 * (1 - x * x), cell * 0.15, 0, TAU);
          o2.fill();
        }
        continue;
      }
      for (let i = 0; i <= 8; i++) {
        const x = (i / 8) * 2 - 1,
          s = 1 - x * x,
          yl = eh * s * 0.7,
          yu = -eh * s * (1 - eLid) + yl * eLid;
        o2.beginPath();
        o2.arc(ex + x * ew, cy + yu, cell * 0.15, 0, TAU);
        o2.fill();
        if (i > 0 && i < 8) {
          o2.beginPath();
          o2.arc(ex + x * ew, cy + yl, cell * 0.15, 0, TAU);
          o2.fill();
        }
      }
      const open = 1 - eLid,
        px = ex + eLook[0] * ew * 0.45,
        py = cy + eh * 0.12 + eLook[1] * eh * 0.25;
      o2.fillStyle = rgb(
        status === "lost" ? dark : mix(WHITE, cAcc, 0.5),
        open,
      );
      o2.beginPath();
      o2.arc(px, py, cell * 0.34 * Math.min(1, open * 1.4), 0, TAU);
      o2.fill();
    }
    o2.restore();
  }

  /* ---------------- 眨眼提示：光球自己像眼睛一樣闔上再張開（每 1.8 秒） ---------------- */
  function blinkBump() {
    const p = (t % 1.8) / 1.8;
    return p > 0.45 && p < 0.8
      ? Math.pow(Math.sin(((p - 0.45) / 0.35) * Math.PI), 1.5)
      : 0;
  }
  let cueAmp = 0;
  /* 收集關卡：依照你實際轉得到的範圍自動放大視線（上下訊號弱也轉得到） */
  const gn = { mx: 0.6, nx: -0.6, my: 0.5, ny: -0.5 };
  function resetNorm() {
    gn.mx = 0.6;
    gn.nx = -0.6;
    gn.my = 0.5;
    gn.ny = -0.5;
  }
  function normGaze(e, dt) {
    const d = CFG.normDecay * dt,
      k = Math.min(1, dt * 4);
    gn.mx = e[0] > gn.mx ? gn.mx + (e[0] - gn.mx) * k : gn.mx - d;
    gn.nx = e[0] < gn.nx ? gn.nx + (e[0] - gn.nx) * k : gn.nx + d;
    gn.my = e[1] > gn.my ? gn.my + (e[1] - gn.my) * k : gn.my - d;
    gn.ny = e[1] < gn.ny ? gn.ny + (e[1] - gn.ny) * k : gn.ny + d;
    const fl = (a, b, f) => {
      if (a - b < 2 * f) {
        const c = (a + b) / 2;
        return [c + f, c - f];
      }
      return [a, b];
    };
    [gn.mx, gn.nx] = fl(gn.mx, gn.nx, 0.22);
    [gn.my, gn.ny] = fl(gn.my, gn.ny, 0.16);
    const cx = (gn.mx + gn.nx) / 2,
      rx = (gn.mx - gn.nx) / 2,
      cy = (gn.my + gn.ny) / 2,
      ry = (gn.my - gn.ny) / 2;
    const c = (v) => Math.max(-1.2, Math.min(1.2, v));
    return [c((e[0] - cx) / rx), c((e[1] - cy) / ry)];
  }
  let sinceTake = 0,
    help = 0,
    lastGp = null,
    helped = 0,
    idleT = 0,
    doneAt = 0,
    sat = 1,
    debug = false,
    orbVis = 0;
  const angDiff = (a, b) =>
    Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  function rezero(k) {
    // 假設你此刻在看中央，把估計值拉回中心（修正漂移）
    if (!cam.f) return;
    if (axX) axX.off += (axX.score(cam.f) - axX.off) * k;
    else if (cam.est) cam.rawOff[0] += cam.est[0] * k;
    if (axY) axY.off += (axY.score(cam.f) - axY.off) * k;
    else if (cam.est) cam.rawOff[1] += cam.est[1] * k;
    if (cam.est) cam.est = [cam.est[0] * (1 - k), cam.est[1] * (1 - k)];
  }

  /* ---------------- 文字 ----------------
   顏色取自目前色票的深色：主文字幾乎全深，提示文字往底色淡化   */
  const TX = {};
  ["title", "sub", "cue", "blinkHint", "gather", "end"].forEach(
    (id) => (TX[id] = document.getElementById(id)),
  );
  const shown = {};
  function show(id, on) {
    if (shown[id] === on) return;
    shown[id] = on;
    TX[id].classList.toggle("on", on);
  }
  function updateText(bg) {
    const root = document.documentElement.style;
    root.setProperty("--ink", rgb(mix(WHITE, bg, 0.03))); // 大字：米白
    root.setProperty("--ink-soft", rgb(mix(WHITE, bg, 0.24))); // 小字：淺灰，清楚但比大字低一階
    const closing = lidT >= 0;
    const R0 = Math.min(W, H) * 0.03;
    show("title", mode === "idle" && !closing);
    show("sub", mode === "idle" && !closing && idleT > 0.7);
    // 第一、二次換關：光球正下方
    const st = STAGE[path];
    const nearEnd =
      mode === "run" && st && st.kind === "path" && tau > st.p.dur - 1.2;
    const cueOn = (mode === "await" || nearEnd) && path <= 1 && !closing;
    if (cueOn) TX.cue.style.top = oy + R0 * os * 3.4 + 16 + "px";
    show("cue", cueOn);
    // 遠近眨眼關：固定在光點最大時的下緣，不會跟著放大縮小跳動
    const blinkOn =
      mode === "run" &&
      kind() === "focus" &&
      !closing &&
      (fCycle < 2 || fPhase === "wait");
    if (blinkOn) TX.blinkHint.style.top = H - 82 + "px"; // 畫面下方，光點放到最大也不會蓋到
    show("blinkHint", blinkOn);
    show(
      "gather",
      mode === "run" &&
        kind() === "collect" &&
        !closing &&
        collectT > 0.2 &&
        collectT < 6,
    );
    show("end", mode === "done" && t - doneAt > 0.4);
  }

  /* ---------------- 主迴圈 ---------------- */
  const trArr = new Float32Array(36),
    blArr = new Float32Array(72);
  function frame(tn) {
    const dt = Math.max(0, Math.min(0.05, (tn - last) / 1000));
    last = Math.max(last, tn);
    t += dt;
    detect(tn);
    status = evalStatus(tn, dt);
    const ex = (k) => 1 - Math.exp(-dt * k);
    const cell = cellSize();
    holdIdx = -1;

    const P = PALS[palI],
      kk = ex(lidT >= 0 ? 10 : 1.5);
    cBg = mix(cBg, P[0], kk);
    cDeep = mix(cDeep, P[1], kk);
    cAcc = mix(cAcc, P[2], kk);
    cAcc2 = mix(cAcc2, PALS[(palI + 1) % PALS.length][2], kk);

    let ringFrac = 0,
      ringA = 0,
      tx0 = W / 2,
      ty0 = H / 2,
      ts = 1,
      breathe = 0.06 * Math.sin(t * 1.6),
      follow = false,
      lidHint = false;
    let gzA = 0;
    if (mode === "idle") {
      const ready =
        camState === "on" ? cam.face && status !== "away" : camState === "off";
      idleT += dt;
      ts = 0.75;
      if (ready) charge += dt / (camState === "on" ? 1.6 : 2.4);
      else charge = Math.max(0, charge - dt * 0.5);
      ringFrac = 0;
      ringA = 0; // 開場文字在正中間，先不畫點環
      if (charge >= 1 && idleT > CFG.readTime) {
        charge = 0;
        startRun();
        chime(523.25, 0.5);
      }
      glow += ((ready ? 0.75 : 0.35) - glow) * ex(3);
    } else if (mode === "run" && kind() === "path") {
      const st = STAGE[path],
        pt = st.p;
      const want =
        lidT >= 0
          ? 0
          : CFG.waitForEyes
            ? { auto: 1, ok: 1, lost: 0, away: 0 }[status]
            : status === "away" && CFG.pauseWhenAway
              ? 0
              : 1;
      speed += (want - speed) * ex(want > speed ? 1.8 : 6);
      tau += dt * speed * CFG.speed * (reduce ? 0.7 : 1);
      if (tau >= pt.dur) {
        tau = pt.dur;
        mode = "await";
        awaitT = 0;
      }
      const q = pt.at(tau);
      [tx0, ty0] = toPx(q[0], q[1]);
      ts = q[2];
      follow = true;
      // 第一關：端點停留時學習 + 種一朵花
      if (st.learn && pt.holds) {
        const h = pt.holds.find((h) => tau >= h.t0 && tau < h.t1);
        if (h) {
          const ci = calIndexOf(h.p);
          if (tau - h.t0 > 0.45) holdIdx = ci;
          if (ci > 0 && !plantedHolds.has(h.t0) && tau - h.t0 > 0.3) {
            plantedHolds.add(h.t0);
            plant(tx0, ty0, cell * 2.6);
          }
        }
      }
      const vx = (q[0] - prevN[0]) / Math.max(dt, 1e-3),
        vy = (q[1] - prevN[1]) / Math.max(dt, 1e-3);
      if (
        speed > 0.6 &&
        (status === "ok" || status === "auto") &&
        t - lastChime > 0.5
      ) {
        const stopX =
          Math.abs(pvx) > 0.05 && Math.abs(vx) < 0.02 && Math.abs(q[0]) > 0.6;
        const stopY =
          Math.abs(pvy) > 0.05 && Math.abs(vy) < 0.02 && Math.abs(q[1]) > 0.6;
        if (stopX || stopY) {
          chime(noteAt(q[0]), 0.35);
          lastChime = t;
        }
      }
      pvx = vx;
      pvy = vy;
      prevN = [q[0], q[1]];
      ringFrac = tau / pt.dur;
      ringA = 0.3 + 0.7 * speed;
      if (status === "lost" && CFG.waitForEyes)
        breathe = 0.2 * (0.5 + 0.5 * Math.sin(t * 3));
      glow +=
        ({ auto: 0.85, ok: 1, lost: CFG.waitForEyes ? 0.3 : 0.75, away: 0 }[
          status
        ] *
          (Math.hypot(vx, vy) < 0.03 ? 0.65 : 1) -
          glow) *
        ex(2.5);
      streak =
        status === "ok" || status === "auto"
          ? Math.min(1, streak + dt / 10)
          : Math.max(0, streak - dt * 0.8);
    } else if (mode === "run" && kind() === "focus") {
      follow = true;
      if (status !== "away" && lidT < 0) fT += dt * CFG.speed;
      const FAR = 0.45,
        NEAR = 2.2;
      if (fPhase === "grow") {
        ts = FAR + (NEAR - FAR) * easeS(Math.min(1, fT / 2.6));
        if (fT >= 2.6) {
          fPhase = "wait";
          fT = 0;
        }
      } else if (fPhase === "wait") {
        ts = NEAR + 0.1 * Math.sin(t * 3);
        lidHint = true; // 眼皮輕輕眨，提示「眨一下」
        if (fT > (camState === "on" ? 4 : 1)) focusRelease();
      } else {
        ts = NEAR + (FAR - NEAR) * (1 - Math.pow(1 - Math.min(1, fT / 0.8), 3));
        if (fT >= 0.8) {
          fCycle++;
          fPhase = "grow";
          fT = 0;
          if (fCycle >= CFG.focusCycles) advance();
        }
      }
      const ph =
        fPhase === "grow"
          ? Math.min(1, fT / 2.6) * 0.6
          : fPhase === "wait"
            ? 0.6
            : 0.6 + 0.4 * Math.min(1, fT / 0.8);
      ringFrac = Math.min(1, (fCycle + ph) / CFG.focusCycles);
      ringA = 0.7;
      glow += (1 - glow) * ex(3);
    } else if (mode === "run" && kind() === "collect") {
      // 光點 = 你的視線（變小），中心是一朵大花
      ts = 0.3 + 0.03 * Math.sin(t * 2);
      if (status !== "away" && lidT < 0) {
        collectT += dt;
        sinceTake += dt;
      }
      if (!collectZeroed && collectT > 1.1) {
        if (camState === "on") {
          rezero(0.85);
          resetNorm();
        }
        collectZeroed = true;
      }
      const targets = blooms.filter((b) => b.slot >= 0 && !b.taken);
      let look = null,
        gp = null;
      if (camState === "on") {
        if (
          collectZeroed &&
          cam.est &&
          status !== "away" &&
          cam.blink < cam.bHi + 0.08
        ) {
          const g = normGaze(cam.est, dt);
          gp = toPx(g[0] * 0.9, g[1] * 0.9);
          const ga = Math.atan2(g[1] * H * CFG.AY, g[0] * W * CFG.AX),
            mag = Math.hypot(g[0], g[1]);
          if (mag > 0.32) {
            // 花越少，容許的角度越寬；正在看的那朵再多給一點寬容
            const th =
              0.55 + (0.4 * (SLOTS.length - targets.length)) / SLOTS.length;
            let best = 1e9;
            for (const b of targets) {
              const d =
                angDiff(Math.atan2(b.ty - H / 2, b.tx - W / 2), ga) -
                (b === lookB ? 0.2 : 0);
              if (d < best && d < th) {
                best = d;
                look = b;
              }
            }
          }
        }
      } else if (collectT > 1.5) {
        look = targets[0] || null;
      } // 自動模式：依序拜訪
      if (gp) lastGp = gp;
      // 保底：一段時間沒收到花，離光點最近的那朵會慢慢飄過來，不會卡住
      help +=
        ((sinceTake > CFG.helpAfter * (helped ? 0.6 : 1) && targets.length
          ? 1
          : 0) -
          help) *
        ex(2);
      if (help > 0.05 && gazeOrb && targets.length) {
        let nb = null,
          nd = 1e9;
        for (const b of targets) {
          const d = Math.hypot(b.tx - gazeOrb[0], b.ty - gazeOrb[1]);
          if (d < nd) {
            nd = d;
            nb = b;
          }
        }
        const k = ex(0.9) * help;
        nb.tx += (gazeOrb[0] - nb.tx) * k;
        nb.ty += (gazeOrb[1] - nb.ty) * k;
        if (Math.hypot(nb.x - gazeOrb[0], nb.y - gazeOrb[1]) < nb.size * 2.4) {
          look = nb;
          nb.helped = 1;
        }
      }
      for (const b of targets)
        b.dwell = b === look ? b.dwell + dt : Math.max(0, b.dwell - dt * 0.6);
      for (const b of targets)
        if (b.dwell >= CFG.dwell * (camState === "on" ? 1 : 1.4)) take(b);
      const tgt = look ? [look.x, look.y] : gp || lastGp || [W / 2, H / 2];
      gazeOrb = gazeOrb || [W / 2, H / 2];
      const k = ex(look ? 5 : 3);
      gazeOrb = [
        gazeOrb[0] + (tgt[0] - gazeOrb[0]) * k,
        gazeOrb[1] + (tgt[1] - gazeOrb[1]) * k,
      ];
      [tx0, ty0] = gazeOrb;
      follow = true;
      lookB = look;
      ringFrac = 0;
      ringA = 0;
      glow += ((look ? 0.8 : 0.5) - glow) * ex(3);
      if (
        (!targets.length && !blooms.some((b) => b.taken)) ||
        collectT > CFG.collectMax
      )
        finish();
    } else if (mode === "await") {
      awaitT += dt;
      tx0 = ox;
      ty0 = oy;
      ts = os;
      ringFrac = 1;
      ringA = 0.6 + 0.4 * Math.sin(t * 4);
      follow = true;
      lidHint = true;
      if (awaitT > (camState === "on" ? 5 : 2.6)) advance();
    } else if (mode === "done") {
      ts = 0.7;
      ringFrac = 1;
      ringA = 0.3;
      glow += (1 - glow) * ex(1.5);
      breathe = 0.1 * Math.sin(t * 1.2);
    }
    if (follow) {
      ox = tx0;
      oy = ty0;
      os += (ts - os) * ex(kind() === "focus" && mode === "run" ? 14 : 3);
    } else {
      const k = ex(2.5);
      ox += (tx0 - ox) * k;
      oy += (ty0 - oy) * k;
      os += (ts - os) * ex(3);
    }
    if (mode === "run" && kind() === "path") os = ts;
    rest += ((mode === "done" ? 0.18 : 0) - rest) * ex(1);
    dim += ((status === "away" ? 1 : 0) - dim) * ex(2);
    pull +=
      ((CFG.waitForEyes &&
      status === "lost" &&
      mode === "run" &&
      kind() === "path" &&
      cam.est
        ? 1
        : 0) -
        pull) *
      ex(2.5);
    // 跟上 → 光點有顏色；沒跟上 → 慢慢褪成黑白
    sat +=
      ((mode === "run" && kind() === "path" && status === "lost" ? 0 : 1) -
        sat) *
      ex(status === "lost" ? 1.4 : 2.5);

    // 花的移動、被收下的花飛回中心
    for (const b of blooms) {
      b.x += (b.tx - b.x) * ex(b.taken ? 3.2 : 2.2);
      b.y += (b.ty - b.y) * ex(b.taken ? 3.2 : 2.2);
      if (b.sizeT) b.size += (b.sizeT - b.size) * ex(3);
    }
    blooms = blooms.filter((b) => {
      const d = Math.hypot(b.x - b.tx, b.y - b.ty);
      if (b.merge && d < 4) return false;
      if (b.taken && d < cell * 1.2) {
        collected++;
        const c = blooms.find((x) => x.slot === -2);
        if (c) c.sizeT += cell * 1.2;
        ripple(W / 2, H / 2);
        chime(1046.5, 0.25, 2);
        return false;
      }
      return true;
    });

    let lid = 0;
    if (lidT >= 0) {
      lidT += dt / (reduce ? 1.6 : 1.2);
      if (lidT >= 0.5 && !lidSwapped) {
        lidSwapped = true;
        lidCb && lidCb();
      }
      if (lidT >= 1) lidT = -1;
      else lid = Math.sin(lidT * Math.PI);
    }
    // 眨眼提示：光球本身像眼睛一樣闔成一條線再張開，淡入出現
    cueAmp += ((lidHint && lidT < 0 ? 1 : 0) - cueAmp) * ex(lidHint ? 1.2 : 4);
    const squash = cueAmp * blinkBump();
    if (lidT < 0) lid = 0.1 * squash;

    trailClock += dt;
    if (trailClock > 1 / 30 + streak / 40) {
      trailClock = 0;
      for (let i = 11; i > 0; i--) {
        trail[i][0] = trail[i - 1][0];
        trail[i][1] = trail[i - 1][1];
      }
    }
    trail[0][0] = ox;
    trail[0][1] = oy;
    orbHist.push({
      t: tn,
      nx: (ox - W / 2) / (W * CFG.AX),
      ny: (oy - H / 2) / (H * CFG.AY),
    });
    while (orbHist.length && tn - orbHist[0].t > 3000) orbHist.shift();
    rip.r += dt * Math.min(W, H) * 0.5;
    rip.a *= Math.exp(-dt * 1.6);

    /* ---- GL ---- */
    orbVis +=
      ((mode === "idle" ? 0 : mode === "done" ? 0.35 : 1) - orbVis) *
      ex(mode === "idle" ? 6 : 1.6);
    const R0 = Math.min(W, H) * 0.03,
      R = R0 * os * (1 + 0.15 * glow) * DPR * Math.max(0.05, orbVis),
      sig = R * 2.05;
    const amp = (0.7 + 0.45 * glow + breathe) * orbVis;
    const moving = Math.min(
      1,
      Math.hypot(trail[0][0] - trail[11][0], trail[0][1] - trail[11][1]) /
        (R0 * 2),
    );
    for (let i = 0; i < 12; i++) {
      trArr[i * 3] = trail[i][0] * DPR;
      trArr[i * 3 + 1] = (H - trail[i][1]) * DPR;
      trArr[i * 3 + 2] =
        i === 0
          ? 1
          : (0.3 + 0.25 * streak) * Math.pow(1 - i / 12, 1.6) * moving;
    }
    blArr.fill(0);
    blooms.slice(-18).forEach((b, i) => {
      // 練習中只是一顆淡淡的種子（慢慢浮現），到收集關卡才開成花
      const seed = !(
        mode === "done" ||
        (mode === "run" && kind() === "collect")
      );
      let grow =
        sm((t - b.born) / (seed ? 3.2 : 1.4)) *
        (1 + 0.05 * Math.sin(t * 1.1 + i)) *
        (seed ? 0.45 : 1);
      if (b.dwell) grow *= 1 + 0.35 * Math.min(1, b.dwell / CFG.dwell); // 被看著的花慢慢綻開
      if (b.taken)
        grow *= Math.max(
          0.25,
          Math.min(1, Math.hypot(b.x - b.tx, b.y - b.ty) / b.d0 + 0.25),
        );
      if (mode === "done") grow *= 1 + 0.06 * Math.sin(t * 0.9);
      blArr[i * 4] = b.x * DPR;
      blArr[i * 4 + 1] = (H - b.y) * DPR;
      blArr[i * 4 + 2] = b.size * DPR;
      blArr[i * 4 + 3] = grow;
    });
    const bg = mix(cBg, cDeep, rest);
    let gz = [-9999, -9999, 0];
    if (gzA > 0) gz = [lantern[0] * DPR, (H - lantern[1]) * DPR, gzA];
    else if (pull > 0.02 && cam.est) {
      const [gx, gy] = toPx(
        Math.max(-1.1, Math.min(1.1, cam.est[0])),
        Math.max(-1.1, Math.min(1.1, cam.est[1])),
      );
      gz = [gx * DPR, (H - gy) * DPR, 0.3 * pull];
    }
    if (gl) {
      gl.uniform2f(U.uRes, glc.width, glc.height);
      gl.uniform1f(U.uT, t);
      gl.uniform1f(U.uCell, Math.max(3.5, cell * CFG.dotScale) * DPR);
      gl.uniform1f(U.uSig, sig);
      gl.uniform1f(U.uR, R);
      gl.uniform1f(U.uAmp, amp);
      gl.uniform1f(U.uLid, lid);
      gl.uniform1f(U.uSq, squash);
      gl.uniform1f(U.uDim, dim);
      gl.uniform1f(U.uPull, pull);
      gl.uniform1f(
        U.uBloomA,
        mode === "done"
          ? 1
          : kind() === "collect" && mode === "run"
            ? 0.85
            : 0.32,
      );
      gl.uniform3fv(U.uTr, trArr);
      gl.uniform4fv(U.uBl, blArr);
      gl.uniform3f(U.uGz, gz[0], gz[1], gz[2]);
      gl.uniform2f(U.uRipP, rip.x * DPR, (H - rip.y) * DPR);
      gl.uniform1f(U.uRipR, rip.r * DPR);
      gl.uniform1f(U.uRipA, rip.a * 0.55);
      gl.uniform3f(U.uBg, bg[0] / 255, bg[1] / 255, bg[2] / 255);
      gl.uniform3f(U.uDeep, cDeep[0] / 255, cDeep[1] / 255, cDeep[2] / 255);
      gl.uniform3f(U.uAcc, cAcc[0] / 255, cAcc[1] / 255, cAcc[2] / 255);
      gl.uniform3f(U.uAcc2, cAcc2[0] / 255, cAcc2[1] / 255, cAcc2[2] / 255);
      gl.uniform1f(U.uSat, sat);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    document.documentElement.style.setProperty("--bg", rgb(bg));

    /* ---- 疊加層 ---- */
    o2.clearRect(0, 0, W, H);
    const dark = mix(bg, WHITE, 0.3); // 疊加層的「暗色」在黑底上改成淺灰
    if (ringA > 0.01 && lid < 0.6) {
      const M = 28,
        rr = R0 * Math.min(os, 1.4) * 2.8 + cell * 1.4,
        lit = ringFrac * M;
      for (let k = 0; k < M; k++) {
        const a = -Math.PI / 2 + (k / M) * TAU,
          part = Math.max(0, Math.min(1, lit - k));
        o2.fillStyle =
          part > 0
            ? rgb(WHITE, ringA * (0.4 + 0.6 * part) * (1 - dim * 0.6))
            : rgb(dark, ringA * 0.45);
        o2.beginPath();
        o2.arc(
          ox + Math.cos(a) * rr,
          oy + Math.sin(a) * rr,
          part > 0 ? cell * 0.26 : cell * 0.15,
          0,
          TAU,
        );
        o2.fill();
      }
    }
    // 收集關卡：被看著的花外圈填滿
    if (mode === "run" && kind() === "collect") {
      for (const b of blooms) {
        if (b.slot < 0 || b.taken || !b.dwell) continue;
        const M = 16,
          rr = b.size * 1.9,
          lit = Math.min(1, b.dwell / CFG.dwell) * M;
        for (let k = 0; k < M; k++) {
          const a = -Math.PI / 2 + (k / M) * TAU,
            part = Math.max(0, Math.min(1, lit - k));
          if (!part) continue;
          o2.fillStyle = rgb(cAcc, 0.4 + 0.6 * part);
          o2.beginPath();
          o2.arc(
            b.x + Math.cos(a) * rr,
            b.y + Math.sin(a) * rr,
            cell * 0.2,
            0,
            TAU,
          );
          o2.fill();
        }
      }
    }
    // 眨眼提示
    if (lidHint && lidT < 0) {
    }
    const gap = cell * 2.3,
      ix0 = W / 2 - (gap * (STAGE.length - 1)) / 2,
      iy = H - 22;
    for (let k = 0; k < STAGE.length; k++) {
      const isCur = (mode === "run" || mode === "await") && k === path,
        isDone = k < path || mode === "done";
      o2.fillStyle = isDone ? rgb(cAcc, 0.95) : rgb(dark, isCur ? 0.9 : 0.5);
      o2.beginPath();
      o2.arc(
        ix0 + k * gap,
        iy,
        isCur ? cell * 0.34 + cell * 0.06 * Math.sin(t * 2.5) : cell * 0.2,
        0,
        TAU,
      );
      o2.fill();
    }
    drawEyes(cell, dark);
    // D：顯示偵測到的視線位置（灰點），試玩前可以先確認這個人的眼睛偵測得到
    if (debug && cam.est) {
      const [gx, gy] = toPx(
        Math.max(-1.1, Math.min(1.1, cam.est[0])),
        Math.max(-1.1, Math.min(1.1, cam.est[1])),
      );
      o2.strokeStyle = rgb(WHITE, 0.7);
      o2.lineWidth = 1.5;
      o2.beginPath();
      o2.arc(gx, gy, cell * 1.2, 0, TAU);
      o2.stroke();
      o2.fillStyle = rgb(WHITE, 0.8);
      o2.font = "12px monospace";
      o2.fillText(
        status + (axX ? "" : " (左右未學到)") + (axY ? "" : " (上下未學到)"),
        16,
        H - 16,
      );
    }
    updateText(bg);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
