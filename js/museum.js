// 3-D museum scene: room, lighting, chandelier, and the visitor's photos
// hung in gold frames. Pure scene construction — no input handling here.
import {
  ARCH, CENTREPIECE, COURSE, DONUT_BOB, DONUTS, GALLERY, LOWER, PLAYER, SLIDE,
  SPACE, STAIRWELL,
} from './config.js';
import { STEP_RISE, STEP_RUN, stepSurfaceAt } from './terrain.js';

const THREE = window.THREE;

const FRAME_THICKNESS = 0.07;
const FRAME_DEPTH = 0.05;

// Shapes are authored in XY and laid flat with a -90° turn about X, which maps
// shape y onto world -z. rectPath does the flip so callers think in world
// coordinates throughout.
function rectPath(minX, maxX, minZ, maxZ, Ctor = THREE.Path) {
  const path = new Ctor();
  path.moveTo(minX, -minZ);
  path.lineTo(maxX, -minZ);
  path.lineTo(maxX, -maxZ);
  path.lineTo(minX, -maxZ);
  path.closePath();
  return path;
}

function flatShape(outline, holes = []) {
  const shape = new THREE.Shape(outline.getPoints());
  shape.holes = holes;
  const geometry = new THREE.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

// One texture per photo, shared between the frame on the gallery wall and the
// platform out on the course. Uploading them twice would double the GPU cost
// for no visible gain.
function photoTexture(photo) {
  const texture = new THREE.Texture(photo.canvas);
  texture.encoding = THREE.sRGBEncoding;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export function createMuseum(photos, course) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.domElement.className = 'scene';

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05060f);

  // Far enough to see the planets; they orbit at well over a hundred units.
  const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 1200);
  camera.position.set(0, PLAYER.eyeHeight, 0);

  const textures = photos.map(photoTexture);

  buildRoom(scene);
  buildLights(scene);
  buildChandelier(scene);
  buildStaircase(scene);
  const donutRoom = buildDonutRoom(scene);
  buildCoursePlatforms(scene, course, textures);
  buildSlide(scene, course.slide);
  buildStarfield(scene);
  const sky = buildPlanets(scene);

  const frameMaterial = new THREE.MeshStandardMaterial({
    color: 0xaa7c10, metalness: 0.45, roughness: 0.55,
  });
  photos.forEach((photo, i) =>
    hangPhoto(scene, photo, textures[i], GALLERY.slots[i], frameMaterial));

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }

  function update(seconds) {
    donutRoom.update(seconds);
    sky.update(seconds);
  }

  return { renderer, scene, camera, resize, update };
}

function buildRoom(scene) {
  const size = GALLERY.roomSize;
  const ceil = GALLERY.ceilingHeight;
  const half = size / 2;

  // Flat deep-red carpet — MeshBasic so lighting can't muddy it — with the
  // stairwell cut out of it.
  const floor = new THREE.Mesh(
    flatShape(rectPath(-half, half, -half, half), [
      rectPath(STAIRWELL.minX, STAIRWELL.maxX, STAIRWELL.minZ, STAIRWELL.maxZ),
    ]),
    new THREE.MeshBasicMaterial({ color: 0x7a0000, side: THREE.DoubleSide })
  );
  scene.add(floor);

  // Double-sided throughout: from out on the course the museum is an object
  // hanging in space, and inward-facing walls would let you see right into it.
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshStandardMaterial({ color: 0xf8f6f2, side: THREE.DoubleSide })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = ceil;
  scene.add(ceiling);

  const wallMaterial = new THREE.MeshStandardMaterial({
    color: 0xeae5d9, roughness: 0.9, side: THREE.DoubleSide,
  });
  const trimMaterial = new THREE.MeshStandardMaterial({ color: 0xd0c4a5 });
  const walls = [
    { x: 0,     z: -half, rotY: 0 },
    { x: 0,     z:  half, rotY: Math.PI },
    { x: half,  z: 0,     rotY: -Math.PI / 2 },
    { x: -half, z: 0,     rotY:  Math.PI / 2 },
  ];
  for (const { x, z, rotY } of walls) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(size, ceil), wallMaterial);
    wall.position.set(x, ceil / 2, z);
    wall.rotation.y = rotY;
    scene.add(wall);

    // Baseboard, nudged inward along the wall's normal.
    const inX = -x / half;
    const inZ = -z / half;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(size, 0.22, 0.04), trimMaterial);
    trim.position.set(x + inX * 0.02, 0.11, z + inZ * 0.02);
    trim.rotation.y = rotY;
    scene.add(trim);
  }
}

