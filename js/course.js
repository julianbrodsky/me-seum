// The parkour course outside the arch: a ledge, then one platform per photo
// spiralling out into space. Each platform's footprint carries its photo's
// proportions, so a panorama is a long runway and a portrait is a stepping
// stone. Built once and shared — the scene draws these, the movement code
// stands on them.
import { COURSE, LOWER } from './config.js';

// Keep the photo's shape, but never let the short side get too narrow to land
// on: a tall portrait is scaled up rather than served as a tightrope.
function footprint(aspect) {
  let width = aspect >= 1 ? COURSE.longSide : COURSE.longSide * aspect;
  let depth = aspect >= 1 ? COURSE.longSide / aspect : COURSE.longSide;
  const shortest = Math.min(width, depth);
  if (shortest < COURSE.minSide) {
    const scale = COURSE.minSide / shortest;
    width *= scale;
    depth *= scale;
  }
  return { width, depth };
}

export function buildCourse(photos) {
  const half = LOWER.roomSize / 2;

  // The ledge butts up against the archway so there is continuous floor from
  // the donut room out onto the course.
  const platforms = [{
    photo: null,
    x: 0,
    z: -half - COURSE.ledgeDepth / 2,
    y: LOWER.floorY,
    width: COURSE.ledgeHalfWidth * 2,
    depth: COURSE.ledgeDepth,
  }];

  // Step the angle by arc length rather than a fixed rotation, otherwise the
  // gaps stretch as the spiral widens and the last jumps become impossible.
  let theta = -Math.PI / 2;          // straight out through the arch
  let radius = COURSE.startRadius;
  let y = LOWER.floorY + 0.8;

  for (const photo of photos) {
    const { width, depth } = footprint(photo.aspect);
    platforms.push({
      photo,
      x: Math.cos(theta) * radius,
      z: Math.sin(theta) * radius,
      y, width, depth,
    });
    theta += COURSE.arcStep / radius;
    radius += COURSE.radiusStep;
    y += COURSE.rise;
  }

  return { platforms };
}
