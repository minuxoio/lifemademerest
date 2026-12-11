XiuxingFrame.init({
  game: 'twist',
  onStart:  startCamera,   // 按「開始休行」→ 開鏡頭、載入偵測、開始走
  onPause:  pauseGame,
  onResume: resumeGame
});
