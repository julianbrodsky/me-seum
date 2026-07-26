// First-person controls: mouse look + WASD/arrows + spacebar on desktop,
// virtual joystick + drag-to-look + jump button on touch devices. No pointer
// lock (Safari-friendly). Movement is delta-time based, normalized to the
// 60 Hz feel the constants were tuned at.
import { PLAYER, SLIDE } from './config.js';

const THREE = window.THREE;

export function createControls(camera, terrain, touchUI = null, onRespawn = null) {
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const keys = new Set();
  const maxPitch = Math.PI * 0.44;
  let active = false;
  let verticalVelocity = 0;
  let onGround = true;
  let slideSpeed = 0;

  // Touch state, fed by the handlers in bindTouch.
  const stick = { x: 0, y: 0 };   // joystick vector, each axis in [-1, 1]
  let jumpHeld = false;

  window.addEventListener('mousemove', e => {
    if (!active) return;
    applyLook(e.movementX, e.movementY, PLAYER.lookSensitivity);
  });

  window.addEventListener('keydown', e => {
    if (!active) return;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    keys.add(e.code);
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  if (touchUI) bindTouch(touchUI);

  function applyLook(dx, dy, sensitivity) {
    euler.setFromQuaternion(camera.quaternion);
    euler.y -= dx * sensitivity;
    euler.x -= dy * sensitivity;
    euler.x = Math.max(-maxPitch, Math.min(maxPitch, euler.x));
    camera.quaternion.setFromEuler(euler);
  }

  function bindTouch({ joystick, knob, jumpButton }) {
    const lookSensitivity = PLAYER.lookSensitivity * 2.2;
    let joyTouchId = null;
    let joyCenter = { x: 0, y: 0 };
    let joyRadius = 44;
    let lookTouchId = null;
    let lastX = 0;
    let lastY = 0;

    joystick.addEventListener('touchstart', e => {
      e.preventDefault();
      if (joyTouchId !== null) return;
      const t = e.changedTouches[0];
      joyTouchId = t.identifier;
      const rect = joystick.getBoundingClientRect();
      joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      joyRadius = rect.width * 0.35;
      moveKnob(t);
    }, { passive: false });

    joystick.addEventListener('touchmove', e => {
      e.preventDefault();
      const t = [...e.changedTouches].find(t => t.identifier === joyTouchId);
      if (t) moveKnob(t);
    }, { passive: false });

    const endJoy = e => {
      if (![...e.changedTouches].some(t => t.identifier === joyTouchId)) return;
      joyTouchId = null;
      stick.x = stick.y = 0;
      knob.style.transform = 'translate(0px, 0px)';
    };
    joystick.addEventListener('touchend', endJoy);
    joystick.addEventListener('touchcancel', endJoy);

    function moveKnob(t) {
      let dx = t.clientX - joyCenter.x;
      let dy = t.clientY - joyCenter.y;
      const len = Math.hypot(dx, dy);
      if (len > joyRadius) {
        dx *= joyRadius / len;
        dy *= joyRadius / len;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      stick.x = dx / joyRadius;
      stick.y = -dy / joyRadius;   // screen-up means forward
    }

    jumpButton.addEventListener('touchstart', e => {
      e.preventDefault();
      jumpHeld = true;
    }, { passive: false });
    jumpButton.addEventListener('touchend', () => { jumpHeld = false; });
    jumpButton.addEventListener('touchcancel', () => { jumpHeld = false; });

    // A touch anywhere on the scene itself (not on the UI) drags the view.
    window.addEventListener('touchstart', e => {
      if (!active || lookTouchId !== null) return;
      if (!e.target.classList || !e.target.classList.contains('scene')) return;
      const t = e.changedTouches[0];
      lookTouchId = t.identifier;
      lastX = t.clientX;
      lastY = t.clientY;
    }, { passive: false });

    window.addEventListener('touchmove', e => {
      if (!active || lookTouchId === null) return;
      const t = [...e.changedTouches].find(t => t.identifier === lookTouchId);
      if (!t) return;
      e.preventDefault();
      applyLook(t.clientX - lastX, t.clientY - lastY, lookSensitivity);
      lastX = t.clientX;
      lastY = t.clientY;
    }, { passive: false });

    const endLook = e => {
      if ([...e.changedTouches].some(t => t.identifier === lookTouchId)) lookTouchId = null;
    };
    window.addEventListener('touchend', endLook);
    window.addEventListener('touchcancel', endLook);
  }

  function setActive(value) {
    active = value;
    if (!value) {
      keys.clear();
      jumpHeld = false;
      stick.x = stick.y = 0;
    }
  }

  function update(dtFrames) {
    if (!active) return;

    euler.setFromQuaternion(camera.quaternion);
    forward.set(-Math.sin(euler.y), 0, -Math.cos(euler.y));
    right.set(Math.cos(euler.y), 0, -Math.sin(euler.y));

    let feetY = camera.position.y - PLAYER.eyeHeight;
    const fromX = camera.position.x;
    const fromZ = camera.position.z;

    const step = PLAYER.moveSpeed * dtFrames;
    if (keys.has('KeyW') || keys.has('ArrowUp'))    camera.position.addScaledVector(forward,  step);
    if (keys.has('KeyS') || keys.has('ArrowDown'))  camera.position.addScaledVector(forward, -step);
    if (keys.has('KeyA') || keys.has('ArrowLeft'))  camera.position.addScaledVector(right,  -step);
    if (keys.has('KeyD') || keys.has('ArrowRight')) camera.position.addScaledVector(right,   step);
    if (stick.x || stick.y) {
      camera.position.addScaledVector(forward, stick.y * step);
      camera.position.addScaledVector(right, stick.x * step);
    }

    // The slide carries you. Steering still works on top of it, which is the
    // whole game up there — pick your line, the rails keep you honest.
    // Riding, not strictly standing: running down a slope leaves your feet off
    // the deck most frames, and gating this on contact made the slide crawl —
    // slower than walking, with a push landing only one frame in four.
    const riding = terrain.slideStateAt(fromX, fromZ, feetY);
    if (riding) {
      slideSpeed = riding.onRamp
        ? Math.min(SLIDE.maxSpeed, slideSpeed + SLIDE.acceleration * dtFrames)
        : Math.max(0, slideSpeed - SLIDE.friction * dtFrames);
      camera.position.x += riding.dx * slideSpeed * dtFrames;
      camera.position.z += riding.dz * slideSpeed * dtFrames;
    } else {
      slideSpeed = 0;
    }

    terrain.confine(camera.position, feetY);

    // Back out of anything solid. Retrying each axis on its own lets the player
    // slide along a staircase or a donut instead of sticking to it.
    if (terrain.isBlocked(camera.position.x, camera.position.z, feetY)) {
      if (!terrain.isBlocked(camera.position.x, fromZ, feetY)) {
        camera.position.z = fromZ;
      } else if (!terrain.isBlocked(fromX, camera.position.z, feetY)) {
        camera.position.x = fromX;
      } else {
        camera.position.x = fromX;
        camera.position.z = fromZ;
      }
    }

    // Settle onto whatever is underfoot: walking off a step drops you, walking
    // into one lifts you, and the stairwell drops you onto the stairs. Only
    // offer the step up while actually standing, so a fall stays a fall.
    const ground = terrain.groundHeightAt(
      camera.position.x, camera.position.z, feetY, onGround
    );

    if ((keys.has('Space') || jumpHeld) && feetY <= ground + 1e-3) {
      verticalVelocity = PLAYER.jumpVelocity;
    }
    verticalVelocity -= PLAYER.gravity * dtFrames;
    feetY += verticalVelocity * dtFrames;
    onGround = feetY <= ground;
    if (onGround) {
      feetY = ground;
      verticalVelocity = 0;
    }
    camera.position.y = feetY + PLAYER.eyeHeight;

    // Missed the jump. Back to the gallery.
    if (terrain.isOverTheEdge(feetY)) respawn();
  }

  function respawn() {
    camera.position.set(0, PLAYER.eyeHeight, 0);
    verticalVelocity = 0;
    onGround = true;
    slideSpeed = 0;
    onRespawn?.();
  }

  return { setActive, update, respawn };
}
