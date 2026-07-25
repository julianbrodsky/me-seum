// Where the floor is. Both the scene builder and the movement code read their
// heights from here, so the stairs you see and the stairs you walk on can
// never drift apart.
import { GALLERY, LOWER, PLAYER, STAIRWELL } from './config.js';

export const STEP_RISE = -LOWER.floorY / STAIRWELL.steps;
export const STEP_RUN = (STAIRWELL.maxX - STAIRWELL.minX) / STAIRWELL.steps;

// How far above your feet a surface can be and still be walked onto rather
// than jumped onto. One step plus a little slack.
const STEP_TOLERANCE = STEP_RISE + 0.12;

export function inStairwell(x, z) {
  return x >= STAIRWELL.minX && x <= STAIRWELL.maxX
      && z >= STAIRWELL.minZ && z <= STAIRWELL.maxZ;
}

function inLowerRoom(x, z) {
  const half = LOWER.roomSize / 2;
  return Math.abs(x) <= half && Math.abs(z) <= half;
}

// Top surface of the step covering x. Steps are numbered from the gallery
// floor down, so the first one you tread on has already dropped you a step.
export function stepSurfaceAt(x) {
  const i = Math.floor((x - STAIRWELL.minX) / STEP_RUN);
  const clamped = Math.min(Math.max(i, 0), STAIRWELL.steps - 1);
  return -(clamped + 1) * STEP_RISE;
}

// The surface the player stands on at (x, z), given where their feet are now.
// Surfaces too far above the feet are ignored, which is what stops someone in
// the donut room from being yanked up through the gallery floor; when nothing
// is within reach the lowest surface is returned and the player falls to it.
export function groundHeightAt(x, z, feetY) {
  const surfaces = [inStairwell(x, z) ? stepSurfaceAt(x) : 0];
  if (inLowerRoom(x, z)) surfaces.push(LOWER.floorY);

  const reachable = surfaces.filter(y => y <= feetY + STEP_TOLERANCE);
  return reachable.length ? Math.max(...reachable) : Math.min(...surfaces);
}

// The donut room is smaller than the gallery, so which walls hem you in
// depends on which floor you are on.
export function horizontalBoundAt(feetY) {
  const size = feetY < LOWER.ceilingY ? LOWER.roomSize : GALLERY.roomSize;
  return size / 2 - PLAYER.wallMargin;
}