function buildLights(scene) {
  const ceil = GALLERY.ceilingHeight;
  const half = GALLERY.roomSize / 2;

  scene.add(new THREE.AmbientLight(0xfff5e0, 0.9));
  scene.add(new THREE.HemisphereLight(0xffe8c0, 0x1a0000, 0.5));

  // One warm wash per wall so every photo reads clearly.
  const washes = [
    [0, ceil - 0.4, -half + 3],
    [0, ceil - 0.4,  half - 3],
    [ half - 3, ceil - 0.4, 0],
    [-half + 3, ceil - 0.4, 0],
  ];
  for (const [x, y, z] of washes) {
    const light = new THREE.PointLight(0xfff0d0, 1.4, 24);
    light.position.set(x, y, z);
    scene.add(light);
  }
}

function buildChandelier(scene) {
  const ceil = GALLERY.ceilingHeight;
  const cy = ceil - 1.9;   // low enough to admire, high enough to walk under

  const glow = new THREE.PointLight(0xffdd88, 2.2, 22);
  glow.position.set(0, cy - 0.05, 0);
  scene.add(glow);

  const gold = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.85, roughness: 0.25 });
  const crystal = new THREE.MeshStandardMaterial({
    color: 0xe8f4ff, metalness: 0.05, roughness: 0.05, transparent: true, opacity: 0.78,
  });
  const wax = new THREE.MeshStandardMaterial({
    color: 0xfff8ec, emissive: 0xffcc44, emissiveIntensity: 0.6,
  });
  const flameMaterial = new THREE.MeshStandardMaterial({
    color: 0xffcc44, emissive: 0xffaa00, emissiveIntensity: 2.0, transparent: true, opacity: 0.9,
  });

  const rodLength = ceil - cy - 0.05;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, rodLength, 8), gold);
  rod.position.set(0, cy + rodLength / 2, 0);
  scene.add(rod);

  for (const [radius, dy] of [[0.28, 0], [0.18, -0.28], [0.12, -0.50]]) {
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 12), gold);
    sphere.position.set(0, cy + dy, 0);
    scene.add(sphere);
  }

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.032, 8, 48), gold);
  ring.position.set(0, cy - 0.18, 0);
  scene.add(ring);

  const ARMS = 8;
  const ARM_RADIUS = 0.75;
  for (let i = 0; i < ARMS; i++) {
    const angle = (i / ARMS) * Math.PI * 2;
    const ax = Math.cos(angle) * ARM_RADIUS;
    const az = Math.sin(angle) * ARM_RADIUS;
    const ay = cy - 0.18;

    const armGroup = new THREE.Group();
    armGroup.position.set(0, ay, 0);
    armGroup.rotation.y = -angle;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.010, ARM_RADIUS, 6), gold);
    arm.rotation.z = Math.PI / 2;
    arm.position.x = ARM_RADIUS / 2;
    armGroup.add(arm);
    scene.add(armGroup);

    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.028, 0.08, 10), gold);
    cup.position.set(ax, ay, az);
    scene.add(cup);

    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 8), wax);
    candle.position.set(ax, ay + 0.12, az);
    scene.add(candle);

    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), flameMaterial);
    flame.position.set(ax, ay + 0.22, az);
    scene.add(flame);

    for (let d = 0; d < 3; d++) {
      const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.038 - d * 0.007, 0), crystal);
      drop.position.set(
        Math.cos(angle) * (ARM_RADIUS * 0.45 + d * 0.16),
        ay - 0.10 - d * 0.10,
        Math.sin(angle) * (ARM_RADIUS * 0.45 + d * 0.16)
      );
      scene.add(drop);
    }
  }
}

