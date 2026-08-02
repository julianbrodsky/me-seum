// Reading DNGs (including iPhone ProRAW).
//
// No browser can decode raw sensor data, and shipping a raw converter would
// mean megabytes of WebAssembly and a demosaic per photo. It would also be the
// wrong picture: raw data is unprocessed, so it renders flat and green next to
// the JPEGs on the other walls.
//
// Every DNG carries a finished JPEG preview inside it — full resolution in
// ProRAW files — already white-balanced and tone-mapped by the camera. This
// finds that preview and hands it over as an ordinary JPEG, which the browser
// decodes like any other photo.
//
// A DNG is a TIFF: an 8-byte header, then a chain of image file directories,
// each a list of tagged fields. The preview lives in one of them.

const TAG = {
  IMAGE_WIDTH: 256,
  IMAGE_LENGTH: 257,
  COMPRESSION: 259,
  STRIP_OFFSETS: 273,
  STRIP_BYTE_COUNTS: 279,
  SUB_IFDS: 330,
  JPEG_OFFSET: 513,
  JPEG_LENGTH: 514,
};

// Compression values that mean "these bytes are a JPEG".
const JPEG_COMPRESSION = new Set([6, 7, 34892]);

const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };

// Guards against a malformed or hostile file steering the parser into a long
// walk or a huge allocation. Real DNGs sit far below all of these.
const MAX_DIRECTORIES = 64;
const MAX_ENTRIES = 512;
const MAX_VALUES = 4096;
const MAX_PREVIEW_BYTES = 200 * 1024 * 1024;

export function isDng(file) {
  const name = file.name.toLowerCase();
  return name.endsWith('.dng') || file.type.toLowerCase().includes('dng');
}

// Reads one tagged field. Values up to four bytes sit inline; anything longer
// is stored elsewhere and the field holds its offset.
function readValues(view, little, fieldAt, type, count) {
  const size = TYPE_SIZE[type];
  if (!size || count === 0 || count > MAX_VALUES) return null;

  const total = size * count;
  const at = total > 4 ? view.getUint32(fieldAt, little) : fieldAt;
  if (at < 0 || at + total > view.byteLength) return null;

  const values = [];
  for (let i = 0; i < count; i++) {
    const p = at + i * size;
    switch (type) {
      case 1: case 2: case 7: values.push(view.getUint8(p)); break;
      case 3: values.push(view.getUint16(p, little)); break;
      case 4: case 13: values.push(view.getUint32(p, little)); break;
      case 8: values.push(view.getInt16(p, little)); break;
      case 9: values.push(view.getInt32(p, little)); break;
      default: return null;      // rationals and floats are of no use here
    }
  }
  return values;
}

function readDirectory(view, little, at) {
  if (at <= 0 || at + 2 > view.byteLength) return null;
  const count = view.getUint16(at, little);
  if (count === 0 || count > MAX_ENTRIES) return null;
  if (at + 2 + count * 12 + 4 > view.byteLength) return null;

  const fields = new Map();
  for (let i = 0; i < count; i++) {
    const entry = at + 2 + i * 12;
    const tag = view.getUint16(entry, little);
    const type = view.getUint16(entry + 2, little);
    const n = view.getUint32(entry + 4, little);
    const values = readValues(view, little, entry + 8, type, n);
    if (values) fields.set(tag, values);
  }
  return { fields, next: view.getUint32(at + 2 + count * 12, little) };
}

// A directory can hold a JPEG two ways: as a single strip of JPEG-compressed
// data, or as an old-style embedded thumbnail with its own offset and length.
function collectFrom(fields, found) {
  const width = fields.get(TAG.IMAGE_WIDTH)?.[0] ?? 0;
  const height = fields.get(TAG.IMAGE_LENGTH)?.[0] ?? 0;

  const compression = fields.get(TAG.COMPRESSION)?.[0];
  const strips = fields.get(TAG.STRIP_OFFSETS);
  const stripSizes = fields.get(TAG.STRIP_BYTE_COUNTS);
  // One strip only. Raw sensor data is stored in tiles or many strips, so this
  // also keeps the undecodable main image out of the running.
  if (JPEG_COMPRESSION.has(compression) && strips?.length === 1 && stripSizes?.length === 1) {
    found.push({ offset: strips[0], length: stripSizes[0], width, height });
  }

  const offset = fields.get(TAG.JPEG_OFFSET)?.[0];
  const length = fields.get(TAG.JPEG_LENGTH)?.[0];
  if (offset > 0 && length > 0) {
    found.push({ offset, length, width, height });
  }
}

// Every JPEG the file offers, biggest first. `header` need only reach far
// enough to cover the directories; the pixel data itself is read later,
// straight out of the file.
export function findJpegPreviews(header, fileSize = Infinity) {
  if (header.byteLength < 8) return [];
  const view = new DataView(header);

  const order = view.getUint16(0, false);
  const little = order === 0x4949;
  if (!little && order !== 0x4D4D) return [];
  if (view.getUint16(2, little) !== 42) return [];   // 43 would be BigTIFF

  const found = [];
  const queue = [view.getUint32(4, little)];
  const seen = new Set();

  while (queue.length && seen.size < MAX_DIRECTORIES) {
    const at = queue.shift();
    if (seen.has(at)) continue;
    seen.add(at);

    const directory = readDirectory(view, little, at);
    if (!directory) continue;

    collectFrom(directory.fields, found);
    for (const sub of directory.fields.get(TAG.SUB_IFDS) ?? []) queue.push(sub);
    if (directory.next) queue.push(directory.next);
  }

  return found
    .filter(p => p.offset > 0 && p.length > 0
              && p.length <= MAX_PREVIEW_BYTES
              && p.offset + p.length <= fileSize)
    .sort((a, b) => (b.width * b.height) - (a.width * a.height) || b.length - a.length);
}

// How much of the file to read looking for directories. They sit near the
// front in every DNG writer's output; this is many times more than needed.
const HEADER_BYTES = 4 * 1024 * 1024;

// The candidate previews as JPEG blobs, best first. Each is sliced straight
// out of the file, so a 75 MB ProRAW never has to be held in memory whole.
export async function dngPreviews(file) {
  const header = await file.slice(0, Math.min(HEADER_BYTES, file.size)).arrayBuffer();
  const candidates = findJpegPreviews(header, file.size).slice(0, 3);

  const blobs = [];
  for (const candidate of candidates) {
    const blob = file.slice(candidate.offset, candidate.offset + candidate.length, 'image/jpeg');
    const start = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
    if (start[0] === 0xFF && start[1] === 0xD8) blobs.push(blob);   // JPEG or skip
  }
  return blobs;
}
