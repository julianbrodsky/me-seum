// File validation and safe decoding. Photos never leave the browser: they are
// read locally, re-rasterized onto canvases, and handed straight to WebGL.
import { UPLOAD } from './config.js';
import { isDng, dngPreviews } from './dng.js';

// All ten canvases stay resident for the life of the scene, and each is
// mirrored into GPU memory as a texture. 1600 keeps a framed photo sharp at
// any sane viewing distance while roughly halving what 2048 would cost.
const MAX_TEXTURE_DIM = 1600;

// Returns a list of user-facing error strings; empty means the selection is
// acceptable. The exact-count rule is checked first and alone, so the user
// gets one clear message rather than a wall of per-file noise.
export function validateSelection(files) {
  if (files.length !== UPLOAD.requiredCount) {
    return [`Exactly ${UPLOAD.requiredCount} photos are required — you selected ${files.length}.`];
  }
  const errors = [];
  for (const file of files) {
    const limit = isDng(file) ? UPLOAD.maxRawFileBytes : UPLOAD.maxFileBytes;
    if (!isAccepted(file)) {
      errors.push(`“${file.name}” is not a supported type (JPEG, PNG, WebP, HEIC or DNG).`);
    } else if (file.size === 0) {
      errors.push(`“${file.name}” is empty.`);
    } else if (file.size > limit) {
      errors.push(`“${file.name}” is larger than ${Math.round(limit / 1024 / 1024)} MB.`);
    }
  }
  return errors;
}

function isAccepted(file) {
  if (UPLOAD.acceptedTypes.includes(file.type.toLowerCase())) return true;
  const dot = file.name.lastIndexOf('.');
  return dot !== -1 && UPLOAD.acceptedExtensions.includes(file.name.slice(dot).toLowerCase());
}

// Resolves to [{ canvas, aspect }] in selection order, or throws with a
// user-facing message if any file fails. onProgress(done, total) is called
// before each file.
//
// Files are decoded strictly one at a time. A current phone camera shoots
// around 48 MP, which is roughly 190 MB of raw pixels once decoded no matter
// how small the compressed file is; decoding ten at once was enough for mobile
// Safari to discard the whole page mid-import on 8 GB devices.
export async function decodePhotos(files, onProgress) {
  const photos = [];
  for (const [i, file] of files.entries()) {
    onProgress?.(i + 1, files.length);
    photos.push(await decodeOne(file));
    // Yield to the event loop so the status text repaints and the previous
    // photo's pixels become collectable before the next decode starts.
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  return photos;
}

// Decoding doubles as content verification: a file that lies about its MIME
// type but is not a real image fails here.
async function decodeOne(file) {
  if (isDng(file)) return decodeRaw(file);
  try {
    return await decodeSource(file);
  } catch {
    throw new Error(`“${file.name}” could not be read as an image.`);
  }
}

// A DNG holds no image the browser can read, only the JPEG preview the camera
// wrote alongside the sensor data. Several may be on offer — a full-size one
// and a thumbnail or two — so try them largest first and keep the first that
// decodes.
async function decodeRaw(file) {
  let previews = [];
  try {
    previews = await dngPreviews(file);
  } catch { /* unreadable as a DNG; the fallback below still gets a turn */ }

  for (const preview of previews) {
    try {
      return await decodeSource(preview);
    } catch { /* corrupt, or an unusual JPEG flavour — try the next */ }
  }

  // Files reach us named .dng that are really ordinary images: a conversion
  // that kept the old extension, or a camera writing a plain JPEG. Let the
  // browser have a go before refusing it.
  try {
    return await decodeSource(file);
  } catch { /* genuinely not readable */ }

  throw new Error(previews.length
    ? `“${file.name}” has a preview that could not be read.`
    : `“${file.name}” has no preview image stored inside it.`);
}

function decodeSource(source) {
  return typeof createImageBitmap === 'function'
    ? viaBitmap(source)
    : viaElement(source);
}

// Preferred path: an ImageBitmap can be released the instant its pixels are on
// the canvas, so a full-resolution decode is never left waiting on the garbage
// collector.
async function viaBitmap(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    return paint(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

async function viaElement(file) {
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    return paint(image, image.naturalWidth, image.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
    image.src = '';
  }
}

// Re-drawing onto a capped canvas bounds GPU memory, bakes in EXIF
// orientation, and strips everything but pixels before the data touches the
// scene.
function paint(source, width, height) {
  if (!width || !height) throw new Error('zero-sized image');
  const scale = Math.min(1, MAX_TEXTURE_DIM / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
  return { canvas, aspect: canvas.width / canvas.height };
}
