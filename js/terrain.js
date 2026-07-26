// Where the floor is, what you can't walk through, and where the walls are.
// The scene builder draws from the same config this reads, so what you see and
// what you collide with stay in step.
import {
  ARCH, DONUTS, DONUT_BOB, GALLERY, LOWER, PLAYER, RESPAWN, SLIDE, STAIRWELL,
} from './config.js';

export const STEP_RISE = -LOWER.floorY / STAIRWELL.steps;
export const STEP_RUN = (STAIRWELL.maxX - STAIRWELL.minX) / STAIRWELL.steps;

// How far above your feet a surface can be and still be walked onto rather
// than jumped onto. One step plus a little slack.
const STEP_TOLERANCE = STEP_RISE + 0.12;

export function inStairwell(x, z) {
  return x >= STAIRWELL.minX && x <= STAIRWELL.maxX
      && z >= STAIRWELL.minZ && z <= STAIRWELL.maxZ;
}

// Top surface of the step covering x. Steps are numbered from the gallery
// floor down, so the first one you tread on has already dropped you a step.
export function stepSurfaceAt(x) {
  const i = Math.floor((x - STAIRWELL.minX) / STEP_RUN);
  const clamped = Math.min(Math.max(i, 0), STAIRWELL.steps - 1);
  return -(clamped + 1) * STEP_RISE;
}

const clampTo = (value, limit) => Math.max(-limit, Math.min(limit, value));

