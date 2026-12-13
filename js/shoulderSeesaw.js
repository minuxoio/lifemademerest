const shoulderSteps = [
  "小鳥、葉子、花朵隨機落在肩膀上。",
  "抬動對應的肩膀，將物件抖掉。",
  "抖走肩上的負擔，一身輕鬆！",
];

XiuxingFrame.init({
  game: "shrug",
  intro: {
    ...XiuxingFrame.GAMES.shrug,
    intro: "",
    steps: shoulderSteps,
    howto: [
      "小鳥、落葉和花朵都把你的肩膀當成休息的地方了！動一動肩膀，把這些不速之客通通抖掉，順便卸下一身疲憊。",
    ],
    cam: "",
  },
});
