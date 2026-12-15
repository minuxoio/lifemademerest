(() => {
  // 只在開發者開啟時建立網格，不監聽滑鼠或改動遊戲容器。
  let guide;
  window.addEventListener("keydown", (event) => {
    if (!event.shiftKey || event.code !== "KeyG" || event.ctrlKey || event.metaKey ||
        event.altKey || event.repeat || event.isComposing ||
        event.target.isContentEditable || event.target.matches?.("textarea, select, input:not([type=range])")) return;
    if (guide) {
      guide.remove();
      guide = null;
      return;
    }
    guide = document.createElement("div");
    guide.className = "layoutGuide";
    guide.setAttribute("aria-hidden", "true");
    const columns = Number(getComputedStyle(document.documentElement).getPropertyValue("--gridColumns"));
    for (let i = 0; i < columns; i++) guide.append(document.createElement("i"));
    document.body.append(guide);
  });
})();