function hangPhoto(scene, photo, texture, slot, frameMaterial) {
  const half = GALLERY.roomSize / 2;

  let height = slot.height;
  let width = height * photo.aspect;
  if (width > GALLERY.maxPaintingWidth) {
    height *= GALLERY.maxPaintingWidth / width;
    width = GALLERY.maxPaintingWidth;
  }

  const group = new THREE.Group();

  const print = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.88 })
  );
  print.position.z = FRAME_DEPTH + 0.003;
  group.add(print);

  const t = FRAME_THICKNESS;
  const bars = [
    [width + t * 2, t, 0, height / 2 + t / 2],
    [width + t * 2, t, 0, -(height / 2 + t / 2)],
    [t, height + t * 2, -(width / 2 + t / 2), 0],
    [t, height + t * 2, width / 2 + t / 2, 0],
  ];
  for (const [w, h, bx, by] of bars) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, FRAME_DEPTH), frameMaterial);
    bar.position.set(bx, by, 0);
    group.add(bar);
  }

  const { x, y, z, rotY } = slotTransform(slot, half);
  group.position.set(x, y, z);
  group.rotation.y = rotY;
  scene.add(group);
}

function slotTransform(slot, half) {
  const y = GALLERY.hangCenterY + slot.dy;
  const off = GALLERY.wallOffset;
  switch (slot.wall) {
    case 'north': return { x: slot.offset, y, z: -half + off, rotY: 0 };
    case 'south': return { x: slot.offset, y, z:  half - off, rotY: Math.PI };
    case 'east':  return { x:  half - off, y, z: slot.offset, rotY: -Math.PI / 2 };
    case 'west':  return { x: -half + off, y, z: slot.offset, rotY:  Math.PI / 2 };
    default: throw new Error(`Unknown wall: ${slot.wall}`);
  }
}

// ─── Staircase ───────────────────────────────────────────────────────────────

function buildStaircase(scene) {
  // Light spilling down the stairwell from the chandelier washes lit treads out
  // into a smooth pink ramp, so the steps are unlit like the gallery carpet and
  // read instead by colouring the faces differently: carpet red on top, brass
  // on the riser you face while climbing. Raised nosings were the obvious
  // alternative, but anything proud of the tread hides the tread behind it once
  // you look down the flight at a grazing angle.
  //
  // The riser you face while descending is the *previous* step's +x face, and
  // it points away from you, so it is drawn double-sided — without that it is
  // culled and the flight renders as one unbroken run of tread tops. The
  // coplanar faces this exposes are buried inside the solid mass, so nothing
  // z-fights. BoxGeometry groups run +x, -x, +y, -y, +z, -z.
  const side = THREE.DoubleSide;
  const red = new THREE.MeshBasicMaterial({ color: 0x6e0303, side });
  const brass = new THREE.MeshBasicMaterial({ color: 0xa8791f, side });
  const flank = new THREE.MeshBasicMaterial({ color: 0x4a0202, side });
  const stepMaterials = [brass, red, red, flank, flank, flank];
  const railMaterial = new THREE.MeshStandardMaterial({
    color: 0xd4af37, metalness: 0.8, roughness: 0.3,
  });
  const width = STAIRWELL.maxZ - STAIRWELL.minZ;
  const centerZ = (STAIRWELL.minZ + STAIRWELL.maxZ) / 2;

  // Each step runs all the way down to the donut room floor, so the staircase
  // reads as one solid mass from below rather than a flight of floating slabs.
  for (let i = 0; i < STAIRWELL.steps; i++) {
    const top = stepSurfaceAt(STAIRWELL.minX + (i + 0.5) * STEP_RUN);
    const height = top - LOWER.floorY;
    // The bottom tread sits flush with the donut room floor, so there is no
    // box to draw for it.
    if (height <= 1e-6) continue;
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(STEP_RUN, height, width), stepMaterials
    );
    step.position.set(
      STAIRWELL.minX + (i + 0.5) * STEP_RUN,
      top - height / 2,
      centerZ
    );
    scene.add(step);

    // Look down the flight from above and the risers vanish edge-on, leaving a
    // uniform run of tread tops. This brass strip along each tread's leading
    // edge is what separates them from that angle. It stands 6 mm proud —
    // enough to see, too little to hide the tread behind it.
    const inlay = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.006, width), brass
    );
    inlay.position.set(
      STAIRWELL.minX + (i + 1) * STEP_RUN - 0.04, top + 0.003, centerZ
    );
    scene.add(inlay);
  }

  // Handrails, sloping with the flight.
  const topY = -STEP_RISE + 0.95;
  const bottomY = LOWER.floorY + 0.95;
  const runX = STAIRWELL.maxX - STAIRWELL.minX;
  const length = Math.hypot(runX, topY - bottomY);
  for (const z of [STAIRWELL.minZ + 0.08, STAIRWELL.maxZ - 0.08]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.07, 0.07), railMaterial);
    rail.position.set((STAIRWELL.minX + STAIRWELL.maxX) / 2, (topY + bottomY) / 2, z);
    rail.rotation.z = Math.atan2(bottomY - topY, runX);
    scene.add(rail);
  }
}

