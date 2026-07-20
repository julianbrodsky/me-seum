// First-person controls: mouse look, WASD/arrow movement, spacebar jump.
// Plain mousemove deltas (no pointer lock) so Safari behaves. Movement is
// delta-time based, normalized to the 60 Hz feel the constants were tuned at.
import { GALLERY, PLAYER } from './config.js';

const THREE = window.THREE;

export function createControls(camera) {
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const keys = new Set();
  const bound = GALLERY.roomSize / 2 - PLAYER.wallMargin;
  const maxPitch = Math.PI * 0.44;
  let active = false;
  let verticalVelocity = 0;

  window.addEventListener('mousemove', e => {
    if (!active) return;
    euler.setFromQuaternion(camera.quaternion);
    euler.y -= e.movementX * PLAYER.lookSensitivity;
    euler.x -= e.movementY * PLAYER.lookSensitivity;
    euler.x = Math.max(-maxPitch, Math.min(maxPitch, euler.x));
    camera.quaternion.setFromEuler(euler);
  });

  window.addEventListener('keydown', e => {
    if (!active) return;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    keys.add(e.code);
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  function setActive(value) {
    active = value;
    if (!value) keys.clear();
  }

  function update(dtFrames) {
    if (!active) return;

    euler.setFromQuaternion(camera.quaternion);
    forward.set(-Math.sin(euler.y), 0, -Math.cos(euler.y));
    right.set(Math.cos(euler.y), 0, -Math.sin(euler.y));

    const step = PLAYER.moveSpeed * dtFrames;
    if (keys.has('KeyW') || keys.has('ArrowUp'))    camera.position.addScaledVector(forward,  step);
    if (keys.has('KeyS') || keys.has('ArrowDown'))  camera.position.addScaledVector(forward, -step);
    if (keys.has('KeyA') || keys.has('ArrowLeft'))  camera.position.addScaledVector(right,  -step);
    if (keys.has('KeyD') || keys.has('ArrowRight')) camera.position.addScaledVector(right,   step);

    const grounded = camera.position.y <= PLAYER.eyeHeight + 1e-4;
    if (keys.has('Space') && grounded) verticalVelocity = PLAYER.jumpVelocity;
    verticalVelocity -= PLAYER.gravity * dtFrames;
    camera.position.y += verticalVelocity * dtFrames;
    if (camera.position.y <= PLAYER.eyeHeight) {
      camera.position.y = PLAYER.eyeHeight;
      verticalVelocity = 0;
    }

    camera.position.x = Math.max(-bound, Math.min(bound, camera.position.x));
    camera.position.z = Math.max(-bound, Math.min(bound, camera.position.z));
  }

  return { setActive, update };
}
