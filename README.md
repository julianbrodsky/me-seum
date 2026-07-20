# Me-seum

A zero-backend web app: visitors pick **exactly 10 photos** (the count is
enforced — no more, no fewer) and walk through a first-person 3-D gallery with
their photos hung in gold frames. No login, no upload — photos never leave the
browser.

Live at: https://julianbrodsky.github.io/me-seum/

To run locally, serve this folder over HTTP (any static server) and open it in
a browser.

## Architecture

| File | Responsibility |
| --- | --- |
| `index.html` | Static shell: upload screen, pause overlay, crosshair |
| `css/style.css` | All styling (CSP forbids inline styles) |
| `js/config.js` | Single source of truth: slot layout, upload rules, player physics. `requiredCount` is derived from the slot list |
| `js/photos.js` | Validation (count, MIME, size) and decode pipeline |
| `js/ui.js` | Upload screen wiring: picker, drag-and-drop, thumbnails, errors |
| `js/museum.js` | Scene construction: room, lights, chandelier, framed photos |
| `js/controls.js` | First-person controls: mouse look, WASD, spacebar jump |
| `js/main.js` | Orchestration: upload → museum handoff, pause state, render loop |

The flow is single-shot by design: validate → decode → build scene. No photo
data is persisted anywhere (no storage, no cookies, no requests).

## Security model

- **No network I/O with user data.** Files are read via object URLs and
  rasterized locally; the only remote resource is the three.js library, loaded
  with an SRI integrity hash.
- **Strict CSP** (`default-src 'none'`) — scripts only from self + cdnjs,
  images only from self + `blob:`, no inline styles or scripts.
- **Defense-in-depth on files:** MIME whitelist and size cap first, then
  `img.decode()` as proof the bytes are a real image, then re-drawing onto a
  canvas capped at 2048 px — which bounds GPU memory, bakes in EXIF
  orientation, and strips everything but pixels.
- **No injection surface:** user-derived strings (filenames, counts) only ever
  reach the DOM through `textContent`.
- **Exact-count gate** runs before any file is opened.

Changing the required photo count = adding/removing slots in
`js/config.js` — validation and UI copy follow automatically.
