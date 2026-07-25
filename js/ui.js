// Upload screen: file selection, strict validation, thumbnail preview.
// All user-derived text goes through textContent — nothing is ever
// interpolated into HTML.
import { UPLOAD } from './config.js';
import { validateSelection, decodePhotos } from './photos.js';

export function initUploadUI({ onEnter }) {
  const screen   = document.getElementById('upload-screen');
  const dropzone = document.getElementById('dropzone');
  const input    = document.getElementById('file-input');
  const status   = document.getElementById('status');
  const preview  = document.getElementById('preview');
  const grid     = document.getElementById('thumb-grid');
  const enterBtn = document.getElementById('enter-btn');
  const resetBtn = document.getElementById('reset-btn');

  let photos = null;
  let busy = false;

  document.getElementById('required-count').textContent = String(UPLOAD.requiredCount);

  function setStatus(messages) {
    status.replaceChildren(...messages.map(text => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }));
  }

  function reset() {
    photos = null;
    grid.replaceChildren();
    preview.hidden = true;
    setStatus([]);
    input.value = '';
  }

  async function handleFiles(fileList) {
    if (busy) return;
    const files = [...fileList];   // snapshot before reset() clears the input
    reset();

    const errors = validateSelection(files);
    if (errors.length) {
      setStatus(errors);
      return;
    }

    busy = true;
    setStatus(['Reading photos…']);
    try {
      photos = await decodePhotos(files, (done, total) =>
        setStatus([`Reading photo ${done} of ${total}…`]));
      grid.replaceChildren(...photos.map(photo => {
        const li = document.createElement('li');
        li.append(photo.canvas);
        return li;
      }));
      preview.hidden = false;
      setStatus([]);
    } catch (err) {
      setStatus([err.message]);
    } finally {
      busy = false;
    }
  }

  input.addEventListener('change', () => handleFiles(input.files));

  dropzone.addEventListener('dragover', e => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', e => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    handleFiles(e.dataTransfer.files);
  });
  // Never let a stray drop navigate the page away.
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => e.preventDefault());

  enterBtn.addEventListener('click', () => {
    if (!photos) return;
    const handoff = photos;
    photos = null;               // ownership moves to the museum
    enterBtn.blur();             // so Space (jump) can't re-trigger the button
    screen.hidden = true;
    onEnter(handoff);
  });

  resetBtn.addEventListener('click', reset);
}
