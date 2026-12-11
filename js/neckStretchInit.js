XiuxingFrame.init({
  game: "neck",
  onStart: () => NeckGame.start(),
  onPause: () => NeckGame.pause(),
  onResume: () => NeckGame.resume(),
});