// ─── Donut room ──────────────────────────────────────────────────────────────

// Concentric wobbling rings in saturated hues, drawn once and reused.
function ringTexture(size = 512, rings = 15) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#180033';
  ctx.fillRect(0, 0, size, size);
  const mid = size / 2;
  for (let i = rings; i > 0; i--) {
    const radius = (i / rings) * size * 0.75;
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += Math.PI / 60) {
      const wobble = 1 + 0.09 * Math.sin(a * 6 + i * 0.9);
      const px = mid + Math.cos(a) * radius * wobble;
      const py = mid + Math.sin(a) * radius * wobble;
      if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = `hsl(${(i * 33) % 360}, 96%, ${i % 2 ? 60 : 45}%)`;
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.encoding = THREE.sRGBEncoding;
  return texture;
}

// Wavy vertical bands for the walls.
function bandTexture(size = 512, bands = 16) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const bandWidth = size / bands;

  // Every edge is displaced by the same function of y, so neighbouring bands
  // stay flush no matter how far the wave pushes them sideways. Drawing one
  // extra band at each end covers the strip the displacement leaves bare.
  const waveAt = y => Math.sin(y / 42) * bandWidth * 0.5
                    + Math.sin(y / 15) * bandWidth * 0.18;

  for (let i = -1; i <= bands; i++) {
    ctx.beginPath();
    ctx.moveTo(i * bandWidth + waveAt(0), 0);
    for (let y = 0; y <= size; y += 6) ctx.lineTo(i * bandWidth + waveAt(y), y);
    for (let y = size; y >= 0; y -= 6) ctx.lineTo((i + 1) * bandWidth + waveAt(y), y);
    ctx.closePath();
    // Wrapping the hue by band count keeps the seam invisible when tiled.
    ctx.fillStyle = `hsl(${(((i % bands) + bands) % bands) * 360 / bands}, 95%, ${
      Math.abs(i % 2) ? 57 : 42}%)`;
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.encoding = THREE.sRGBEncoding;
  return texture;
}

function makeDonut(radius, tube, hue, sprinkleCount = 0) {
  const group = new THREE.Group();
  // Pitched darker than it looks like it should be: the gallery's warm ambient
  // light reaches down here too and washes anything lighter out to pastel.
  const color = new THREE.Color().setHSL(hue, 1, 0.45);
  const donut = new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, 14, 30),
    new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 0.3, roughness: 0.45,
    })
  );
  // A torus is born standing on its edge; lay it flat like a real donut.
  donut.rotation.x = -Math.PI / 2;
  group.add(donut);

  for (let i = 0; i < sprinkleCount; i++) {
    const around = Math.random() * Math.PI * 2;
    const overTube = Math.PI / 2 + (Math.random() - 0.5) * 1.1;
    const ringRadius = radius + tube * Math.cos(overTube);
    const sprinkleColor = new THREE.Color().setHSL(Math.random(), 1, 0.6);
    const sprinkle = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.03, 0.13),
      new THREE.MeshStandardMaterial({
        color: sprinkleColor, emissive: sprinkleColor, emissiveIntensity: 0.7,
      })
    );
    sprinkle.position.set(
      Math.cos(around) * ringRadius,
      tube * Math.sin(overTube),
      Math.sin(around) * ringRadius
    );
    sprinkle.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    group.add(sprinkle);
  }
  return group;
}

