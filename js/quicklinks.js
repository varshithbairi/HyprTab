import { Storage, getFaviconUrl, escapeHtml } from './storage.js';

const STORAGE_KEY = 'auraQuickLinks';

// Tile sizing (px). Tiles are square; the grid picks the column count that
// gives the largest tiles while fitting every item in the widget's current size.
const GAP = 8;
const MIN_TILE = 54;
const MAX_TILE = 116;
const LABEL_MIN_TILE = 64; // below this, labels hide and only icons show

function normalizeUrl(raw) {
  let value = String(raw || '').trim();
  if (!value) return null;
  if (!/^[a-z][a-z\d+.-]*:/i.test(value)) value = `https://${value}`;
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!url.hostname || (!url.hostname.includes('.') && url.hostname !== 'localhost')) return null;
    return url.href;
  } catch {
    return null;
  }
}

function hostLabel(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, '');
    const base = host.split('.')[0] || host;
    return base.charAt(0).toUpperCase() + base.slice(1);
  } catch {
    return url;
  }
}

function computeGrid(width, height, count) {
  let bestSize = 0;
  for (let cols = 1; cols <= count; cols++) {
    const cellW = (width - GAP * (cols - 1)) / cols;
    const rows = Math.ceil(count / cols);
    const cellH = (height - GAP * (rows - 1)) / rows;
    bestSize = Math.max(bestSize, Math.min(cellW, cellH));
  }
  // Below MIN_TILE the grid scrolls vertically instead of shrinking further.
  const size = Math.floor(Math.max(MIN_TILE, Math.min(MAX_TILE, bestSize, width)));
  const cols = Math.max(1, Math.min(count, Math.floor((width + GAP) / (size + GAP))));
  return { size, cols };
}

