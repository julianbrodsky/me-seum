// Entry point: wires the upload flow to the 3-D museum.
import { initUploadUI } from './ui.js';
import { createMuseum } from './museum.js';
import { createControls } from './controls.js';

function fatal(message) {
  const li = document.createElement('li');
  li.textContent = message;
  document.getElementById('status').replaceChildren(li);
}

if (window.THREE) {
  initUploadUI({ onEnter: startMuseum });
} else {
  fatal('The 3-D engine failed to load. Check your connection and reload the page.');
}

function startMuseum(photos) {
  let museum;
  try {
    museum = createMuseum(photos);
  } catch {
    document.getElementById('upload-screen').hidden = false;
    fatal('Could not start the 3-D renderer on this device.');
    return;
  }
  const controls = createControls(museum.camera);
  document.body.appendChild(museum.renderer.domElement);

  const pauseOverlay = document.getElementById('pause-overlay');
  const crosshair = document.getElementById('crosshair');

  function setPaused(paused) {
    controls.setActive(!paused);
    pauseOverlay.hidden = !paused;
    crosshair.hidden = paused;
    document.body.classList.toggle('playing', !paused);
  }

  window.addEventListener('keydown', e => {
    if (e.code === 'Escape') setPaused(true);
  });
  pauseOverlay.addEventListener('click', () => setPaused(false));
  window.addEventListener('resize', museum.resize);

  setPaused(false);

  let last = performance.now();
  (function tick(now = last) {
    requestAnimationFrame(tick);
    const dtFrames = Math.min(now - last, 100) / (1000 / 60);
    last = now;
    controls.update(dtFrames);
    museum.renderer.render(museum.scene, museum.camera);
  })();
}
