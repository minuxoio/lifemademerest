// 人體偵測放在背景執行緒：主畫面每一格不用等偵測算完，畫面才不會一頓一頓的
let landmarker = null;
// MediaPipe 載入模型時會用 importScripts，所以這裡用「一般」的 worker，載入它的 CommonJS 版本
function loadVision(urls) {
  let lastErr;
  for (const url of urls) {
    try {
      self.module = { exports: {} };
      self.exports = self.module.exports;
      importScripts(url);
      const lib = self.module.exports;
      if (lib && lib.PoseLandmarker) return lib;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("找不到 PoseLandmarker");
}
self.onmessage = async (e) => {
  const m = e.data;
  if (m.type === "init") {
    try {
      const { PoseLandmarker, FilesetResolver } = loadVision(m.urls);
      const fs = await FilesetResolver.forVisionTasks(m.wasm);
      const opts = (d) => ({ baseOptions: { modelAssetPath: m.model, delegate: d }, runningMode: "VIDEO", numPoses: 1 });
      try {
        landmarker = await PoseLandmarker.createFromOptions(fs, opts("GPU"));
      } catch {
        landmarker = await PoseLandmarker.createFromOptions(fs, opts("CPU"));
      }
      self.postMessage({ type: "ready" });
    } catch (err) {
      self.postMessage({ type: "error", msg: String((err && err.message) || err) });
    }
  } else if (m.type === "frame") {
    let out = { type: "result", lm: null, wl: null };
    try {
      const res = landmarker.detectForVideo(m.bitmap, m.t);
      out.lm = (res.landmarks && res.landmarks[0]) || null;
      out.wl = (res.worldLandmarks && res.worldLandmarks[0]) || null;
    } catch (err) {
      out.err = String(err);
    }
    m.bitmap.close();
    self.postMessage(out);
  } else if (m.type === "close") {
    try { landmarker && landmarker.close(); } catch (e) {}
    self.close();
  }
};