export function createTerrain(course) {
  const galleryHalf = GALLERY.roomSize / 2;
  const lowerHalf = LOWER.roomSize / 2;
  const galleryBound = galleryHalf - PLAYER.wallMargin;
  const lowerBound = lowerHalf - PLAYER.wallMargin;

  // Donuts get a fixed upright cylinder rather than one that follows the bob,
  // so a donut drifting downwards can never shove the player.
  const donuts = DONUTS.map(d => ({
    x: d.x,
    z: d.z,
    radius: d.radius + d.tube + PLAYER.bodyRadius,
    minY: d.baseY - DONUT_BOB - d.tube,
    maxY: d.baseY + DONUT_BOB + d.tube,
  }));

  const onPlatform = (p, x, z) =>
    Math.abs(x - p.x) <= p.width / 2 && Math.abs(z - p.z) <= p.depth / 2;

  // ── The slide ──────────────────────────────────────────────────────────────
  // It runs at whatever angle the course happened to end on, so everything is
  // done in its own frame: `along` down the hill, `lateral` across it.
  const slide = course.slide;

  const slideFrame = (x, z) => {
    const px = x - slide.x;
    const pz = z - slide.z;
    return {
      along: px * slide.dx + pz * slide.dz,
      lateral: px * slide.rx + pz * slide.rz,
    };
  };

  // Height of the deck a given distance down it, ignoring how far across you
  // are. Null past either end.
  function deckHeightAt(along) {
    if (along < 0 || along > slide.total) return null;
    if (along <= slide.length) {
      return slide.topY - SLIDE.drop * (along / slide.length);
    }
    return slide.bottomY;                       // the flat runout
  }

  // What holds you up: only the deck itself, so stepping past a rail would
  // drop you — except the rails never let that happen.
  function slideSurface(along, lateral) {
    if (Math.abs(lateral) > slide.halfWidth) return null;
    return deckHeightAt(along);
  }

  // Whether the player is riding the deck rather than sailing over it or
  // falling past it. Deliberately reaches a little wider than the deck: a
  // frame's movement can carry you just past a rail, and the rail has to be
  // able to catch you there. Anyone further out than that is not on the slide
  // at all and is left to fall.
  const RAIL_GRAB = 1.5;

  function ridingSlide(x, z, feetY) {
    const { along, lateral } = slideFrame(x, z);
    const surface = deckHeightAt(along);
    if (surface === null) return null;
    if (Math.abs(lateral) > slide.halfWidth + RAIL_GRAB) return null;
    if (feetY < surface - 0.6 || feetY > surface + 4) return null;
    return { along, lateral, surface };
  }

  // The surface the player stands on, given where their feet are now.
  //
  // canStepUp is what separates walking from falling. On foot you may be lifted
  // onto something slightly above you, which is how stairs are climbed. In
  // mid-air you may not: only surfaces already at or below your feet can catch
  // you. Without that distinction a fall could be undone by drifting under a
  // platform, which snatched the player up onto it instead of letting them
  // drop.
  //
  // Nothing underneath means nothing underneath. Returning the lowest surface
  // as a consolation would place ground above the player's head and haul them
  // up to it.
  function groundHeightAt(x, z, feetY, canStepUp = true) {
    const reach = feetY + (canStepUp ? STEP_TOLERANCE : 0);
    let highest = -Infinity;
    const consider = y => {
      if (y <= reach && y > highest) highest = y;
    };

    if (Math.abs(x) <= galleryHalf && Math.abs(z) <= galleryHalf) {
      consider(inStairwell(x, z) ? stepSurfaceAt(x) : 0);
    }
    if (Math.abs(x) <= lowerHalf && Math.abs(z) <= lowerHalf) {
      consider(LOWER.floorY);
    }
    for (const p of course.platforms) {
      if (onPlatform(p, x, z)) consider(p.y);
    }
    const { along, lateral } = slideFrame(x, z);
    const deck = slideSurface(along, lateral);
    if (deck !== null) consider(deck);

    return highest;
  }

  // Solid things. The staircase is a mass, not a surface: you may only occupy
  // its footprint where the tread is close enough underfoot to be standing on.
  function isBlocked(x, z, feetY) {
    if (inStairwell(x, z) && stepSurfaceAt(x) > feetY + STEP_TOLERANCE) return true;

    const headY = feetY + PLAYER.eyeHeight;
    for (const d of donuts) {
      if (d.maxY < feetY || d.minY > headY) continue;
      const dx = x - d.x;
      const dz = z - d.z;
      if (dx * dx + dz * dz < d.radius * d.radius) return true;
    }
    return false;
  }

  // Walls, in place. Mutates the vector because it runs every frame.
  //
  // Each room only confines you while you are actually within its footprint.
  // Testing height alone is not enough: the course spirals back around to
  // where |z| is small, and a height-only test read that as "in the donut
  // room" and dragged the player off their platform and into it.
  function confine(position, feetY) {
    const insideFootprint = half =>
      Math.abs(position.x) <= half && Math.abs(position.z) <= half;

    // Guardrails. Clamping happens in the slide's own frame and is then
    // converted back, so the rails hold at whatever angle the course ended on.
    const riding = ridingSlide(position.x, position.z, feetY);
    if (riding) {
      const limit = slide.halfWidth - PLAYER.bodyRadius;
      const shift = clampTo(riding.lateral, limit) - riding.lateral;
      if (shift !== 0) {
        position.x += slide.rx * shift;
        position.z += slide.rz * shift;
      }
      return;
    }

    // In the archway itself, held to the width of the opening.
    if (position.z <= -lowerHalf && position.z > -lowerHalf - ARCH.thickness
        && Math.abs(position.x) <= lowerHalf) {
      position.x = clampTo(position.x, ARCH.passHalfWidth);
      return;
    }

    if (feetY < LOWER.ceilingY && insideFootprint(lowerHalf)) {
      position.x = clampTo(position.x, lowerBound);
      if (position.z > lowerBound) position.z = lowerBound;
      if (position.z < -lowerBound) {
        // The north wall, unless you have lined up with the archway.
        if (Math.abs(position.x) <= ARCH.passHalfWidth) {
          position.x = clampTo(position.x, ARCH.passHalfWidth);
        } else {
          position.z = -lowerBound;
        }
      }
      return;
    }

    if (feetY >= LOWER.ceilingY && insideFootprint(galleryHalf)) {
      position.x = clampTo(position.x, galleryBound);
      position.z = clampTo(position.z, galleryBound);
    }
    // Out on the course there is nothing to lean on. That is the point.
  }

  const isOverTheEdge = feetY => feetY < RESPAWN.voidY;

  // Which way the slide is carrying you, and whether you are still on the part
  // that does the carrying. Null anywhere else, which is the movement code's
  // cue to drop back to ordinary walking.
  function slideStateAt(x, z, feetY) {
    const riding = ridingSlide(x, z, feetY);
    if (!riding) return null;
    return { dx: slide.dx, dz: slide.dz, onRamp: riding.along <= slide.length };
  }

  return { groundHeightAt, isBlocked, confine, isOverTheEdge, slideStateAt };
}