function buildDonutRoom(scene) {
  const half = LOWER.roomSize / 2;
  const height = LOWER.ceilingY - LOWER.floorY;

  const floorTexture = ringTexture();
  floorTexture.repeat.set(2, 2);
  const floor = new THREE.Mesh(
    flatShape(rectPath(-half, half, -half, half)),
    new THREE.MeshBasicMaterial({ map: floorTexture })
  );
  floor.position.y = LOWER.floorY;
  scene.add(floor);

  // Ceiling, with the stairwell cut out to match the gallery floor above.
  const ceilingTexture = ringTexture(256, 9);
  ceilingTexture.repeat.set(3, 3);
  const ceiling = new THREE.Mesh(
    flatShape(rectPath(-half, half, -half, half), [
      rectPath(STAIRWELL.minX, STAIRWELL.maxX, STAIRWELL.minZ, STAIRWELL.maxZ),
    ]),
    new THREE.MeshBasicMaterial({ map: ceilingTexture, side: THREE.BackSide })
  );
  ceiling.position.y = LOWER.ceilingY;
  scene.add(ceiling);

  const wallTexture = bandTexture();
  wallTexture.repeat.set(3, 1);
  // Double-sided: once you are out on the course this room is a lump of scenery
  // hanging in space, and single-sided walls would let you see straight in.
  const wallMaterial = new THREE.MeshBasicMaterial({
    map: wallTexture, side: THREE.DoubleSide,
  });
  for (const { x, z, rotY } of [
    { x: 0, z: half, rotY: Math.PI },
    { x: half, z: 0, rotY: -Math.PI / 2 },
    { x: -half, z: 0, rotY: Math.PI / 2 },
  ]) {
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(LOWER.roomSize, height), wallMaterial
    );
    wall.position.set(x, LOWER.floorY + height / 2, z);
    wall.rotation.y = rotY;
    scene.add(wall);
  }

  // The north wall carries the archway out onto the course.
  const wallShape = new THREE.Shape();
  wallShape.moveTo(-half, 0);
  wallShape.lineTo(half, 0);
  wallShape.lineTo(half, height);
  wallShape.lineTo(-half, height);
  wallShape.closePath();

  const springLine = ARCH.height - ARCH.halfWidth;
  const opening = new THREE.Path();
  opening.moveTo(-ARCH.halfWidth, 0);
  opening.lineTo(-ARCH.halfWidth, springLine);
  opening.absarc(0, springLine, ARCH.halfWidth, Math.PI, 0, true);
  opening.lineTo(ARCH.halfWidth, 0);
  opening.closePath();
  wallShape.holes.push(opening);

  const archWall = new THREE.Mesh(new THREE.ShapeGeometry(wallShape), wallMaterial);
  archWall.position.set(0, LOWER.floorY, -half);
  scene.add(archWall);

  // Two coloured lamps give the donuts some modelling; the emissive materials
  // do most of the work, which keeps the light count down for mobile.
  const lamps = [
    new THREE.PointLight(0xff2fbf, 1.05, 26),
    new THREE.PointLight(0x2fe8ff, 1.05, 26),
  ];
  lamps[0].position.set(-7, LOWER.floorY + 3.4, -7);
  lamps[1].position.set(7, LOWER.floorY + 3.4, 7);
  lamps.forEach(lamp => scene.add(lamp));

  // Centrepiece: a big frosted donut hanging over the middle of the room, high
  // enough to walk under and tilted so you always see the hole rather than an
  // edge-on sliver.
  const centre = makeDonut(
    CENTREPIECE.radius, CENTREPIECE.tube, CENTREPIECE.hue, CENTREPIECE.sprinkles
  );
  centre.position.set(0, CENTREPIECE.y, 0);
  centre.rotation.x = CENTREPIECE.tilt;
  scene.add(centre);

  // Smaller donuts drifting around the room, laid out in config so the
  // collision code can put a wall around each one.
  const floaters = DONUTS.map(spec => {
    const donut = makeDonut(spec.radius, spec.tube, spec.hue, 0);
    donut.position.set(spec.x, spec.baseY, spec.z);
    scene.add(donut);
    return { donut, ...spec };
  });

  function update(seconds) {
    centre.rotation.y = seconds * 0.22;

    for (const f of floaters) {
      f.donut.position.y =
        f.baseY + Math.sin(seconds * f.bobSpeed + f.bobPhase) * DONUT_BOB;
      f.donut.rotation.y = seconds * f.spin;
      f.donut.rotation.x = Math.sin(seconds * 0.4 + f.bobPhase) * f.tilt;
    }

    // Slow drift through the wall bands and a lazy spin on the floor rings.
    wallTexture.offset.x = (seconds * 0.03) % 1;
    floorTexture.center.set(0.5, 0.5);
    floorTexture.rotation = seconds * 0.05;

    const pulse = 0.9 + Math.sin(seconds * 1.6) * 0.35;
    lamps[0].intensity = pulse;
    lamps[1].intensity = 1.8 - pulse;
  }

  return { update };
}

