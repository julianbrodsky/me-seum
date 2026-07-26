// The parkour course outside the arch: a ledge, then one platform per photo
// spiralling out into space. Each platform's footprint carries its photo's
// proportions, so a panorama is a long runway and a portrait is a stepping
// stone. Built once and shared — the scene draws these, the movement code
// stands on them.
import { COURSE, LOWER, SLIDE } from './config.js';

// Keep the photo's shape, but never let the short side get too narrow to land
// on: a tall portrait is scaled up rather than served as a tightrope.
//
// The upper bound matters just as much. A 12:1 panorama, scaled until its short
// side was landable, came out twenty-six units long — wider than the gaps
// between platforms, so it swallowed its neighbours. Past that limit the
// footprint stops tracking the photo and the print is fitted inside it instead,
// which keeps the photo itself undistorted.
function footprint(aspect) {
  let width = aspect >= 1 ? COURSE.longSide : COURSE.longSide * aspect;
  let depth = aspect >= 1 ? COURSE.longSide / aspect : COURSE.longSide;

  const shortest = Math.min(width, depth);
  if (shortest < COURSE.minSide) {
    const scale = COURSE.minSide / shortest;
    width *= scale;
    depth *= scale;
  }
  return {
    width: Math.min(width, COURSE.maxSide),
    depth: Math.min(depth, COURSE.maxSide),
  };
}

// How far a platform reaches from its centre in the given direction. Used to
// set the slide down beyond whatever footprint the last photo produced.
function reachAlong(platform, dx, dz) {
  return Math.abs(dx) * platform.width / 2 + Math.abs(dz) * platform.depth / 2;
}

// The slide, laid out in its own frame: a start point on the lip, a direction
// down the hill, and a sideways axis for the guardrails.
function buildSlide(platforms) {
  const last = platforms[platforms.length - 1];
  const previous = platforms[platforms.length - 2];

  // Carry on the way the player was already running.
  let dx = last.x - previous.x;
  let dz = last.z - previous.z;
  const length = Math.hypot(dx, dz);
  dx /= length;
  dz /= length;

  const clearance = reachAlong(last, dx, dz) + SLIDE.gap;
  const topY = last.y - SLIDE.lipDrop;

  return {
    x: last.x + dx * clearance,
    z: last.z + dz * clearance,
    dx, dz,
    rx: -dz, rz: dx,               // sideways, for the rails
    topY,
    bottomY: topY - SLIDE.drop,
    length: SLIDE.length,
    total: SLIDE.length + SLIDE.runout,
    halfWidth: SLIDE.halfWidth,
  };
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

  return { platforms, slide: buildSlide(platforms) };
}
