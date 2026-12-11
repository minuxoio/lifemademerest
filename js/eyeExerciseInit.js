XiuxingFrame.init({
  game: "eye",
  onStart: () => EyeGame.start(),   // 按「開始休行」→ 小鳥開始飛
  onPause: () => EyeGame.pause(),
  onResume: () => EyeGame.resume(),
});