// ─── The course, and the sky it hangs in ─────────────────────────────────────

// Framed photos lying face-up as stepping stones. Unlit, because out past the
// arch there is nothing to light them.
function buildCoursePlatforms(scene, course, textures) {
  const slabMaterial = new THREE.MeshBasicMaterial({ color: 0x181038 });
  const edgeMaterial = new THREE.MeshBasicMaterial({ color: 0xc9a227 });
  const t = FRAME_THICKNESS;
  let photoIndex = 0;

  for (const platform of course.platforms) {
    const { x, y, z, width, depth } = platform;

    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(width, COURSE.slabThickness, depth), slabMaterial
    );
    slab.position.set(x, y - COURSE.slabThickness / 2, z);
    scene.add(slab);

    if (platform.photo) {
      // Fit the print inside the frame at its true proportions. The footprint
      // is capped, so on an extreme panorama the frame is no longer the photo's
      // shape — letting the print fill it would stretch the picture.
      const innerWidth = width - t * 2;
      const innerDepth = depth - t * 2;
      let printWidth = innerWidth;
      let printDepth = innerWidth / platform.photo.aspect;
      if (printDepth > innerDepth) {
        printDepth = innerDepth;
        printWidth = innerDepth * platform.photo.aspect;
      }

      const print = new THREE.Mesh(
        new THREE.PlaneGeometry(printWidth, printDepth),
        new THREE.MeshBasicMaterial({ map: textures[photoIndex++] })
      );
      print.rotation.x = -Math.PI / 2;
      print.position.set(x, y + 0.004, z);
      scene.add(print);
    }

    // Gilt edging, so each platform reads as a frame from the air.
    for (const [w, d, dx, dz] of [
      [width, t, 0, depth / 2 - t / 2],
      [width, t, 0, -(depth / 2 - t / 2)],
      [t, depth, width / 2 - t / 2, 0],
      [t, depth, -(width / 2 - t / 2), 0],
    ]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), edgeMaterial);
      bar.position.set(x + dx, y + 0.01, z + dz);
      scene.add(bar);
    }
  }
}

