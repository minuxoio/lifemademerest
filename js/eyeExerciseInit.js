XiuxingFrame.init({
  game: "eye",
  onStart: () => EyeGame.start(),   // 按「開始休行」→ 拿起望遠鏡開始看星星
  onPause: () => EyeGame.pause(),
  onResume: () => EyeGame.resume(),
});
