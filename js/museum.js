// 3-D museum scene: room, lighting, chandelier, and the visitor's photos
// hung in gold frames. Pure scene construction — no input handling here.
import { GALLERY, PLAYER } from './config.js';

const THREE = window.THREE;

const FRAME_THICKNESS = 0.07;
const FRAME_DEPTH = 0.05;

export function createMuseum(photos) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.domElement.className = 'scene';

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x111111);

  const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 100);
  camera.position.set(0, PLAYER.eyeHeight, 0);

  buildRoom(scene);
  buildLights(scene);
  buildChandelier(scene);

  const frameMaterial = new THREE.MeshStandardMaterial({
    color: 0xaa7c10, metalness: 0.45, roughness: 0.55,
  });
  photos.forEach((photo, i) => hangPhoto(scene, photo, GALLERY.slots[i], frameMaterial));

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }

  return { renderer, scene, camera, resize };
}

function buildRoom(scene) {
  const size = GALLERY.roomSize;
  const ceil = GALLERY.ceilingHeight;
  const half = size / 2;

  // Flat deep-red carpet — MeshBasic so lighting can't muddy it.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ color: 0x7a0000 })
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshStandardMaterial({ color: 0xf8f6f2 })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = ceil;
  scene.add(ceiling);

  const wallMaterial = new THREE.MeshStandardMaterial({ color: 0xeae5d9, roughness: 0.9 });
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

function hangPhoto(scene, photo, slot, frameMaterial) {
  const half = GALLERY.roomSize / 2;

  let height = slot.height;
  let width = height * photo.aspect;
  if (width > GALLERY.maxPaintingWidth) {
    height *= GALLERY.maxPaintingWidth / width;
    width = GALLERY.maxPaintingWidth;
  }

  const texture = new THREE.Texture(photo.canvas);
  texture.encoding = THREE.sRGBEncoding;
  texture.minFilter = THREE.LinearFilter;   // photos are arbitrary sizes; skip mipmaps
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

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