function buildStarfield(scene) {
  const positions = new Float32Array(SPACE.starCount * 3);
  const spread = SPACE.starMaxRadius - SPACE.starMinRadius;
  for (let i = 0; i < SPACE.starCount; i++) {
    // Uniform over the sphere: without the acos the stars bunch at the poles.
    const radius = SPACE.starMinRadius + Math.random() * spread;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.cos(phi);
    positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  scene.add(new THREE.Points(geometry, new THREE.PointsMaterial({
    color: 0xffffff, size: 1.8, sizeAttenuation: true,
  })));
}

function buildPlanets(scene) {
  const orbiters = SPACE.planets.map(spec => {
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(spec.size, 20, 14),
      new THREE.MeshBasicMaterial({ color: spec.color })
    );
    scene.add(planet);

    if (spec.ring) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(spec.size * 1.9, spec.size * 0.12, 8, 40),
        new THREE.MeshBasicMaterial({
          color: 0xe8d9a0, side: THREE.DoubleSide, transparent: true, opacity: 0.75,
        })
      );
      ring.rotation.x = Math.PI / 2 - 0.35;
      planet.add(ring);
    }
    return { planet, spec };
  });

  function update(seconds) {
    for (const { planet, spec } of orbiters) {
      const angle = seconds * spec.speed + spec.phase;
      // A circle tipped out of the horizontal, so they cross overhead and below
      // rather than all sliding round one flat ring.
      const swing = Math.sin(angle) * spec.orbit;
      planet.position.set(
        Math.cos(angle) * spec.orbit,
        swing * Math.sin(spec.tilt),
        swing * Math.cos(spec.tilt)
      );
      planet.rotation.y = seconds * 0.08;
    }
  }

  return { update };
}

// The slide: a tilted deck with a rail down each side and a flat runout at the
// bottom. Built in the slide's own frame — a group yawed so local +z points
// down the hill — because the course can finish pointing anywhere.
function buildSlide(scene, slide) {
  const group = new THREE.Group();
  group.position.set(slide.x, slide.topY, slide.z);
  group.rotation.y = Math.atan2(slide.dx, slide.dz);
  scene.add(group);

  const deckMaterial = new THREE.MeshBasicMaterial({ color: 0x2de2e6 });
  const railMaterial = new THREE.MeshBasicMaterial({ color: 0xc9a227 });

  const pitch = Math.atan2(SLIDE.drop, SLIDE.length);
  const rampLength = Math.hypot(SLIDE.length, SLIDE.drop);
  const width = slide.halfWidth * 2;
  // Dropping the slab by half its thickness measured vertically puts its top
  // face exactly on the surface the movement code is standing you on.
  const sink = (SLIDE.deckThickness / 2) / Math.cos(pitch);

  const ramp = new THREE.Mesh(
    new THREE.BoxGeometry(width, SLIDE.deckThickness, rampLength), deckMaterial
  );
  ramp.rotation.x = pitch;
  ramp.position.set(0, -SLIDE.drop / 2 - sink, SLIDE.length / 2);
  group.add(ramp);

  const runout = new THREE.Mesh(
    new THREE.BoxGeometry(width, SLIDE.deckThickness, SLIDE.runout), deckMaterial
  );
  runout.position.set(
    0, -SLIDE.drop - SLIDE.deckThickness / 2, SLIDE.length + SLIDE.runout / 2
  );
  group.add(runout);

  for (const side of [-1, 1]) {
    const rampRail = new THREE.Mesh(
      new THREE.BoxGeometry(SLIDE.railThickness, SLIDE.railHeight, rampLength),
      railMaterial
    );
    rampRail.rotation.x = pitch;
    rampRail.position.set(
      side * (slide.halfWidth - SLIDE.railThickness / 2),
      -SLIDE.drop / 2 + SLIDE.railHeight / 2,
      SLIDE.length / 2
    );
    group.add(rampRail);

    const runoutRail = new THREE.Mesh(
      new THREE.BoxGeometry(SLIDE.railThickness, SLIDE.railHeight, SLIDE.runout),
      railMaterial
    );
    runoutRail.position.set(
      side * (slide.halfWidth - SLIDE.railThickness / 2),
      -SLIDE.drop + SLIDE.railHeight / 2,
      SLIDE.length + SLIDE.runout / 2
    );
    group.add(runoutRail);
  }
}
