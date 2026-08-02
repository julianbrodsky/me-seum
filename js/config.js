// Single source of truth for gallery layout, upload rules, and player physics.
// The required photo count is derived from the slot list, so adding or removing
// a slot automatically updates validation and all UI copy.

const SLOTS = [
  { wall: 'north', offset: -9, dy:  0.20, height: 2.10 },
  { wall: 'north', offset:  0, dy: -0.15, height: 1.80 },
  { wall: 'north', offset:  9, dy:  0.30, height: 2.20 },
  { wall: 'south', offset: -9, dy:  0.10, height: 1.90 },
  { wall: 'south', offset:  0, dy:  0.35, height: 2.15 },
  { wall: 'south', offset:  9, dy: -0.10, height: 1.75 },
  { wall: 'east',  offset: -6, dy:  0.25, height: 2.00 },
  { wall: 'east',  offset:  6, dy: -0.10, height: 1.85 },
  { wall: 'west',  offset: -6, dy: -0.05, height: 1.95 },
  { wall: 'west',  offset:  6, dy:  0.20, height: 2.10 },
];

export const GALLERY = {
  slots: SLOTS,
  roomSize: 32,
  ceilingHeight: 5.8,
  hangCenterY: 2.35,        // eye-level line paintings are centred on (± dy)
  wallOffset: 0.06,         // gap between wall and frame back
  maxPaintingWidth: 4.2,    // panoramas are scaled down to fit their slot
};

// The opening cut in the gallery floor, and the run of steps that fills it.
// Placed on the east side between two paintings so it blocks nothing on the
// walls, and clear of the chandelier at the centre of the room.
export const STAIRWELL = {
  minX: 3,
  maxX: 11,
  minZ: -2,
  maxZ: 2,
  steps: 16,
};

// The donut room, directly beneath the gallery.
export const LOWER = {
  roomSize: 26,             // smaller than the gallery, so it reads as hidden
  floorY: -5,
  ceilingY: -0.15,          // just under the gallery floor
};

// The donut room's furniture. Declared here rather than inside the scene
// builder because the collision code needs the same numbers — a donut you can
// see but walk through is worse than no donut at all.
export const DONUT_BOB = 0.42;

const DONUT_COUNT = 11;

// The staircase runs out along +x, so donuts are spread around the rest of the
// circle. Spacing them evenly over the full turn dropped one inside the flight,
// where it clipped through the steps and barred the way down.
const STAIR_WEDGE = Math.PI * 0.42;

export const DONUTS = Array.from({ length: DONUT_COUNT }, (_, i) => {
  const angle = STAIR_WEDGE / 2
    + ((i + 0.5) / DONUT_COUNT) * (Math.PI * 2 - STAIR_WEDGE);
  const distance = 7.5 + (i % 3) * 1.8;
  return {
    x: Math.cos(angle) * distance,
    z: Math.sin(angle) * distance,
    baseY: LOWER.floorY + 1.3 + (i % 5) * 0.6,
    radius: 0.55 + (i % 4) * 0.14,
    tube: 0.2 + (i % 3) * 0.05,
    hue: i / DONUT_COUNT,
    bobSpeed: 0.6 + (i % 4) * 0.17,
    bobPhase: i * 1.3,
    spin: 0.25 + (i % 5) * 0.12,
    tilt: (i % 2 ? 1 : -1) * 0.2,
  };
});

// Sized so its outer edge stops short of the stairwell; any larger and the
// glaze pokes through the side of the staircase.
export const CENTREPIECE = {
  radius: 2.1, tube: 0.7, hue: 0.92, sprinkles: 34,
  y: LOWER.floorY + 3.3, tilt: 0.35,
};

// Archway out of the donut room, in the middle of its north wall.
export const ARCH = {
  halfWidth: 1.9,
  height: 3.4,
  passHalfWidth: 1.4,   // how far off-centre you can drift and still fit
  thickness: 1.0,
};

// The parkour course: a ledge outside the arch, then one platform per photo,
// spiralling outward and upward.
// Spacing is tuned against the jump arc rather than picked by eye. A running
// jump carries about 6.5 units, so gaps much shorter than that overshoot: you
// sail clean over the next platform and have to take off from a sliver at the
// back edge. Setting the gap a little beyond the arc puts the ideal launch
// point just past the middle, and nearly the whole platform becomes a valid
// place to jump from.
export const COURSE = {
  ledgeHalfWidth: 2.6,
  ledgeDepth: 4.5,
  startRadius: 21.5,
  radiusStep: 0.9,
  arcStep: 6.8,         // horizontal gap between platform centres
  rise: 0.5,            // climb per platform
  longSide: 3.6,        // the platform's larger footprint dimension
  minSide: 2.2,         // ...but never so narrow it can't be landed on
  maxSide: 6.0,         // ...nor so long a panorama swallows its neighbours
  slabThickness: 0.25,
};

// The slide the course ends on. Everything is measured out from the last
// platform's edge rather than from fixed coordinates, because that platform's
// footprint depends on the shape of whichever photo landed there.
export const SLIDE = {
  gap: 3.4,             // hop from the last platform's edge to the lip
  lipDrop: 0.4,         // the lip sits a little below the platform
  length: 26,           // horizontal run of the ramp
  drop: 9,              // how far it descends over that run
  halfWidth: 2.6,
  runout: 8,            // flat stretch at the bottom to coast to a stop on
  deckThickness: 0.3,
  railHeight: 0.9,
  railThickness: 0.22,
  maxSpeed: 0.52,       // world units per 60 Hz frame, once up to speed
  acceleration: 0.011,
  friction: 0.016,      // bleeds that speed off across the runout
};

export const SPACE = {
  starCount: 1400,
  starMinRadius: 160,
  starMaxRadius: 520,
  // Orbits start well outside the course, which reaches a radius of about 30,
  // so the planets sweep past without ever crowding a jump.
  planets: [
    { size: 9,  color: 0xff5f8d, orbit: 78,  speed: 0.045, tilt: 0.20, phase: 0.0 },
    { size: 14, color: 0x59b0ff, orbit: 112, speed: 0.031, tilt: -0.35, phase: 1.7, ring: true },
    { size: 6,  color: 0xffd166, orbit: 94,  speed: 0.052, tilt: 0.50, phase: 3.1 },
    { size: 19, color: 0x9d6bff, orbit: 152, speed: 0.022, tilt: -0.15, phase: 4.4 },
    { size: 7,  color: 0x4ce0b3, orbit: 130, speed: 0.038, tilt: 0.62, phase: 5.6 },
  ],
};

// Miss a jump and you fall past this, which puts you back in the gallery.
export const RESPAWN = { voidY: -45 };

export const UPLOAD = {
  requiredCount: SLOTS.length,
  maxFileBytes: 20 * 1024 * 1024,
  // A 48 MP ProRAW frame runs 50–75 MB, so raw files get their own ceiling.
  // Only their embedded preview is ever read, not the whole file.
  maxRawFileBytes: 120 * 1024 * 1024,
  acceptedTypes: [
    'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
    'image/x-adobe-dng', 'image/dng', 'image/tiff',
  ],
  // Checked as well as the type, because browsers routinely report no MIME
  // type at all for a .dng, and some report application/octet-stream.
  acceptedExtensions: ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif', '.dng'],
};

export const PLAYER = {
  eyeHeight: 1.7,
  bodyRadius: 0.35,
  moveSpeed: 0.24,          // world units per 60 Hz frame
  wallMargin: 0.55,
  jumpVelocity: 0.18,
  gravity: 0.012,
  lookSensitivity: 0.002,
};
