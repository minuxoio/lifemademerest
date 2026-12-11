overlay.addEventListener('lily-hidden', () => overlay.remove());

const loader = document.getElementById('m');
document.querySelectorAll('[data-loader-progress]').forEach(button => {
  button.addEventListener('click', () => loader.setProgress(Number(button.dataset.loaderProgress)));
});
document.getElementById('complete-loader').addEventListener('click', () => loader.complete());
document.getElementById('restart-loader').addEventListener('click', () => {
  loader.restart();
  loader.setProgress(0);
});
