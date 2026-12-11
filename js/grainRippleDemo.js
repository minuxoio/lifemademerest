GrainRipple.init({ accent:'#C9B8F0', strength:1 });

document.getElementById('trigger-wave').addEventListener('click', () => {
  GrainRipple.wave(innerWidth / 2, innerHeight / 2, 1);
});
