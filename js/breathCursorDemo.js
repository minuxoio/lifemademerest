// 範例用：切換深淺底時，順便告訴游標要換疊加方式
let light = false;
function toggleBg() {
  light = !light;
  document.body.style.background = light ? '#f4f3ef' : '#0d0e0e';
  document.body.style.color = light ? '#222' : '#ddd';
  BreathCursor.setBackground(light ? 'light' : 'dark');
}

document.getElementById('toggle-background').addEventListener('click', toggleBg);
