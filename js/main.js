// Entry point: wires the upload flow to the 3-D museum.
import { initUploadUI } from './ui.js';
import { buildCourse } from './course.js';
import { createTerrain } from './terrain.js';
import { createMuseum } from './museum.js';
import { createControls } from './controls.js';

// Touch-capable devices get the on-screen controls. maxTouchPoints catches
// tablets with a keyboard attached, which report a fine pointer but have no
// other way to move; keyboard and mouse stay bound regardless, so a touchscreen
// laptop simply gets both schemes.
const isTouch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
if (isTouch) {
  document.body.classList.add('touch');
  document.querySelector('.controls-hint').textContent =
    'Stick to walk · drag to look · button to jump';
}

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

// Two short blinks, so it registers as something that just happened to you
// rather than a label that sits there. Timers are cleared first in case you
// fall again before the previous notice has finished.
const RESPAWN_BLINKS = [[0, true], [280, false], [470, true], [750, false]];
let respawnTimers = [];

function flashRespawnNotice() {
  const notice = document.getElementById('respawn-notice');
  respawnTimers.forEach(clearTimeout);
  respawnTimers = RESPAWN_BLINKS.map(([delay, visible]) =>
    setTimeout(() => { notice.hidden = !visible; }, delay));
}

function startMuseum(photos) {
  const course = buildCourse(photos);
  let museum;
  try {
    museum = createMuseum(photos, course);
  } catch {
    document.getElementById('upload-screen').hidden = false;
    fatal('Could not start the 3-D renderer on this device.');
    return;
  }

  const touchControls = document.getElementById('touch-controls');
  const controls = createControls(museum.camera, createTerrain(course), isTouch ? {
    joystick: document.getElementById('joystick'),
    knob: document.getElementById('joystick-knob'),
    jumpButton: document.getElementById('jump-btn'),
  } : null, flashRespawnNotice);
  document.body.appendChild(museum.renderer.domElement);

  const pauseOverlay = document.getElementById('pause-overlay');
  const crosshair = document.getElementById('crosshair');
  if (isTouch) {
    pauseOverlay.querySelector('p').textContent =
      'Stick to walk · drag to look · button to jump';
    pauseOverlay.querySelector('.resume').textContent = 'Tap to resume';
  }

  function setPaused(paused) {
    controls.setActive(!paused);
    pauseOverlay.hidden = !paused;
    crosshair.hidden = paused || isTouch;
    if (isTouch) touchControls.hidden = paused;
    document.body.classList.toggle('playing', !paused);
  }

  window.addEventListener('keydown', e => {
    if (e.code === 'Escape') setPaused(true);
  });
  pauseOverlay.addEventListener('click', () => setPaused(false));
  document.getElementById('pause-btn').addEventListener('click', () => setPaused(true));
  window.addEventListener('resize', museum.resize);

  setPaused(false);

  let last = performance.now();
  (function tick(now = last) {
    requestAnimationFrame(tick);
    const dtFrames = Math.min(now - last, 100) / (1000 / 60);
    last = now;
    controls.update(dtFrames);
    museum.update(now / 1000);
    museum.renderer.render(museum.scene, museum.camera);
  })();
}
