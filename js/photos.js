// File validation and safe decoding. Photos never leave the browser: they are
// read locally, re-rasterized onto canvases, and handed straight to WebGL.
import { UPLOAD } from './config.js';

const MAX_TEXTURE_DIM = 2048;

// Returns a list of user-facing error strings; empty means the selection is
// acceptable. The exact-count rule is checked first and alone, so the user
// gets one clear message rather than a wall of per-file noise.
export function validateSelection(files) {
  if (files.length !== UPLOAD.requiredCount) {
    return [`Exactly ${UPLOAD.requiredCount} photos are required — you selected ${files.length}.`];
  }
  const errors = [];
  const maxMB = Math.round(UPLOAD.maxFileBytes / 1024 / 1024);
  for (const file of files) {
    if (!UPLOAD.acceptedTypes.includes(file.type)) {
      errors.push(`“${file.name}” is not a supported type (JPEG, PNG, WebP or HEIC).`);
    } else if (file.size === 0) {
      errors.push(`“${file.name}” is empty.`);
    } else if (file.size > UPLOAD.maxFileBytes) {
      errors.push(`“${file.name}” is larger than ${maxMB} MB.`);
    }
  }
  return errors;
}

// Resolves to [{ canvas, aspect }] in selection order, or throws with a
// user-facing message if any file fails.
export async function decodePhotos(files) {
  const results = await Promise.allSettled(files.map(decodeOne));
  const failure = results.find(r => r.status === 'rejected');
  if (failure) throw new Error(failure.reason.message);
  return results.map(r => r.value);
}

// Decoding doubles as content verification: a file that lies about its MIME
// type but is not a real image fails here. Re-drawing onto a capped canvas
// bounds GPU memory, bakes in EXIF orientation, and strips everything but
// pixels before the data touches the scene.
async function decodeOne(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const w = image.naturalWidth;
    const h = image.naturalHeight;
    if (!w || !h) throw new Error('zero-sized image');
    const scale = Math.min(1, MAX_TEXTURE_DIM / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return { canvas, aspect: canvas.width / canvas.height };
  } catch {
    throw new Error(`“${file.name}” could not be read as an image.`);
  } finally {
    URL.revokeObjectURL(url);
  }
}
