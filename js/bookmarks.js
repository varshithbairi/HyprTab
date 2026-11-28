import { Storage, getFaviconUrl, escapeHtml } from './storage.js';

const ORDER_STORAGE_KEY = 'bmCustomOrder';

export function initBookmarks() {
  const stripEl = document.getElementById('bm-strip');
  const popoverEl = document.getElementById('bm-popover');
  const ctxMenuEl = document.getElementById('bm-context-menu');

  const editModalEl = document.getElementById('bm-edit-modal');
  const editFormEl = document.getElementById('bm-edit-form');
  const modalTitleEl = document.getElementById('bm-modal-title');
  const editNameEl = document.getElementById('bm-edit-name');
  const editUrlWrapEl = document.getElementById('bm-edit-url-wrap');
  const editUrlEl = document.getElementById('bm-edit-url');
  const modalCloseBtn = document.getElementById('bm-modal-close');
  const modalCancelBtn = document.getElementById('bm-modal-cancel');

  let treeCache = [];
  let orderedItems = [];
  let overflowItems = [];
  let activeTrigger = null;
  let customOrder = { folderOrder: [], linkOrder: [] };
  let activeModalJob = null;
  let activePopoverRefresher = null;
  let dragBmId = null;

  async function loadTree() {
    if (!chrome?.bookmarks?.getTree) {
      stripEl.innerHTML = '<div class="muted-text">Bookmarks API available when loaded as extension.</div>';
      return;
    }
    const savedOrder = await Storage.get(ORDER_STORAGE_KEY, null);
    if (savedOrder && Array.isArray(savedOrder.folderOrder) && Array.isArray(savedOrder.linkOrder)) {
      customOrder = savedOrder;
    }

    chrome.bookmarks.getTree(async (tree) => {
      treeCache = tree || [];
      await buildOrderedItems();
      renderStrip();
      if (activePopoverRefresher && !popoverEl.classList.contains('hidden')) {
        activePopoverRefresher();
      }
    });
  }

  function collectFoldersAndLinks(nodes, folders, links, isTopBucketChild = false) {
    for (const node of nodes) {
      if (node.url) {
        links.push(node);
      } else if (node.children) {
        const isRootBucket = ['0', '1', '2', '3'].includes(node.id);
        if (!isRootBucket && isTopBucketChild) {
          folders.push(node);
        }
        collectFoldersAndLinks(node.children, folders, links, isRootBucket);
      }
    }
  }

  async function buildOrderedItems() {
    const root = treeCache[0];
    if (!root) {
      orderedItems = [];
      return;
    }
    const folders = [];
    const links = [];
    collectFoldersAndLinks(root.children || [], folders, links);

    const folderMap = new Map(folders.map((f) => [f.id, f]));
    const linkMap = new Map(links.map((l) => [l.id, l]));

    const existingFolders = customOrder.folderOrder.filter((id) => folderMap.has(id));
    const newFolders = folders
      .filter((f) => !customOrder.folderOrder.includes(f.id))
      .sort((a, b) => (b.dateAdded || 0) - (a.dateAdded || 0))
      .map((f) => f.id);

    const existingLinks = customOrder.linkOrder.filter((id) => linkMap.has(id));
    const newLinks = links
      .filter((l) => !customOrder.linkOrder.includes(l.id))
      .sort((a, b) => (b.dateAdded || 0) - (a.dateAdded || 0))
      .map((l) => l.id);

    const mergedFolders = [...newFolders, ...existingFolders];
    const mergedLinks = [...newLinks, ...existingLinks];

    if (
      newFolders.length > 0 ||
      newLinks.length > 0 ||
      mergedFolders.length !== customOrder.folderOrder.length ||
      mergedLinks.length !== customOrder.linkOrder.length
    ) {
      customOrder = { folderOrder: mergedFolders, linkOrder: mergedLinks };
      await Storage.set(ORDER_STORAGE_KEY, customOrder);
    }

    orderedItems = [
      ...mergedFolders.map((id) => folderMap.get(id)),
      ...mergedLinks.map((id) => linkMap.get(id))
    ].filter(Boolean);
  }

  function findNodeById(nodes, id) {
    for (const n of nodes) {
      if (n.id === id) return n;
      if (n.children) {
        const found = findNodeById(n.children, id);
        if (found) return found;
      }
    }
    return null;
  }

  function getHost(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return url;
    }
  }

  // Build chips without eager favicon <img> decoding first, measure exact viewport fill,
  // detach overflow nodes from DOM completely, and materialize favicons ONLY on visible chips.
  function renderStrip() {
    if (!orderedItems.length) {
      stripEl.innerHTML = '<div class="muted-text">No bookmarks yet.</div>';
      return;
    }
    if (stripEl.clientHeight <= 0 || stripEl.clientWidth <= 0) {
      stripEl.innerHTML = '';
      overflowItems = orderedItems;
      return;
    }

    const chipsHtml = orderedItems
      .map((item, idx) => {
        if (!item.url) {
          return `
            <button type="button" class="bm-chip bm-chip-folder" draggable="true" data-bm-id="${escapeHtml(item.id)}" data-bm-idx="${idx}" title="${escapeHtml(item.title || 'Folder')}">
              <span class="bm-chip-icon"><span class="bm-folder-glyph"></span></span>
              <span class="bm-chip-label">${escapeHtml(item.title || 'Folder')}</span>
              <span class="bm-chip-chevron">›</span>
            </button>
          `;
        }
        const label = item.title || getHost(item.url);
        return `
          <a class="bm-chip" draggable="true" data-bm-id="${escapeHtml(item.id)}" data-bm-idx="${idx}" href="${escapeHtml(item.url)}" title="${escapeHtml(item.url)}">
            <span class="bm-chip-icon" data-fav-slot="${idx}">🌐</span>
            <span class="bm-chip-label">${escapeHtml(label)}</span>
          </a>
        `;
      })
      .join('');

    stripEl.innerHTML = `${chipsHtml}<button type="button" id="bm-more-btn" class="bm-more-btn hidden">More ▾</button>`;

    const moreBtn = document.getElementById('bm-more-btn');
    const chips = Array.from(stripEl.querySelectorAll('.bm-chip'));
    const maxBottom = stripEl.clientHeight;
    const TOLERANCE = 2;

    let visibleLimit = chips.length;
    if (maxBottom > 0) {
      let firstOverflowIdx = chips.length;
      for (let i = 0; i < chips.length; i++) {
        if (chips[i].offsetTop + chips[i].offsetHeight > maxBottom + TOLERANCE) {
          firstOverflowIdx = i;
          break;
        }
      }

      if (firstOverflowIdx < chips.length) {
        for (let i = firstOverflowIdx; i < chips.length; i++) {
          chips[i].classList.add('bm-overflow-hidden');
        }
        moreBtn.classList.remove('hidden');
        moreBtn.textContent = `More (+${chips.length - firstOverflowIdx}) ▾`;

        let trimIdx = firstOverflowIdx - 1;
        while (moreBtn.offsetTop + moreBtn.offsetHeight > maxBottom + TOLERANCE && trimIdx >= 0) {
          chips[trimIdx].classList.add('bm-overflow-hidden');
          trimIdx--;
          moreBtn.textContent = `More (+${chips.length - (trimIdx + 1)}) ▾`;
        }
        visibleLimit = trimIdx + 1;
      }
    }

    // Prune hidden overflow DOM nodes from memory completely
    for (let i = visibleLimit; i < chips.length; i++) {
      chips[i].remove();
    }
    overflowItems = orderedItems.slice(visibleLimit);

    // Populate favicons strictly on surviving visible link chips
    for (let i = 0; i < visibleLimit; i++) {
      const item = orderedItems[i];
      if (!item?.url) continue;
      const fav = getFaviconUrl(item.url);
      const slot = chips[i].querySelector('.bm-chip-icon');
      if (fav && slot) {
        slot.innerHTML = `<img src="${escapeHtml(fav)}" alt="" decoding="async" />`;
      }
    }
  }

  // Single delegated event wiring on stripEl (replaces 500+ closure listeners)
  function clearDragIndicators() {
    stripEl.querySelectorAll('.bm-chip').forEach((c) => {
      c.classList.remove('bm-dragging', 'bm-drag-before', 'bm-drag-after', 'bm-drop-into');
    });
  }

  stripEl.addEventListener('click', (e) => {
    const moreBtn = e.target.closest('#bm-more-btn');
    if (moreBtn) {
      if (activeTrigger === moreBtn && !popoverEl.classList.contains('hidden')) closePopover();
      else openMorePopover(moreBtn);
      return;
    }
    const chip = e.target.closest('.bm-chip-folder');
    if (!chip) return;
    const item = orderedItems[Number(chip.dataset.bmIdx)];
    if (!item || item.url) return;
    if (activeTrigger === chip && !popoverEl.classList.contains('hidden')) closePopover();
    else openFolderPopover(chip, item);
  });

  stripEl.addEventListener('contextmenu', (e) => {
    const chip = e.target.closest('.bm-chip');
    if (!chip) return;
    const item = orderedItems[Number(chip.dataset.bmIdx)];
    if (!item) return;
    e.preventDefault();
    e.stopPropagation();
    openContextMenu(e.clientX, e.clientY, item);
  });

  stripEl.addEventListener('dragstart', (e) => {
    const chip = e.target.closest('.bm-chip');
    if (!chip) return;
    e.stopPropagation();
    dragBmId = chip.dataset.bmId;
    chip.classList.add('bm-dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragBmId);
  });

  stripEl.addEventListener('dragend', () => {
    dragBmId = null;
    clearDragIndicators();
  });

  stripEl.addEventListener('dragover', (e) => {
    if (!dragBmId) return;
    const chip = e.target.closest('.bm-chip');
    if (!chip || chip.dataset.bmId === dragBmId) return;
    const id = chip.dataset.bmId;
    const item = orderedItems[Number(chip.dataset.bmIdx)];
    const draggedItem = orderedItems.find((x) => x.id === dragBmId);
    if (!draggedItem || !item) return;

    e.preventDefault();
    e.stopPropagation();
    clearDragIndicators();

    if (draggedItem.url && !item.url) {
      chip.classList.add('bm-drop-into');
      return;
    }
    if (Boolean(draggedItem.url) !== Boolean(item.url)) return;

    const rect = chip.getBoundingClientRect();
    chip.classList.add(e.clientX < rect.left + rect.width / 2 ? 'bm-drag-before' : 'bm-drag-after');
  });

  stripEl.addEventListener('drop', async (e) => {
    if (!dragBmId) return;
    const chip = e.target.closest('.bm-chip');
    if (!chip || chip.dataset.bmId === dragBmId) return;
    const id = chip.dataset.bmId;
    const item = orderedItems[Number(chip.dataset.bmIdx)];
    const draggedItem = orderedItems.find((x) => x.id === dragBmId);

    e.preventDefault();
    e.stopPropagation();
    clearDragIndicators();
    if (!draggedItem || !item) return;

    if (draggedItem.url && !item.url) {
      await chrome.bookmarks.move(dragBmId, { parentId: item.id, index: 0 });
      return;
    }
    if (Boolean(draggedItem.url) !== Boolean(item.url)) return;

    const rect = chip.getBoundingClientRect();
    const insertBefore = e.clientX < rect.left + rect.width / 2;
    const arr = draggedItem.url ? [...customOrder.linkOrder] : [...customOrder.folderOrder];
    const fromIdx = arr.indexOf(dragBmId);
    if (fromIdx < 0) return;
    arr.splice(fromIdx, 1);

    let toIdx = arr.indexOf(id);
    if (toIdx < 0) return;
    if (!insertBefore) toIdx += 1;
    arr.splice(toIdx, 0, dragBmId);

    if (draggedItem.url) customOrder.linkOrder = arr;
    else customOrder.folderOrder = arr;

    await Storage.set(ORDER_STORAGE_KEY, customOrder);
    await buildOrderedItems();
    renderStrip();
  });

  function positionPopover(anchorEl) {
    const rect = anchorEl.getBoundingClientRect();
    popoverEl.classList.remove('hidden');
    const popRect = popoverEl.getBoundingClientRect();
    const left = Math.min(rect.left, window.innerWidth - popRect.width - 12);
    const top = Math.min(rect.bottom + 8, window.innerHeight - popRect.height - 12);
    popoverEl.style.left = `${Math.max(12, left)}px`;
    popoverEl.style.top = `${Math.max(12, top)}px`;
  }

  function closePopover() {
    popoverEl.classList.add('hidden');
    if (activeTrigger) activeTrigger.classList.remove('open');
    activeTrigger = null;
    activePopoverRefresher = null;
  }

  function closeContextMenu() {
    ctxMenuEl.classList.add('hidden');
  }

  function openEditModal(job) {
    activeModalJob = job;
    closeContextMenu();

    if (job.mode === 'edit') {
      const isFolder = !job.node.url;
      modalTitleEl.textContent = isFolder ? 'Rename Folder' : 'Edit Bookmark';
      editNameEl.value = job.node.title || '';
      editUrlWrapEl.classList.toggle('hidden', isFolder);
      editUrlEl.required = !isFolder;
      editUrlEl.value = job.node.url || '';
    } else if (job.mode === 'create-link') {
      modalTitleEl.textContent = 'Add Bookmark';
      editNameEl.value = '';
      editUrlWrapEl.classList.remove('hidden');
      editUrlEl.required = true;
      editUrlEl.value = 'https://';
    } else if (job.mode === 'create-folder') {
      modalTitleEl.textContent = 'New Folder';
      editNameEl.value = '';
      editUrlWrapEl.classList.add('hidden');
      editUrlEl.required = false;
      editUrlEl.value = '';
    }

    editModalEl.classList.remove('hidden');
  }

  function closeEditModal() {
    editModalEl.classList.add('hidden');
    activeModalJob = null;
  }

  modalCloseBtn.addEventListener('click', closeEditModal);
  modalCancelBtn.addEventListener('click', closeEditModal);
  editModalEl.addEventListener('click', (e) => {
    if (e.target === editModalEl) closeEditModal();
  });

  editFormEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeModalJob || !chrome?.bookmarks) return;

    const title = editNameEl.value.trim();
    const url = editUrlEl.value.trim();

    if (activeModalJob.mode === 'edit') {
      const updates = { title };
      if (activeModalJob.node.url) updates.url = url;
      await chrome.bookmarks.update(activeModalJob.node.id, updates);
    } else if (activeModalJob.mode === 'create-link') {
      await chrome.bookmarks.create({
        parentId: activeModalJob.parentId || '1',
        index: 0,
        title: title || url,
        url
      });
    } else if (activeModalJob.mode === 'create-folder') {
      await chrome.bookmarks.create({
        parentId: activeModalJob.parentId || '1',
        index: 0,
        title: title || 'New Folder'
      });
    }

    closeEditModal();
  });

  async function deleteBookmarkNode(node) {
    if (!chrome?.bookmarks) return;
    if (node.url) {
      await chrome.bookmarks.remove(node.id);
    } else {
      const count = node.children ? node.children.length : 0;
      if (count > 0 && !window.confirm(`Delete folder "${node.title}" and its ${count} item(s)?`)) {
        return;
      }
      await chrome.bookmarks.removeTree(node.id);
    }
  }

  async function moveToFront(node) {
    if (node.url) {
      customOrder.linkOrder = [node.id, ...customOrder.linkOrder.filter((id) => id !== node.id)];
    } else {
      customOrder.folderOrder = [node.id, ...customOrder.folderOrder.filter((id) => id !== node.id)];
    }
    await Storage.set(ORDER_STORAGE_KEY, customOrder);
    await buildOrderedItems();
    renderStrip();
  }

  function openContextMenu(x, y, node) {
    const isFolder = !node.url;
    ctxMenuEl.innerHTML = isFolder
      ? `
        <button type="button" class="bm-ctx-item" data-act="rename">✎ Rename Folder</button>
        <button type="button" class="bm-ctx-item" data-act="new-link">+ Add Bookmark Inside</button>
        <button type="button" class="bm-ctx-item" data-act="new-folder">+ Add Subfolder</button>
        <button type="button" class="bm-ctx-item" data-act="front">⬆ Move to Front</button>
        <div class="bm-ctx-sep"></div>
        <button type="button" class="bm-ctx-item danger" data-act="delete">✕ Delete Folder</button>
      `
      : `
        <button type="button" class="bm-ctx-item" data-act="open-tab">↗ Open in New Tab</button>
        <button type="button" class="bm-ctx-item" data-act="rename">✎ Rename / Edit URL</button>
        <button type="button" class="bm-ctx-item" data-act="front">⬆ Move to Front</button>
        <div class="bm-ctx-sep"></div>
        <button type="button" class="bm-ctx-item danger" data-act="delete">✕ Delete Bookmark</button>
      `;

    ctxMenuEl.classList.remove('hidden');
    const menuRect = ctxMenuEl.getBoundingClientRect();
    ctxMenuEl.style.left = `${Math.min(x, window.innerWidth - menuRect.width - 10)}px`;
    ctxMenuEl.style.top = `${Math.min(y, window.innerHeight - menuRect.height - 10)}px`;

    ctxMenuEl.onclick = async (e) => {
      const btn = e.target.closest('.bm-ctx-item');
      if (!btn) return;
      const act = btn.dataset.act;
      closeContextMenu();
      if (act === 'open-tab') window.open(node.url, '_blank', 'noopener');
      else if (act === 'rename') openEditModal({ mode: 'edit', node });
      else if (act === 'new-link') openEditModal({ mode: 'create-link', parentId: node.id });
      else if (act === 'new-folder') openEditModal({ mode: 'create-folder', parentId: node.id });
      else if (act === 'front') await moveToFront(node);
      else if (act === 'delete') await deleteBookmarkNode(node);
    };
  }

  // =========================================================================
  // Folder & More Popovers
  // =========================================================================
  function sortChildrenFoldersFirstNewestLinks(children = []) {
    const subFolders = children.filter((c) => !c.url);
    const subLinks = children
      .filter((c) => Boolean(c.url))
      .sort((a, b) => {
        const ai = customOrder.linkOrder.indexOf(a.id);
        const bi = customOrder.linkOrder.indexOf(b.id);
        if (ai !== -1 && bi !== -1) return ai - bi;
        return (b.dateAdded || 0) - (a.dateAdded || 0);
      });
    return [...subFolders, ...subLinks];
  }

  function renderPopoverRows(items, allowDrag = false) {
    if (!items.length) return '<div class="muted-text" style="padding: 8px;">Empty</div>';
    const oneDayMs = 24 * 60 * 60 * 1000;
    const now = Date.now();
    return items
      .map((item, idx) => {
        const actionsHtml = `
          <div class="bm-row-actions">
            <button type="button" class="bm-row-btn bm-act-edit" data-pop-idx="${idx}" title="Rename / Edit">✎</button>
            <button type="button" class="bm-row-btn danger bm-act-del" data-pop-idx="${idx}" title="Delete">✕</button>
          </div>
        `;

        if (!item.url) {
          return `
            <div class="bm-popover-item-wrap" ${allowDrag ? 'draggable="true"' : ''} data-pop-id="${escapeHtml(item.id)}" data-pop-idx="${idx}">
              <button type="button" class="bm-popover-item bm-pop-folder" data-pop-idx="${idx}">
                <span class="bm-chip-icon"><span class="bm-folder-glyph"></span></span>
                <span class="bm-popover-title">${escapeHtml(item.title || 'Folder')}</span>
                <span class="bm-chip-chevron">›</span>
              </button>
              ${actionsHtml}
            </div>
          `;
        }
        const fav = getFaviconUrl(item.url);
        const isRecent = item.dateAdded && now - item.dateAdded < oneDayMs;
        return `
          <div class="bm-popover-item-wrap" ${allowDrag ? 'draggable="true"' : ''} data-pop-id="${escapeHtml(item.id)}" data-pop-idx="${idx}">
            <a class="bm-popover-item" href="${escapeHtml(item.url)}" title="${escapeHtml(item.url)}">
              <span class="bm-chip-icon">${fav ? `<img src="${escapeHtml(fav)}" alt="" loading="lazy" decoding="async" />` : '🌐'}</span>
              <span class="bm-popover-title">${escapeHtml(item.title || getHost(item.url))}</span>
              ${isRecent ? '<span class="bm-badge-new">NEW</span>' : ''}
            </a>
            ${actionsHtml}
          </div>
        `;
      })
      .join('');
  }

  function wirePopoverRowActions(items, parentFolderId = null) {
    popoverEl.querySelectorAll('.bm-act-edit').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openEditModal({ mode: 'edit', node: items[Number(btn.dataset.popIdx)] });
      });
    });

    popoverEl.querySelectorAll('.bm-act-del').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        await deleteBookmarkNode(items[Number(btn.dataset.popIdx)]);
      });
    });

    popoverEl.querySelectorAll('.bm-popover-item-wrap').forEach((row) => {
      const node = items[Number(row.dataset.popIdx)];
      row.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openContextMenu(e.clientX, e.clientY, node);
      });
    });

    let popDragId = null;
    popoverEl.querySelectorAll('.bm-popover-item-wrap[draggable="true"]').forEach((row) => {
      const id = row.dataset.popId;
      row.addEventListener('dragstart', (e) => {
        popDragId = id;
        e.dataTransfer.effectAllowed = 'move';
      });
      row.addEventListener('dragend', () => {
        popDragId = null;
        popoverEl.querySelectorAll('.bm-popover-item-wrap').forEach((r) =>
          r.classList.remove('bm-drag-before', 'bm-drag-after')
        );
      });
      row.addEventListener('dragover', (e) => {
        if (!popDragId || popDragId === id) return;
        e.preventDefault();
        popoverEl.querySelectorAll('.bm-popover-item-wrap').forEach((r) =>
          r.classList.remove('bm-drag-before', 'bm-drag-after')
        );
        const rect = row.getBoundingClientRect();
        row.classList.add(e.clientY < rect.top + rect.height / 2 ? 'bm-drag-before' : 'bm-drag-after');
      });
      row.addEventListener('drop', async (e) => {
        if (!popDragId || popDragId === id) return;
        e.preventDefault();
        const rect = row.getBoundingClientRect();
        const insertBefore = e.clientY < rect.top + rect.height / 2;
        const dragged = items.find((x) => x.id === popDragId);
        const target = items.find((x) => x.id === id);
        if (!dragged || !target) return;

        if (parentFolderId) {
          const targetIdx = typeof target.index === 'number' ? target.index : 0;
          const destIdx = insertBefore ? targetIdx : targetIdx + 1;
          await chrome.bookmarks.move(popDragId, { parentId: parentFolderId, index: destIdx });
        }

        if (Boolean(dragged.url) === Boolean(target.url)) {
          const arr = dragged.url ? [...customOrder.linkOrder] : [...customOrder.folderOrder];
          const fIdx = arr.indexOf(popDragId);
          if (fIdx >= 0) {
            arr.splice(fIdx, 1);
            let tIdx = arr.indexOf(id);
            if (tIdx >= 0) {
              if (!insertBefore) tIdx += 1;
              arr.splice(tIdx, 0, popDragId);
              if (dragged.url) customOrder.linkOrder = arr;
              else customOrder.folderOrder = arr;
              await Storage.set(ORDER_STORAGE_KEY, customOrder);
              await buildOrderedItems();
              renderStrip();
              if (activePopoverRefresher) activePopoverRefresher();
            }
          }
        }
      });
    });
  }

  function openFolderPopover(triggerEl, rootFolder) {
    if (activeTrigger) activeTrigger.classList.remove('open');
    activeTrigger = triggerEl;
    triggerEl.classList.add('open');

    const stackIds = [rootFolder.id];

    function draw() {
      const currentId = stackIds[stackIds.length - 1];
      const current = findNodeById(treeCache, currentId);
      if (!current) {
        closePopover();
        return;
      }

      const items = sortChildrenFoldersFirstNewestLinks(current.children || []);
      const crumbsHtml = stackIds
        .map((fid, i) => {
          const fn = findNodeById(treeCache, fid);
          return `<button type="button" class="bm-popover-crumb ${i === stackIds.length - 1 ? 'active' : ''}" data-stack-idx="${i}">${escapeHtml(fn?.title || 'Folder')}</button>`;
        })
        .join('<span class="bm-chip-chevron">›</span>');

      popoverEl.innerHTML = `
        <div class="bm-popover-header">
          <div class="bm-popover-crumbs">${crumbsHtml}</div>
          <div style="display:inline-flex; gap:4px;">
            <button type="button" id="bm-pop-add-link" class="pill-btn" title="Add Bookmark Here">+ Site</button>
            <button type="button" id="bm-pop-add-folder" class="pill-btn" title="Add Subfolder">+ Dir</button>
          </div>
        </div>
        <div class="bm-popover-list">${renderPopoverRows(items, true)}</div>
      `;

      document.getElementById('bm-pop-add-link').addEventListener('click', (e) => {
        e.stopPropagation();
        openEditModal({ mode: 'create-link', parentId: current.id });
      });
      document.getElementById('bm-pop-add-folder').addEventListener('click', (e) => {
        e.stopPropagation();
        openEditModal({ mode: 'create-folder', parentId: current.id });
      });

      popoverEl.querySelectorAll('.bm-popover-crumb').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          stackIds.splice(Number(btn.dataset.stackIdx) + 1);
          draw();
        });
      });

      popoverEl.querySelectorAll('.bm-pop-folder').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          stackIds.push(items[Number(btn.dataset.popIdx)].id);
          draw();
        });
      });

      wirePopoverRowActions(items, current.id);
      positionPopover(triggerEl);
    }

    activePopoverRefresher = draw;
    draw();
  }

  function openMorePopover(triggerEl) {
    if (activeTrigger) activeTrigger.classList.remove('open');
    activeTrigger = triggerEl;
    triggerEl.classList.add('open');

    let filterQuery = '';

    function draw() {
      const filtered = filterQuery
        ? orderedItems.filter(
            (n) =>
              (n.title && n.title.toLowerCase().includes(filterQuery)) ||
              (n.url && n.url.toLowerCase().includes(filterQuery))
          )
        : overflowItems;

      popoverEl.innerHTML = `
        <div class="bm-popover-header">
          <span>${filterQuery ? 'All Matching Bookmarks' : `More Bookmarks (${overflowItems.length})`}</span>
          <div style="display:inline-flex; gap:4px;">
            <button type="button" id="bm-more-add-link" class="pill-btn" title="Add Bookmark">+ Site</button>
            <button type="button" id="bm-more-add-folder" class="pill-btn" title="New Folder">+ Dir</button>
          </div>
        </div>
        <input id="bm-more-search" class="input-glass" type="search" placeholder="Search bookmarks..." value="${escapeHtml(filterQuery)}" autocomplete="off" />
        <div class="bm-popover-list">${renderPopoverRows(filtered, !filterQuery)}</div>
      `;

      document.getElementById('bm-more-add-link').addEventListener('click', (e) => {
        e.stopPropagation();
        openEditModal({ mode: 'create-link', parentId: '1' });
      });
      document.getElementById('bm-more-add-folder').addEventListener('click', (e) => {
        e.stopPropagation();
        openEditModal({ mode: 'create-folder', parentId: '1' });
      });

      const searchInput = document.getElementById('bm-more-search');
      searchInput.addEventListener('input', (e) => {
        filterQuery = e.target.value.trim().toLowerCase();
        const nextList = filterQuery
          ? orderedItems.filter(
              (n) =>
                (n.title && n.title.toLowerCase().includes(filterQuery)) ||
                (n.url && n.url.toLowerCase().includes(filterQuery))
            )
          : overflowItems;
        popoverEl.querySelector('.bm-popover-list').innerHTML = renderPopoverRows(nextList, !filterQuery);
        wireFolderClicks(nextList);
        wirePopoverRowActions(nextList, null);
      });

      function wireFolderClicks(currentList) {
        popoverEl.querySelectorAll('.bm-pop-folder').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            openFolderPopover(triggerEl, currentList[Number(btn.dataset.popIdx)]);
          });
        });
      }

      wireFolderClicks(filtered);
      wirePopoverRowActions(filtered, null);
      positionPopover(triggerEl);
    }

    activePopoverRefresher = draw;
    draw();
  }

  document.addEventListener('click', (e) => {
    if (
      !popoverEl.classList.contains('hidden') &&
      !popoverEl.contains(e.target) &&
      !activeTrigger?.contains(e.target) &&
      !ctxMenuEl.contains(e.target) &&
      !editModalEl.contains(e.target)
    ) {
      closePopover();
    }
    if (!ctxMenuEl.classList.contains('hidden') && !ctxMenuEl.contains(e.target)) {
      closeContextMenu();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeContextMenu();
      closeEditModal();
      closePopover();
    }
  });

  let lastStripW = 0;
  let lastStripH = 0;
  const ro = new ResizeObserver(() => {
    const w = stripEl.clientWidth;
    const h = stripEl.clientHeight;
    if (Math.abs(w - lastStripW) < 2 && Math.abs(h - lastStripH) < 2) return;
    lastStripW = w;
    lastStripH = h;
    renderStrip();
  });
  ro.observe(stripEl);

  if (chrome?.bookmarks) {
    chrome.bookmarks.onCreated.addListener(loadTree);
    chrome.bookmarks.onRemoved.addListener(loadTree);
    chrome.bookmarks.onChanged.addListener(loadTree);
    chrome.bookmarks.onMoved.addListener(loadTree);
  }

  loadTree();
}
