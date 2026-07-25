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

export const UPLOAD = {
  requiredCount: SLOTS.length,
  maxFileBytes: 20 * 1024 * 1024,
  acceptedTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'],
};

export const PLAYER = {
  eyeHeight: 1.7,
  moveSpeed: 0.24,          // world units per 60 Hz frame
  wallMargin: 0.55,
  jumpVelocity: 0.18,
  gravity: 0.012,
  lookSensitivity: 0.002,
};
