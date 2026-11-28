import { MediaDB, Storage } from './storage.js';
import { compressImageToBlob, resolveMediaSource } from './image-utils.js';

export function initPhoto() {
  const dropzone = document.getElementById('photo-dropzone');
  const fileInput = document.getElementById('photo-file-input');
  const emptyEl = document.getElementById('photo-empty');
  const stageEl = document.getElementById('photo-stage');
  const imgEl = document.getElementById('photo-img');
  const captionEl = document.getElementById('photo-caption');
  const counterEl = document.getElementById('photo-counter');
  const prevBtn = document.getElementById('btn-photo-prev');
  const nextBtn = document.getElementById('btn-photo-next');
  const removeBtn = document.getElementById('btn-photo-remove');
  const fitBtn = document.getElementById('btn-photo-fit');

  let photos = []; // [{ blob?, dataUrl?, caption }]
  let activeIdx = 0;
  let fitContain = false;
  let activeObjectUrl = null;
  let captionTimer = null;

  Promise.all([MediaDB.get('framePhotos'), Storage.get('photoFitContain', false)]).then(
    async ([savedPhotos, savedFit]) => {
      if (Array.isArray(savedPhotos)) {
        photos = savedPhotos;
        // Transparently compress any oversized legacy base64 DataURL photos into WebP Blobs
        let migrated = false;
        for (const item of photos) {
          if (!item.blob && typeof item.dataUrl === 'string' && item.dataUrl.startsWith('data:')) {
            const blob = await compressImageToBlob(item.dataUrl, 960, 0.84);
            if (blob instanceof Blob) {
              item.blob = blob;
              delete item.dataUrl;
              migrated = true;
            }
          }
        }
        if (migrated) await MediaDB.set('framePhotos', photos);
      }
      fitContain = Boolean(savedFit);
      applyFit();
      render();
    }
  );

  function revokeActiveUrl() {
    if (activeObjectUrl) {
      URL.revokeObjectURL(activeObjectUrl);
      activeObjectUrl = null;
    }
  }

  window.addEventListener('pagehide', revokeActiveUrl);

  function applyFit() {
    stageEl.classList.toggle('contain', fitContain);
    fitBtn.textContent = fitContain ? 'Contain' : 'Cover';
  }

  fitBtn.addEventListener('click', async () => {
    fitContain = !fitContain;
    applyFit();
    await Storage.set('photoFitContain', fitContain);
  });

  async function addFiles(fileList) {
    for (const file of fileList) {
      if (!file.type.startsWith('image/')) continue;
      const blob = await compressImageToBlob(file, 960, 0.84);
      if (blob) {
        photos.push({ blob, caption: file.name.replace(/\.[^.]+$/, '') });
      }
    }
    if (photos.length > 0) activeIdx = photos.length - 1;
    await MediaDB.set('framePhotos', photos);
    render();
  }

  fileInput.addEventListener('change', (e) => {
    if (e.target.files?.length) addFiles(e.target.files);
    fileInput.value = '';
  });

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
  });

  prevBtn.addEventListener('click', () => {
    if (!photos.length) return;
    activeIdx = (activeIdx - 1 + photos.length) % photos.length;
    render();
  });

  nextBtn.addEventListener('click', () => {
    if (!photos.length) return;
    activeIdx = (activeIdx + 1) % photos.length;
    render();
  });

  removeBtn.addEventListener('click', async () => {
    if (!photos.length) return;
    photos.splice(activeIdx, 1);
    activeIdx = Math.max(0, Math.min(activeIdx, photos.length - 1));
    await MediaDB.set('framePhotos', photos);
    render();
  });

  captionEl.addEventListener('input', () => {
    if (!photos[activeIdx]) return;
    photos[activeIdx].caption = captionEl.value;
    clearTimeout(captionTimer);
    captionTimer = setTimeout(() => {
      MediaDB.set('framePhotos', photos);
    }, 300);
  });

  function render() {
    revokeActiveUrl();
    if (!photos.length) {
      imgEl.removeAttribute('src');
      emptyEl.classList.remove('hidden');
      stageEl.classList.add('hidden');
      return;
    }
    emptyEl.classList.add('hidden');
    stageEl.classList.remove('hidden');
    const current = photos[activeIdx] || photos[0];
    const { src, objectUrl } = resolveMediaSource(current.blob || current.dataUrl);
    activeObjectUrl = objectUrl;
    imgEl.src = src;
    captionEl.value = current.caption || '';
    counterEl.textContent = `${activeIdx + 1}/${photos.length}`;
  }
}