export function initQuickLinks() {
  const bodyEl = document.getElementById('ql-body');
  const gridEl = document.getElementById('ql-grid');
  const editBtn = document.getElementById('btn-ql-edit');
  const addBtn = document.getElementById('btn-ql-add');

  const modalEl = document.getElementById('ql-modal');
  const formEl = document.getElementById('ql-form');
  const modalTitleEl = document.getElementById('ql-modal-title');
  const nameEl = document.getElementById('ql-name');
  const urlEl = document.getElementById('ql-url');
  const urlErrorEl = document.getElementById('ql-url-error');
  const modalDeleteBtn = document.getElementById('ql-modal-delete');
  const modalCloseBtn = document.getElementById('ql-modal-close');
  const modalCancelBtn = document.getElementById('ql-modal-cancel');

  let links = []; // [{ id, title, url }]
  let editing = false;
  let editingId = null; // id being edited in the modal, or null when adding
  let iconSize = 32;

  Storage.get(STORAGE_KEY, []).then((saved) => {
    if (Array.isArray(saved)) links = saved.filter((l) => l && l.id && l.url);
    render();
  });

  async function save() {
    await Storage.set(STORAGE_KEY, links);
  }

  // Keep multiple open new-tab pages in sync
  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes[STORAGE_KEY]) return;
      const next = changes[STORAGE_KEY].newValue;
      links = Array.isArray(next) ? next : [];
      render();
    });
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  function faviconFor(url) {
    return getFaviconUrl(url, iconSize > 28 ? 64 : 32);
  }

  function render() {
    const tiles = links.map((link) => {
      const title = link.title || hostLabel(link.url);
      const fav = faviconFor(link.url);
      const letter = escapeHtml((title.trim().charAt(0) || '?').toUpperCase());
      return `
        <div class="ql-item" data-ql-id="${escapeHtml(link.id)}">
          <a class="ql-tile" href="${escapeHtml(link.url)}" title="${escapeHtml(`${title}\n${link.url}`)}" draggable="false">
            <span class="ql-icon">
              ${fav ? `<img src="${escapeHtml(fav)}" alt="" decoding="async" draggable="false" />` : ''}
              <span class="ql-letter${fav ? ' hidden' : ''}">${letter}</span>
            </span>
            <span class="ql-label">${escapeHtml(title)}</span>
          </a>
          <button type="button" class="ql-del" title="Delete ${escapeHtml(title)}" aria-label="Delete ${escapeHtml(title)}">✕</button>
        </div>
      `;
    });

    tiles.push(`
      <div class="ql-item ql-item-add">
        <button type="button" class="ql-tile ql-add-tile" title="Add a site" aria-label="Add a site">
          <span class="ql-icon"><span class="ql-plus">+</span></span>
          <span class="ql-label">${links.length ? 'Add' : 'Add site'}</span>
        </button>
      </div>
    `);

    gridEl.innerHTML = tiles.join('');
    gridEl.classList.toggle('editing', editing);

    // Fall back to a letter avatar if a favicon fails to load
    gridEl.querySelectorAll('.ql-icon img').forEach((img) => {
      img.addEventListener(
        'error',
        () => {
          img.remove();
          img.parentElement?.querySelector('.ql-letter')?.classList.remove('hidden');
        },
        { once: true }
      );
    });

    layout();
  }

  function layout() {
    const width = bodyEl.clientWidth;
    const height = bodyEl.clientHeight;
    if (width <= 0 || height <= 0) return;

    const count = links.length + 1; // + the "Add" tile
    const { size, cols } = computeGrid(width, height, count);
    const nextIcon = Math.round(Math.max(18, Math.min(44, size * 0.4)));

    gridEl.style.setProperty('--ql-cols', String(cols));
    gridEl.style.setProperty('--ql-size', `${size}px`);
    gridEl.style.setProperty('--ql-icon', `${nextIcon}px`);
    gridEl.style.setProperty('--ql-font', `${Math.max(0.62, Math.min(0.8, size / 140)).toFixed(3)}rem`);
    gridEl.classList.toggle('no-labels', size < LABEL_MIN_TILE);

    // Request sharper favicons once tiles grow past the small icon size
    const crossedThreshold = (nextIcon > 28) !== (iconSize > 28);
    iconSize = nextIcon;
    if (crossedThreshold && links.length) render();
  }

  new ResizeObserver(() => layout()).observe(bodyEl);

  // ---------------------------------------------------------------------------
  // Edit mode & interactions
  // ---------------------------------------------------------------------------
  function setEditing(on) {
    editing = on;
    editBtn.textContent = on ? 'Done' : 'Edit';
    editBtn.classList.toggle('active', on);
    editBtn.setAttribute('aria-pressed', String(on));
    gridEl.classList.toggle('editing', on);
  }

  editBtn.addEventListener('click', () => setEditing(!editing));
  addBtn.addEventListener('click', () => openModal(null));

  gridEl.addEventListener('click', async (e) => {
    if (e.target.closest('.ql-add-tile')) {
      openModal(null);
      return;
    }

    const item = e.target.closest('.ql-item');
    const id = item?.dataset.qlId;
    if (!id) return;

    if (e.target.closest('.ql-del')) {
      e.preventDefault();
      await deleteLink(id);
      return;
    }

    if (editing && e.target.closest('.ql-tile')) {
      e.preventDefault();
      openModal(id);
    }
  });

  gridEl.addEventListener('contextmenu', (e) => {
    const id = e.target.closest('.ql-item')?.dataset.qlId;
    if (!id) return;
    e.preventDefault();
    openModal(id);
  });

  async function deleteLink(id) {
    links = links.filter((l) => l.id !== id);
    await save();
    render();
  }

  // ---------------------------------------------------------------------------
  // Add / Edit modal
  // ---------------------------------------------------------------------------
  function openModal(id) {
    const link = id ? links.find((l) => l.id === id) : null;
    editingId = link ? link.id : null;
    modalTitleEl.textContent = link ? 'Edit Site' : 'Add Site';
    nameEl.value = link?.title || '';
    urlEl.value = link?.url || '';
    urlErrorEl.classList.add('hidden');
    modalDeleteBtn.classList.toggle('hidden', !link);
    modalEl.classList.remove('hidden');
    (link ? nameEl : urlEl).focus();
  }

  function closeModal() {
    modalEl.classList.add('hidden');
    editingId = null;
  }

  modalCloseBtn.addEventListener('click', closeModal);
  modalCancelBtn.addEventListener('click', closeModal);
  modalEl.addEventListener('click', (e) => {
    if (e.target === modalEl) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modalEl.classList.contains('hidden')) closeModal();
  });
  urlEl.addEventListener('input', () => urlErrorEl.classList.add('hidden'));

  modalDeleteBtn.addEventListener('click', async () => {
    if (!editingId) return;
    const id = editingId;
    closeModal();
    await deleteLink(id);
  });

  formEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = normalizeUrl(urlEl.value);
    if (!url) {
      urlErrorEl.classList.remove('hidden');
      urlEl.focus();
      return;
    }
    const title = nameEl.value.trim();

    const existing = editingId ? links.find((l) => l.id === editingId) : null;
    if (existing) {
      existing.title = title;
      existing.url = url;
    } else {
      links.push({ id: `ql-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, title, url });
    }

    closeModal();
    await save();
    render();
  });
}
