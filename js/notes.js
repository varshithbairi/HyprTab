import { Storage, escapeHtml } from './storage.js';

export function initNotes() {
  const tabsEl = document.getElementById('notes-tabs');
  const editorEl = document.getElementById('notes-editor');
  const statusEl = document.getElementById('notes-status');
  const countEl = document.getElementById('notes-count');
  const addBtn = document.getElementById('btn-note-add');
  const delBtn = document.getElementById('btn-note-delete');

  let notesData = {
    activeId: 'note-1',
    items: [{ id: 'note-1', title: 'Quick Note', content: '' }]
  };
  let saveTimer = null;
  let dirty = false;

  Storage.get('auraNotes', null).then((saved) => {
    if (saved && Array.isArray(saved.items) && saved.items.length > 0) {
      notesData = saved;
    }
    render();
  });

  function getActiveNote() {
    return notesData.items.find((n) => n.id === notesData.activeId) || notesData.items[0];
  }

  function nextNoteTitle() {
    const existing = new Set(notesData.items.map((n) => n.title));
    let n = notesData.items.length + 1;
    while (existing.has(`Note ${n}`)) n++;
    return `Note ${n}`;
  }

  function updateCount() {
    const len = editorEl.value.length;
    const words = editorEl.value.trim() ? editorEl.value.trim().split(/\s+/).length : 0;
    countEl.textContent = `${words} words · ${len} chars`;
  }

  async function persistNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    dirty = false;
    await Storage.set('auraNotes', notesData);
    statusEl.textContent = 'Saved';
  }

  function scheduleSave() {
    dirty = true;
    statusEl.textContent = 'Saving...';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistNow, 250);
  }

  editorEl.addEventListener('input', () => {
    const active = getActiveNote();
    if (active) {
      active.content = editorEl.value;
      updateCount();
      scheduleSave();
    }
  });

  addBtn.addEventListener('click', async () => {
    const id = `note-${Date.now()}`;
    notesData.items.push({ id, title: nextNoteTitle(), content: '' });
    notesData.activeId = id;
    await persistNow();
    render();
  });

  delBtn.addEventListener('click', async () => {
    if (notesData.items.length <= 1) {
      notesData.items[0].content = '';
      editorEl.value = '';
      updateCount();
      await persistNow();
      return;
    }
    notesData.items = notesData.items.filter((n) => n.id !== notesData.activeId);
    notesData.activeId = notesData.items[0].id;
    await persistNow();
    render();
  });

  tabsEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('.note-tab');
    if (!btn) return;
    notesData.activeId = btn.dataset.noteId;
    await persistNow();
    render();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && dirty) {
      persistNow();
    }
  });

  function render() {
    const active = getActiveNote();
    tabsEl.innerHTML = notesData.items
      .map(
        (n) =>
          `<button type="button" class="note-tab ${n.id === active.id ? 'active' : ''}" data-note-id="${escapeHtml(n.id)}">${escapeHtml(n.title)}</button>`
      )
      .join('');

    editorEl.value = active.content || '';
    updateCount();
  }
}
