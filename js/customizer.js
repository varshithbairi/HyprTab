import { Storage, MediaDB, escapeHtml } from './storage.js';
import { compressImageToBlob, resolveMediaSource } from './image-utils.js';
import {
  WORKSPACE_IDS,
  WIDGET_LABELS,
  FREE_MIN_W_PX,
  FREE_MIN_H_PX,
  FREE_SNAP_PX,
  FREE_UNITS_VERSION,
  migrateFreeLayoutV1,
  TILE_GAP,
  LAYOUT_VERSION,
  clamp,
  createDefaultDwindleTiles,
  createDefaultFreeLayout,
  cloneTiles,
  hasTileOverlap,
  findClosedBoundarySegment,
  applyCornerOrEdgeResize,
  removeTileAndFill,
  splitTileWith,
  insertTileDwindle,
  buildDwindleFromRects,
  getBspMinSize,
  computePixelBspRects,
  repairDwindleTiles,
  hasAnyCollision,
  findNearestFreeSpot,
  LAYOUT_PRESETS,
  DEFAULT_PRESET,
  presetLayout,
  presetWidgetCount,
  freeToSnapTiles
} from './tiling.js';

const THEMES = [
  // Dark
  { id: 'obsidian', name: 'Midnight Blue', tone: 'dark', swatch: 'linear-gradient(135deg, #38bdf8, #818cf8)' },
  { id: 'graphite', name: 'Charcoal', tone: 'dark', swatch: 'linear-gradient(135deg, #3f3f46, #e4e4e7)' },
  { id: 'emerald', name: 'Emerald', tone: 'dark', swatch: 'linear-gradient(135deg, #10b981, #2dd4bf)' },
  { id: 'mocha', name: 'Mocha Brown', tone: 'dark', swatch: 'linear-gradient(135deg, #f0a46c, #d9b98a)' },
  { id: 'rose', name: 'Plum', tone: 'dark', swatch: 'linear-gradient(135deg, #f472b6, #c4b5fd)' },
  { id: 'amethyst', name: 'Violet', tone: 'dark', swatch: 'linear-gradient(135deg, #a78bfa, #f0abfc)' },
  // Light
  { id: 'solaris', name: 'Warm Cream', tone: 'light', swatch: 'linear-gradient(135deg, #ea580c, #fbbf24)' },
  { id: 'porcelain', name: 'Cool White', tone: 'light', swatch: 'linear-gradient(135deg, #2f80ed, #e6e9ee)' },
  { id: 'sage', name: 'Sage Green', tone: 'light', swatch: 'linear-gradient(135deg, #3d9a58, #c9dcc0)' },
  { id: 'sakura', name: 'Blush Pink', tone: 'light', swatch: 'linear-gradient(135deg, #e0558f, #f6cfdc)' }
];

// Themes that were removed, mapped to the closest remaining one
const RETIRED_THEMES = { nordic: 'obsidian', ocean: 'obsidian', sunset: 'rose' };

const CONTROL_MARKUP = `
  <div class="widget-controls-overlay">
    <span class="drag-handle" title="Drag to move / swap / split">⋮⋮</span>
    <div class="widget-ctrl-right">
      <span class="size-badge"></span>
      <button type="button" class="ctrl-hide-btn" data-action="hide" title="Hide Widget">✕</button>
    </div>
  </div>
  <div class="resize-edge resize-edge-t" data-resize="top" title="Drag top edge to resize"></div>
  <div class="resize-edge resize-edge-l" data-resize="left" title="Drag left edge to resize"></div>
  <div class="resize-edge resize-edge-r" data-resize="right" title="Drag right edge to resize"></div>
  <div class="resize-edge resize-edge-b" data-resize="bottom" title="Drag bottom edge to resize"></div>
  <div class="resize-corner resize-corner-tl" data-resize="corner-tl" title="Drag top-left corner to resize"></div>
  <div class="resize-corner resize-corner-tr" data-resize="corner-tr" title="Drag top-right corner to resize"></div>
  <div class="resize-corner resize-corner-bl" data-resize="corner-bl" title="Drag bottom-left corner to resize"></div>
  <div class="resize-corner resize-corner-br" data-resize="corner-br" title="Drag bottom-right corner to resize"></div>
`;

function createDefaultSettings(stageH = 650, stageW) {
  return {
    layoutVersion: LAYOUT_VERSION,
    tilingMode: true,
    theme: 'obsidian',
    customAccent: '',
    wpBlur: 10,
    cardOpacity: 72,
    pinNewBookmarksFirst: false,
    freeUnits: FREE_UNITS_VERSION,
    dwindleTiles: createDefaultDwindleTiles(stageH, stageW),
    freeLayout: createDefaultFreeLayout(stageH, stageW)
  };
}

export async function initCustomizer() {
  const stage = document.getElementById('dashboard-grid');
  const dropPreviewEl = document.getElementById('drop-preview');
  const snapGuideX = document.getElementById('snap-guide-x');
  const snapGuideY = document.getElementById('snap-guide-y');

  const btnThemes = document.getElementById('btn-themes');
  const themeMenu = document.getElementById('theme-dropdown-menu');
  const activeSwatch = document.getElementById('active-theme-swatch');

  const btnCustomize = document.getElementById('btn-customize');
  const banner = document.getElementById('customize-banner');
  const hintEl = document.getElementById('customize-hint');
  const btnToggleDwindle = document.getElementById('btn-toggle-dwindle');
  const dwindleLabel = document.getElementById('dwindle-mode-label');
  const btnDone = document.getElementById('btn-done-customize');
  const btnLayoutsPanel = document.getElementById('btn-toggle-layouts-panel');
  const panelLayouts = document.getElementById('panel-layouts');
  const layoutSaveForm = document.getElementById('layout-save-form');
  const layoutNameInput = document.getElementById('layout-name');
  const layoutListEl = document.getElementById('layout-list');
  const presetListEl = document.getElementById('preset-list');

  const btnWidgetsPanel = document.getElementById('btn-toggle-widgets-panel');
  const btnAppearancePanel = document.getElementById('btn-toggle-appearance-panel');
  const popover = document.getElementById('customizer-popover');
  const popoverTitle = document.getElementById('customizer-popover-title');
  const panelWidgets = document.getElementById('panel-widgets');
  const panelAppearance = document.getElementById('panel-appearance');
  const btnCloseDrawer = document.getElementById('btn-close-drawer');

  const togglesEl = document.getElementById('widget-toggles');
  const accentPicker = document.getElementById('accent-color-picker');
  const btnAccentReset = document.getElementById('btn-accent-reset');
  const wpLayer = document.getElementById('wallpaper-layer');
  const wpInput = document.getElementById('wallpaper-file-input');
  const btnWpClear = document.getElementById('btn-wallpaper-clear');
  const sliderBlur = document.getElementById('slider-blur');
  const valBlur = document.getElementById('val-blur');
  const sliderOpacity = document.getElementById('slider-opacity');
  const valOpacity = document.getElementById('val-opacity');
  const chkPinBm = document.getElementById('chk-pin-bookmarks');

  function getViewportStageHeight() {
    return Math.max(540, Math.round(window.innerHeight - 92));
  }

  function getStageWidth() {
    return stage.getBoundingClientRect().width || window.innerWidth - 48 || 1200;
  }

  let settings = createDefaultSettings(getViewportStageHeight(), getStageWidth());
  let activePopoverTab = null;
  let customizeControlsMounted = false;
  let activeWpObjectUrl = null;
  let isInteracting = false;
  let freeDirty = false;

  const cardById = new Map();
  for (const id of WORKSPACE_IDS) {
    const el = stage.querySelector(`.widget-card[data-widget-id="${id}"]`);
    if (el) cardById.set(id, el);
  }

  // Load & auto-repair saved settings
  const saved = await Storage.get('auraSettings', null);
  const initialStageH = getViewportStageHeight();
  if (saved) {
    if ((saved.layoutVersion || 0) < LAYOUT_VERSION) {
      settings = {
        ...createDefaultSettings(initialStageH, getStageWidth()),
        theme: saved.theme || 'obsidian',
        customAccent: saved.customAccent || '',
        wpBlur: saved.wpBlur ?? 10,
        cardOpacity: saved.cardOpacity ?? 72,
        pinNewBookmarksFirst: Boolean(saved.pinNewBookmarksFirst),
        layoutVersion: LAYOUT_VERSION
      };
      await Storage.set('auraSettings', settings);
    } else {
      // Free layouts saved before the gridless canvas used 24 columns × 16px rows
      const unitsOutdated = saved.freeLayout && saved.freeUnits !== FREE_UNITS_VERSION;
      const savedFree = unitsOutdated ? migrateFreeLayoutV1(saved.freeLayout) : saved.freeLayout;
      const stageW0 = stage.getBoundingClientRect().width || window.innerWidth || 1200;

      settings = {
        ...createDefaultSettings(initialStageH, getStageWidth()),
        ...saved,
        freeUnits: FREE_UNITS_VERSION,
        dwindleTiles: saved.dwindleTiles ? cloneTiles(saved.dwindleTiles) : createDefaultDwindleTiles(initialStageH, stageW0),
        freeLayout: { ...createDefaultFreeLayout(initialStageH, stageW0), ...(savedFree || {}) }
      };

      // Widgets added in a newer version are missing from the saved layout.
      // freeLayout always stores every known widget (even hidden ones), so any id
      // absent from it is genuinely new: slot it into both layouts once.
      const newIds = savedFree ? WORKSPACE_IDS.filter((id) => !(id in savedFree)) : [];
      if (newIds.length) {
        const defaults = createDefaultFreeLayout(initialStageH, stageW0);
        for (const id of newIds) {
          if (saved.dwindleTiles && !settings.dwindleTiles[id]) {
            settings.dwindleTiles = insertTileDwindle(settings.dwindleTiles, id, stageW0);
          }
          const cfg = { ...(defaults[id] || { x: 0, y: 0, w: 0.25, h: 200 }), visible: true };
          if (hasAnyCollision(cfg, id, settings.freeLayout, stageW0)) {
            const spot = findNearestFreeSpot(cfg.w, cfg.h, id, settings.freeLayout, stageW0);
            cfg.x = spot.x;
            cfg.y = spot.y;
          }
          settings.freeLayout[id] = cfg;
        }
      }
      if (newIds.length || unitsOutdated) {
        await Storage.set('auraSettings', settings);
      }

      if (hasTileOverlap(settings.dwindleTiles)) {
        settings.dwindleTiles = repairDwindleTiles(settings.dwindleTiles, initialStageH);
        await Storage.set('auraSettings', settings);
      }
    }
  }

  async function saveSettings() {
    await Storage.set('auraSettings', settings);
  }

  function ensureCustomizeControlsMounted() {
    if (customizeControlsMounted) return;
    customizeControlsMounted = true;
    for (const card of cardById.values()) {
      card.insertAdjacentHTML('beforeend', CONTROL_MARKUP);
    }
  }

  // =========================================================================
  // Themes, Wallpaper & Popover Menus
  // =========================================================================
  function setWallpaperSource(stored) {
    if (activeWpObjectUrl) {
      URL.revokeObjectURL(activeWpObjectUrl);
      activeWpObjectUrl = null;
    }
    const { src, objectUrl } = resolveMediaSource(stored);
    activeWpObjectUrl = objectUrl;
    if (src) {
      wpLayer.style.backgroundImage = `url("${src}")`;
      wpLayer.classList.add('active');
      document.body.classList.add('has-wallpaper');
    } else {
      wpLayer.style.backgroundImage = '';
      wpLayer.classList.remove('active');
      document.body.classList.remove('has-wallpaper');
    }
  }

  window.addEventListener('pagehide', () => {
    if (activeWpObjectUrl) {
      URL.revokeObjectURL(activeWpObjectUrl);
      activeWpObjectUrl = null;
    }
  });

  function renderThemeMenu() {
    themeMenu.innerHTML = THEMES.map((t) => {
      const isActive = t.id === settings.theme;
      return `
        <button type="button" class="theme-menu-item ${isActive ? 'active' : ''}" data-theme-id="${escapeHtml(t.id)}" role="menuitem">
          <span class="theme-menu-left">
            <span class="swatch" style="background: ${t.swatch}"></span>
            <span>${escapeHtml(t.name)}</span>
          </span>
          <span class="theme-menu-right">
            <span class="theme-tone theme-tone-${t.tone}">${t.tone === 'light' ? 'Light' : 'Dark'}</span>
            <span class="theme-menu-check">${isActive ? '✓' : ''}</span>
          </span>
        </button>
      `;
    }).join('');
  }

  function openThemeMenu() {
    renderThemeMenu();
    themeMenu.classList.remove('hidden');
    btnThemes.setAttribute('aria-expanded', 'true');
  }

  function closeThemeMenu() {
    themeMenu.classList.add('hidden');
    btnThemes.setAttribute('aria-expanded', 'false');
  }

  btnThemes.addEventListener('click', () => {
    if (themeMenu.classList.contains('hidden')) openThemeMenu();
    else closeThemeMenu();
  });

  themeMenu.addEventListener('click', async (e) => {
    const btn = e.target.closest('.theme-menu-item');
    if (!btn) return;
    settings.theme = btn.dataset.themeId;
    await saveSettings();
    applyTheme();
    closeThemeMenu();
  });

  function openPopoverTab(tab, anchorBtn) {
    if (activePopoverTab === tab && !popover.classList.contains('hidden')) {
      closePopover();
      return;
    }
    activePopoverTab = tab;
    panelWidgets.classList.toggle('hidden', tab !== 'widgets');
    panelAppearance.classList.toggle('hidden', tab !== 'appearance');
    panelLayouts.classList.toggle('hidden', tab !== 'layouts');
    popoverTitle.textContent =
      tab === 'widgets' ? 'Visible Widgets' : tab === 'layouts' ? 'Layouts' : 'Appearance & Behavior';
    if (tab === 'layouts') renderSavedLayouts();
    popover.classList.remove('hidden');

    const rect = anchorBtn.getBoundingClientRect();
    const popRect = popover.getBoundingClientRect();
    const left = Math.min(rect.left, window.innerWidth - popRect.width - 16);
    popover.style.left = `${Math.max(16, left)}px`;
    popover.style.right = 'auto';
    popover.style.top = `${rect.bottom + 8}px`;
  }

  function closePopover() {
    popover.classList.add('hidden');
    activePopoverTab = null;
  }

  btnWidgetsPanel.addEventListener('click', () => openPopoverTab('widgets', btnWidgetsPanel));
  btnAppearancePanel.addEventListener('click', () => openPopoverTab('appearance', btnAppearancePanel));
  btnLayoutsPanel.addEventListener('click', () => openPopoverTab('layouts', btnLayoutsPanel));
  btnCloseDrawer.addEventListener('click', closePopover);

  document.addEventListener('click', (e) => {
    if (!themeMenu.classList.contains('hidden') && !themeMenu.contains(e.target) && !btnThemes.contains(e.target)) {
      closeThemeMenu();
    }
    if (
      !popover.classList.contains('hidden') &&
      !popover.contains(e.target) &&
      !btnWidgetsPanel.contains(e.target) &&
      !btnAppearancePanel.contains(e.target) &&
      !btnLayoutsPanel.contains(e.target)
    ) {
      closePopover();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeThemeMenu();
      closePopover();
    }
  });

  function applyTheme() {
    if (RETIRED_THEMES[settings.theme]) settings.theme = RETIRED_THEMES[settings.theme];
    document.documentElement.setAttribute('data-theme', settings.theme || 'obsidian');
    const activeTheme = THEMES.find((t) => t.id === settings.theme) || THEMES[0];
    if (activeSwatch) activeSwatch.style.background = activeTheme.swatch;
    // Lets styles react to light vs dark themes (e.g. the Moon card's night sky)
    document.documentElement.dataset.tone = activeTheme.tone || 'dark';

    if (settings.customAccent) {
      document.documentElement.style.setProperty('--accent', settings.customAccent);
      accentPicker.value = settings.customAccent;
    } else {
      document.documentElement.style.removeProperty('--accent');
    }

    document.documentElement.style.setProperty('--wp-blur', `${settings.wpBlur}px`);
    document.documentElement.style.setProperty('--card-alpha', (settings.cardOpacity / 100).toFixed(2));
    sliderBlur.value = String(settings.wpBlur);
    valBlur.textContent = `${settings.wpBlur}px`;
    sliderOpacity.value = String(settings.cardOpacity);
    valOpacity.textContent = `${settings.cardOpacity}%`;
  }

  // =========================================================================
  // Unified Layout Rendering
  // =========================================================================
  function syncModeBannerUI() {
    const isTiling = Boolean(settings.tilingMode);
    stage.classList.toggle('mode-dwindle', isTiling);
    stage.classList.toggle('mode-free', !isTiling);
    btnToggleDwindle.classList.toggle('active', isTiling);
    dwindleLabel.textContent = isTiling ? 'Layout: Snap' : 'Layout: Free';
    btnToggleDwindle.title = isTiling ? 'Switch to Free layout' : 'Switch to Snap layout';
    hintEl.innerHTML = isTiling
      ? '<strong>Snap</strong> — Widgets fill the screen and resize together. Drag <strong>⋮⋮</strong> onto another widget to swap them.'
      : '<strong>Free</strong> — Move and resize widgets anywhere. Drag <strong>⋮⋮</strong> to move, pull an edge to resize.';
  }

  function renderLayout() {
    syncModeBannerUI();

    const stageW = stage.getBoundingClientRect().width || 1200;
    const halfGap = TILE_GAP / 2;

    if (settings.tilingMode) {
      let maxBottomPx = 320;

      for (const id of WORKSPACE_IDS) {
        const card = cardById.get(id);
        if (!card) continue;
        const r = settings.dwindleTiles[id];
        if (!r) {
          card.classList.add('hidden-widget');
          continue;
        }
        card.classList.remove('hidden-widget');
        const pxW = Math.round(r.w * stageW) - TILE_GAP;
        const pxH = Math.round(r.h) - TILE_GAP;
        card.style.left = `calc(${(r.x * 100).toFixed(4)}% + ${halfGap}px)`;
        card.style.top = `${Math.round(r.y) + halfGap}px`;
        card.style.width = `calc(${(r.w * 100).toFixed(4)}% - ${TILE_GAP}px)`;
        card.style.height = `${pxH}px`;
        card.toggleAttribute('data-strip', pxH < 130 && pxW > 420);
        card.toggleAttribute('data-compact', pxH < 165);

        maxBottomPx = Math.max(maxBottomPx, Math.round(r.y + r.h));

        if (customizeControlsMounted) {
          const badge = card.querySelector('.size-badge');
          if (badge) badge.textContent = `${Math.round(r.w * 100)}% · ${pxH}px`;
        }
      }

      stage.style.flex = 'none';
      stage.style.height = `${maxBottomPx}px`;
      stage.style.minHeight = `${maxBottomPx}px`;
    } else {
      // Free Canvas: x/w are fractions of stage width, y/h are pixels — no grid
      let maxBottomPx = 0;

      for (const id of WORKSPACE_IDS) {
        const card = cardById.get(id);
        const cfg = settings.freeLayout[id];
        if (!card || !cfg || !cfg.visible) {
          if (card) card.classList.add('hidden-widget');
          continue;
        }
        card.classList.remove('hidden-widget');
        const pxW = Math.round(cfg.w * stageW) - TILE_GAP;
        const pxH = Math.round(cfg.h) - TILE_GAP;
        card.style.left = `calc(${(cfg.x * 100).toFixed(4)}% + ${halfGap}px)`;
        card.style.top = `${Math.round(cfg.y) + halfGap}px`;
        card.style.width = `calc(${(cfg.w * 100).toFixed(4)}% - ${TILE_GAP}px)`;
        card.style.height = `${pxH}px`;
        card.toggleAttribute('data-strip', pxH < 130 && pxW > 420);
        card.toggleAttribute('data-compact', pxH < 165);

        maxBottomPx = Math.max(maxBottomPx, Math.round(cfg.y + cfg.h));

        if (customizeControlsMounted) {
          const badge = card.querySelector('.size-badge');
          if (badge) badge.textContent = `${pxW + TILE_GAP} × ${pxH}px`;
        }
      }

      // In customize mode leave room below the lowest widget to drag into
      const extra = document.body.classList.contains('customize-mode') ? 240 : 0;
      const stageH = Math.max(320, maxBottomPx + extra);
      stage.style.flex = 'none';
      stage.style.height = `${stageH}px`;
      stage.style.minHeight = `${stageH}px`;
    }

    if (customizeControlsMounted) {
      renderWidgetToggles();
    }
  }

  function renderWidgetToggles() {
    togglesEl.innerHTML = Object.entries(WIDGET_LABELS)
      .map(([id, label]) => {
        const visible = settings.tilingMode
          ? Boolean(settings.dwindleTiles[id])
          : settings.freeLayout[id]?.visible !== false;
        return `
          <label class="toggle-row">
            <input type="checkbox" data-toggle-widget="${id}" ${visible ? 'checked' : ''} />
            <span>${label}</span>
          </label>
        `;
      })
      .join('');
  }

  togglesEl.addEventListener('change', async (e) => {
    const chk = e.target.closest('input[data-toggle-widget]');
    if (!chk) return;
    await setWidgetVisible(chk.dataset.toggleWidget, chk.checked);
  });

  async function setWidgetVisible(id, visible) {
    if (settings.tilingMode) {
      if (visible) {
        if (!settings.dwindleTiles[id]) {
          const r = stage.getBoundingClientRect();
          settings.dwindleTiles = insertTileDwindle(settings.dwindleTiles, id, r.width || 1200);
        }
      } else {
        settings.dwindleTiles = removeTileAndFill(settings.dwindleTiles, id);
      }
    } else {
      const cfg = settings.freeLayout[id];
      if (!cfg) return;
      if (visible && !cfg.visible) {
        const stageW = stage.getBoundingClientRect().width || 1200;
        if (hasAnyCollision(cfg, id, settings.freeLayout, stageW)) {
          const spot = findNearestFreeSpot(cfg.w, cfg.h, id, settings.freeLayout, stageW);
          cfg.x = spot.x;
          cfg.y = spot.y;
        }
      }
      cfg.visible = visible;
      freeDirty = true;
    }
    await saveSettings();
    renderLayout();
  }

  // =========================================================================
  // Seamless Toggle: Hyprland Tiling ON <-> OFF
  // =========================================================================
  btnToggleDwindle.addEventListener('click', async () => {
    if (settings.tilingMode) {
      // Same units in both modes, so the tiles carry over exactly
      for (const id of WORKSPACE_IDS) {
        const r = settings.dwindleTiles[id];
        settings.freeLayout[id] = r
          ? { x: r.x, y: r.y, w: r.w, h: r.h, visible: true }
          : { ...(settings.freeLayout[id] || { x: 0, y: 0, w: 0.25, h: 200 }), visible: false };
      }
      freeDirty = false;
      settings.tilingMode = false;
    } else {
      // Always convert from what's on screen in Free mode (the stored Snap
      // tiles can be stale, e.g. after applying a layout saved in Free mode),
      // adjusting widgets only as much as Snap's no-gaps rule needs
      const visibleItems = WORKSPACE_IDS.filter((id) => settings.freeLayout[id]?.visible).map((id) => {
        const r = settings.freeLayout[id];
        return { id, x: r.x, y: r.y, w: r.w, h: r.h };
      });
      settings.dwindleTiles = visibleItems.length ? freeToSnapTiles(visibleItems, getStageWidth()) : {};
      if (hasTileOverlap(settings.dwindleTiles)) {
        settings.dwindleTiles = repairDwindleTiles(settings.dwindleTiles, getViewportStageHeight());
      }
      settings.tilingMode = true;
    }

    await saveSettings();
    renderLayout();
  });

  // =========================================================================
  // Customize Mode Controls & Appearance Inputs
  // =========================================================================
  function clearPeerHighlights() {
    stage.querySelectorAll('.widget-card.split-peer-highlight').forEach((c) => {
      c.classList.remove('split-peer-highlight');
    });
  }

  function hideSnapGuides() {
    snapGuideX.classList.add('hidden');
    snapGuideY.classList.add('hidden');
  }

  function setCustomizeMode(active) {
    if (active) ensureCustomizeControlsMounted();
    document.body.classList.toggle('customize-mode', active);
    btnCustomize.classList.toggle('active', active);
    banner.classList.toggle('hidden', !active);
    if (active) {
      renderLayout();
    } else {
      closePopover();
      clearPeerHighlights();
      hideSnapGuides();
    }
  }

  btnCustomize.addEventListener('click', () => {
    setCustomizeMode(!document.body.classList.contains('customize-mode'));
  });
  btnDone.addEventListener('click', () => setCustomizeMode(false));

  // =========================================================================
  // Saved Layouts (named snapshots of both modes + which widgets are visible)
  // =========================================================================
  const SAVED_LAYOUTS_KEY = 'auraSavedLayouts';

  async function getSavedLayouts() {
    const list = await Storage.get(SAVED_LAYOUTS_KEY, []);
    return Array.isArray(list) ? list : [];
  }

  function snapshotLayout(name) {
    return {
      id: `layout-${Date.now()}`,
      name,
      savedAt: Date.now(),
      tilingMode: Boolean(settings.tilingMode),
      dwindleTiles: cloneTiles(settings.dwindleTiles),
      freeLayout: JSON.parse(JSON.stringify(settings.freeLayout))
    };
  }

  function countVisible(layout) {
    return layout.tilingMode
      ? Object.keys(layout.dwindleTiles || {}).filter((id) => WORKSPACE_IDS.includes(id)).length
      : Object.entries(layout.freeLayout || {}).filter(([id, r]) => WORKSPACE_IDS.includes(id) && r?.visible).length;
  }

  async function renderSavedLayouts() {
    const list = await getSavedLayouts();
    if (!list.length) {
      layoutListEl.innerHTML = '<p class="layout-empty">No saved layouts yet. Arrange your widgets, give it a name and hit Save.</p>';
      return;
    }
    layoutListEl.innerHTML = list
      .map((l) => {
        const when = new Date(l.savedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        return `
          <div class="layout-item" data-layout-id="${escapeHtml(l.id)}">
            <div class="layout-info">
              <span class="layout-name" title="${escapeHtml(l.name)}">${escapeHtml(l.name)}</span>
              <span class="layout-meta">${l.tilingMode ? 'Snap' : 'Free'} · ${countVisible(l)} widgets · ${escapeHtml(when)}</span>
            </div>
            <div class="layout-actions">
              <button type="button" class="btn-accent-sm" data-layout-action="apply">Apply</button>
              <button type="button" class="pill-btn" data-layout-action="update" title="Overwrite with the current layout">Update</button>
              <button type="button" class="pill-btn layout-del" data-layout-action="delete" title="Delete" aria-label="Delete ${escapeHtml(l.name)}">✕</button>
            </div>
          </div>`;
      })
      .join('');
  }

  // Load a snapshot. Widgets the snapshot doesn't know about (added later) stay hidden.
  async function applyLayout(layout) {
    const stageH = getViewportStageHeight();
    const tiles = {};
    for (const [id, r] of Object.entries(layout.dwindleTiles || {})) {
      if (WORKSPACE_IDS.includes(id) && r) tiles[id] = { x: r.x, y: r.y, w: r.w, h: r.h };
    }
    const free = createDefaultFreeLayout(stageH);
    for (const id of WORKSPACE_IDS) {
      const r = layout.freeLayout?.[id];
      free[id] = r ? { x: r.x, y: r.y, w: r.w, h: r.h, visible: r.visible !== false } : { ...free[id], visible: false };
    }
    settings.tilingMode = Boolean(layout.tilingMode);
    settings.dwindleTiles = hasTileOverlap(tiles) ? repairDwindleTiles(tiles, stageH) : tiles;
    settings.freeLayout = free;
    freeDirty = false;
    await saveSettings();
    renderLayout();
  }

  layoutSaveForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = layoutNameInput.value.trim();
    if (!name) return;
    const list = await getSavedLayouts();
    const existing = list.findIndex((l) => l.name.toLowerCase() === name.toLowerCase());
    const snap = snapshotLayout(name);
    if (existing >= 0) {
      snap.id = list[existing].id;
      list[existing] = snap;
    } else {
      list.unshift(snap);
    }
    await Storage.set(SAVED_LAYOUTS_KEY, list);
    layoutNameInput.value = '';
    renderSavedLayouts();
  });

  layoutListEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-layout-action]');
    if (!btn) return;
    // The list re-renders below; keep the outside-click handler from closing the popover
    e.stopPropagation();
    const id = btn.closest('.layout-item')?.dataset.layoutId;
    const list = await getSavedLayouts();
    const idx = list.findIndex((l) => l.id === id);
    if (idx < 0) return;

    const action = btn.dataset.layoutAction;
    if (action === 'apply') {
      await applyLayout(list[idx]);
      btn.textContent = 'Applied ✓';
      return;
    }
    if (action === 'update') {
      const snap = snapshotLayout(list[idx].name);
      snap.id = list[idx].id;
      list[idx] = snap;
    } else if (action === 'delete') {
      if (!window.confirm(`Delete the layout "${list[idx].name}"?`)) return;
      list.splice(idx, 1);
    }
    await Storage.set(SAVED_LAYOUTS_KEY, list);
    renderSavedLayouts();
  });

  // Presets: ready-made arrangements, built for the current screen width
  function renderPresets() {
    presetListEl.innerHTML = LAYOUT_PRESETS.map((p) => {
      const count = presetWidgetCount(p);
      return `
        <div class="layout-item" data-preset-id="${escapeHtml(p.id)}">
          <div class="layout-info">
            <span class="layout-name">${escapeHtml(p.name)}${p === DEFAULT_PRESET ? ' <em class="layout-badge">Default</em>' : ''}</span>
            <span class="layout-meta">${escapeHtml(p.description)}${p.tiles ? '' : ` · ${count} widgets`}</span>
          </div>
          <div class="layout-actions">
            <button type="button" class="btn-accent-sm" data-preset-action="apply">Apply</button>
          </div>
        </div>`;
    }).join('');
  }
  renderPresets();

  presetListEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-preset-action="apply"]');
    if (!btn) return;
    e.stopPropagation();
    const preset = LAYOUT_PRESETS.find((p) => p.id === btn.closest('.layout-item')?.dataset.presetId);
    if (!preset) return;
    if (!window.confirm(`Replace your current layout with the "${preset.name}" preset? Save it first if you want to keep it.`)) return;
    const layout = presetLayout(preset, getStageWidth());
    // Hand-made presets open in the mode they were designed in; the others keep
    // the current mode. Widgets a preset leaves out stay hidden.
    await applyLayout({ ...layout, tilingMode: layout.tilingMode ?? settings.tilingMode });
    btn.textContent = 'Applied ✓';
    setTimeout(() => { btn.textContent = 'Apply'; }, 1500);
  });

  accentPicker.addEventListener('input', async () => {
    settings.customAccent = accentPicker.value;
    await saveSettings();
    applyTheme();
  });
  btnAccentReset.addEventListener('click', async () => {
    settings.customAccent = '';
    await saveSettings();
    applyTheme();
  });

  // Load saved wallpaper & transparently migrate legacy string data URLs to compact Blobs
  MediaDB.get('customWallpaper').then(async (stored) => {
    if (!stored) return;
    if (typeof stored === 'string' && stored.startsWith('data:')) {
      const compact = await compressImageToBlob(stored, 1920, 0.82);
      if (compact instanceof Blob) {
        await MediaDB.set('customWallpaper', compact);
        setWallpaperSource(compact);
        return;
      }
    }
    setWallpaperSource(stored);
  });

  wpInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    wpInput.value = '';
    if (!file) return;
    const compact = await compressImageToBlob(file, 1920, 0.82);
    if (!compact) return;
    await MediaDB.set('customWallpaper', compact);
    setWallpaperSource(compact);
  });

  btnWpClear.addEventListener('click', async () => {
    await MediaDB.remove('customWallpaper');
    setWallpaperSource(null);
  });

  sliderBlur.addEventListener('input', async () => {
    settings.wpBlur = Number(sliderBlur.value);
    await saveSettings();
    applyTheme();
  });

  sliderOpacity.addEventListener('input', async () => {
    settings.cardOpacity = Number(sliderOpacity.value);
    await saveSettings();
    applyTheme();
  });

  chkPinBm.checked = Boolean(settings.pinNewBookmarksFirst);
  chkPinBm.addEventListener('change', async () => {
    settings.pinNewBookmarksFirst = chkPinBm.checked;
    await saveSettings();
  });

  // =========================================================================
  // Delegated Edge/Corner Resizing & Widget Drag-Swap / Split
  // =========================================================================
  function parseResizeEdges(mode) {
    const hEdge =
      mode === 'left' || mode === 'corner-tl' || mode === 'corner-bl'
        ? 'left'
        : mode === 'right' || mode === 'corner-tr' || mode === 'corner-br' || mode === 'corner'
          ? 'right'
          : null;
    const vEdge =
      mode === 'top' || mode === 'corner-tl' || mode === 'corner-tr'
        ? 'top'
        : mode === 'bottom' || mode === 'corner-bl' || mode === 'corner-br' || mode === 'corner'
          ? 'bottom'
          : null;
    return { hEdge, vEdge };
  }

  function highlightPeersForEdge(id, mode) {
    clearPeerHighlights();
    if (!document.body.classList.contains('customize-mode') || !settings.tilingMode) return;
    const { hEdge, vEdge } = parseResizeEdges(mode);
    const affected = new Set();
    for (const edge of [hEdge, vEdge]) {
      if (!edge) continue;
      const seg = findClosedBoundarySegment(settings.dwindleTiles, id, edge);
      if (seg) {
        for (const t of seg.sideA) affected.add(t.id);
        for (const t of seg.sideB) affected.add(t.id);
      }
    }
    affected.forEach((lid) => cardById.get(lid)?.classList.add('split-peer-highlight'));
  }

  function attachWindowDrag(card, onMove, onFinish) {
    const cleanup = async () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      isInteracting = false;
      document.body.classList.remove('is-dragging-layout');
      card.classList.remove('resizing', 'dragging', 'free-moving', 'free-blocked', 'free-swapping');
      clearPeerHighlights();
      hideSnapGuides();
      dropPreviewEl.classList.add('hidden');
      if (onFinish) await onFinish();
      else await saveSettings();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
  }

  stage.addEventListener('pointerover', (e) => {
    if (isInteracting || !document.body.classList.contains('customize-mode')) return;
    const handle = e.target.closest('.resize-edge, .resize-corner');
    if (!handle) return;
    const card = handle.closest('.widget-card');
    if (card) highlightPeersForEdge(card.dataset.widgetId, handle.dataset.resize);
  });

  stage.addEventListener('pointerout', (e) => {
    if (isInteracting) return;
    const handle = e.target.closest('.resize-edge, .resize-corner');
    if (handle) clearPeerHighlights();
  });

  stage.addEventListener('click', async (e) => {
    const hideBtn = e.target.closest('.ctrl-hide-btn');
    if (!hideBtn) return;
    e.stopPropagation();
    const card = hideBtn.closest('.widget-card');
    if (card) await setWidgetVisible(card.dataset.widgetId, false);
  });

  // Free Canvas magnetic edges: stage edges + every visible widget's edges
  function freeSnapTargets(selfId) {
    const xs = [0, 1];
    const ys = [0];
    for (const oid of WORKSPACE_IDS) {
      const o = settings.freeLayout[oid];
      if (oid === selfId || !o?.visible) continue;
      xs.push(o.x, o.x + o.w);
      ys.push(o.y, o.y + o.h);
    }
    return { xs, ys };
  }

  // Snap a single edge to the nearest target within FREE_SNAP_PX and show its guide
  function snapEdge(value, targets, scale, axis) {
    let best = null;
    let bestDist = FREE_SNAP_PX;
    for (const t of targets) {
      const dist = Math.abs(value - t) * scale;
      if (dist <= bestDist) {
        best = t;
        bestDist = dist;
      }
    }
    if (best === null) return value;
    if (axis === 'x') {
      snapGuideX.style.left = `${(best * 100).toFixed(4)}%`;
      snapGuideX.classList.remove('hidden');
    } else {
      snapGuideY.style.top = `${Math.round(best)}px`;
      snapGuideY.classList.remove('hidden');
    }
    return best;
  }

  stage.addEventListener('pointerdown', (e) => {
    if (!document.body.classList.contains('customize-mode')) return;

    const resizeHandle = e.target.closest('.resize-edge, .resize-corner');
    if (resizeHandle) {
      e.preventDefault();
      e.stopPropagation();
      const card = resizeHandle.closest('.widget-card');
      const id = card.dataset.widgetId;
      const mode = resizeHandle.dataset.resize;

      isInteracting = true;
      document.body.classList.add('is-dragging-layout');
      card.classList.add('resizing');
      highlightPeersForEdge(id, mode);

      const stageRect = stage.getBoundingClientRect();
      const { hEdge, vEdge } = parseResizeEdges(mode);

      if (settings.tilingMode) {
        const snapshot = cloneTiles(settings.dwindleTiles);
        const origRect = snapshot[id];
        if (!origRect) {
          isInteracting = false;
          document.body.classList.remove('is-dragging-layout');
          card.classList.remove('resizing');
          return;
        }
        const baseStageH = getViewportStageHeight();
        const origY = vEdge === 'top' ? origRect.y : vEdge === 'bottom' ? origRect.y + origRect.h : 0;
        const startPageY = e.clientY + window.scrollY;

        attachWindowDrag(card, (ev) => {
          hideSnapGuides();
          if (vEdge && ev.clientY > window.innerHeight - 36) window.scrollBy(0, 14);
          else if (vEdge && ev.clientY < 36) window.scrollBy(0, -14);

          const desiredX = (ev.clientX - stageRect.left) / stageRect.width;
          const desiredY = Math.round(origY + (ev.clientY + window.scrollY - startPageY));
          const res = applyCornerOrEdgeResize(snapshot, id, hEdge, vEdge, desiredX, desiredY, baseStageH, stageRect.width);
          settings.dwindleTiles = res.tiles;

          clearPeerHighlights();
          for (const seg of [res.hSeg, res.vSeg]) {
            if (!seg) continue;
            for (const t of seg.sideA) cardById.get(t.id)?.classList.add('split-peer-highlight');
            for (const t of seg.sideB) cardById.get(t.id)?.classList.add('split-peer-highlight');
          }

          if (res.snapX !== null) {
            snapGuideX.style.left = `${(res.snapX * 100).toFixed(4)}%`;
            snapGuideX.classList.remove('hidden');
          }
          if (res.snapY !== null) {
            snapGuideY.style.top = `${Math.round(res.snapY)}px`;
            snapGuideY.classList.remove('hidden');
          }

          renderLayout();
        });
        return;
      }

      // Free Canvas resize: continuous pixels, blocked by neighbours, magnetic edges
      const startCfg = { ...settings.freeLayout[id] };
      const stageW = stageRect.width || 1200;
      const minW = Math.min(1, FREE_MIN_W_PX / stageW);
      const minH = FREE_MIN_H_PX;
      const epsX = 1 / stageW;
      const startX = e.clientX;
      const startPageY = e.clientY + window.scrollY;
      const others = WORKSPACE_IDS.filter((oid) => oid !== id && settings.freeLayout[oid]?.visible).map(
        (oid) => settings.freeLayout[oid]
      );
      const targets = freeSnapTargets(id);
      const startRight = startCfg.x + startCfg.w;
      const startBottom = startCfg.y + startCfg.h;
      const overlapsY = (o, top, h) => o.y < top + h - 1 && o.y + o.h > top + 1;
      const overlapsX = (o, left, w) => o.x < left + w - epsX && o.x + o.w > left + epsX;

      attachWindowDrag(card, (ev) => {
        hideSnapGuides();
        if (vEdge && ev.clientY > window.innerHeight - 36) window.scrollBy(0, 14);
        else if (vEdge && ev.clientY < 36) window.scrollBy(0, -14);

        const dx = (ev.clientX - startX) / stageW;
        const dy = ev.clientY + window.scrollY - startPageY;

        let nx = startCfg.x;
        let nw = startCfg.w;
        let ny = startCfg.y;
        let nh = startCfg.h;

        if (hEdge === 'right') {
          let right = snapEdge(startRight + dx, targets.xs, stageW, 'x');
          let maxRight = 1;
          for (const o of others) {
            if (overlapsY(o, ny, nh) && o.x >= startRight - epsX) maxRight = Math.min(maxRight, o.x);
          }
          right = clamp(right, startCfg.x + minW, Math.max(startCfg.x + minW, maxRight));
          nw = right - startCfg.x;
        } else if (hEdge === 'left') {
          let left = snapEdge(startCfg.x + dx, targets.xs, stageW, 'x');
          let minLeft = 0;
          for (const o of others) {
            if (overlapsY(o, ny, nh) && o.x + o.w <= startCfg.x + epsX) minLeft = Math.max(minLeft, o.x + o.w);
          }
          left = clamp(left, Math.min(minLeft, startRight - minW), startRight - minW);
          nx = left;
          nw = startRight - left;
        }

        if (vEdge === 'bottom') {
          let bottom = snapEdge(startBottom + dy, targets.ys, 1, 'y');
          let maxBottom = Infinity;
          for (const o of others) {
            if (overlapsX(o, nx, nw) && o.y >= startBottom - 1) maxBottom = Math.min(maxBottom, o.y);
          }
          bottom = clamp(bottom, startCfg.y + minH, Math.max(startCfg.y + minH, maxBottom));
          nh = bottom - startCfg.y;
        } else if (vEdge === 'top') {
          let top = snapEdge(startCfg.y + dy, targets.ys, 1, 'y');
          let minTop = 0;
          for (const o of others) {
            if (overlapsX(o, nx, nw) && o.y + o.h <= startCfg.y + 1) minTop = Math.max(minTop, o.y + o.h);
          }
          top = clamp(top, Math.min(minTop, startBottom - minH), startBottom - minH);
          ny = top;
          nh = startBottom - top;
        }

        settings.freeLayout[id].x = nx;
        settings.freeLayout[id].y = Math.round(ny);
        settings.freeLayout[id].w = nw;
        settings.freeLayout[id].h = Math.round(nh);
        freeDirty = true;
        renderLayout();
      });
      return;
    }

    const dragHandle = e.target.closest('.drag-handle');
    if (!dragHandle) return;
    e.preventDefault();
    e.stopPropagation();

    const card = dragHandle.closest('.widget-card');
    const id = card.dataset.widgetId;

    isInteracting = true;
    document.body.classList.add('is-dragging-layout');
    // Tiling shows a drop preview; free mode moves the card itself under the pointer
    card.classList.add(settings.tilingMode ? 'dragging' : 'free-moving');
    const freeTargets = settings.tilingMode ? null : freeSnapTargets(id);
    const freeStart = settings.tilingMode ? null : { ...settings.freeLayout[id] };
    let freeLastValid = freeStart ? { x: freeStart.x, y: freeStart.y } : null;

    const cardRect = card.getBoundingClientRect();
    const offsetX = e.clientX - cardRect.left;
    const offsetY = e.clientY - cardRect.top;
    let pendingDrop = null;

    const onMove = (ev) => {
      const curStageRect = stage.getBoundingClientRect();
      if (ev.clientY > window.innerHeight - 36) window.scrollBy(0, 14);
      else if (ev.clientY < 36) window.scrollBy(0, -14);

      if (settings.tilingMode) {
        let targetId = null;
        let targetRect = null;
        for (const oid of WORKSPACE_IDS) {
          if (oid === id || !settings.dwindleTiles[oid]) continue;
          const r = settings.dwindleTiles[oid];
          const pxL = curStageRect.left + r.x * curStageRect.width;
          const pxT = curStageRect.top + r.y;
          const pxW = r.w * curStageRect.width;
          const pxH = r.h;
          if (ev.clientX >= pxL && ev.clientX <= pxL + pxW && ev.clientY >= pxT && ev.clientY <= pxT + pxH) {
            targetId = oid;
            targetRect = { r, pxL, pxT, pxW, pxH };
            break;
          }
        }

        if (!targetId) {
          pendingDrop = null;
          dropPreviewEl.classList.add('hidden');
          return;
        }

        const rx = (ev.clientX - targetRect.pxL) / targetRect.pxW;
        const ry = (ev.clientY - targetRect.pxT) / targetRect.pxH;
        let action = 'swap';
        if (rx < 0.22 || rx > 0.78 || ry < 0.22 || ry > 0.78) {
          action = [
            ['left', rx],
            ['right', 1 - rx],
            ['top', ry],
            ['bottom', 1 - ry]
          ].sort((a, b) => a[1] - b[1])[0][0];
        }

        pendingDrop = { mode: 'dwindle', targetId, action };
        const tr = targetRect.r;
        let px = tr.x;
        let py = tr.y;
        let pw = tr.w;
        let ph = tr.h;
        let label = `Swap with ${WIDGET_LABELS[targetId] || targetId}`;

        if (action === 'left') {
          pw = tr.w * 0.5;
          label = 'Split Left';
        } else if (action === 'right') {
          px = tr.x + tr.w * 0.5;
          pw = tr.w * 0.5;
          label = 'Split Right';
        } else if (action === 'top') {
          ph = tr.h * 0.5;
          label = 'Split Top';
        } else if (action === 'bottom') {
          py = tr.y + tr.h * 0.5;
          ph = tr.h * 0.5;
          label = 'Split Bottom';
        }

        dropPreviewEl.classList.remove('hidden', 'blocked');
        dropPreviewEl.style.left = `calc(${(px * 100).toFixed(3)}% + 5px)`;
        dropPreviewEl.style.top = `${Math.round(py) + 5}px`;
        dropPreviewEl.style.width = `calc(${(pw * 100).toFixed(3)}% - 10px)`;
        dropPreviewEl.style.height = `${Math.round(ph) - 10}px`;
        dropPreviewEl.textContent = label;
      } else {
        // Free Canvas: the card follows the pointer pixel-for-pixel.
        const stageW = curStageRect.width || 1200;
        const selfCfg = settings.freeLayout[id];
        hideSnapGuides();

        // Holding the pointer over the middle of another widget offers a swap
        let swapId = null;
        for (const oid of WORKSPACE_IDS) {
          if (oid === id || !settings.freeLayout[oid]?.visible) continue;
          const o = settings.freeLayout[oid];
          const oL = curStageRect.left + o.x * stageW;
          const oT = curStageRect.top + o.y;
          const oW = o.w * stageW;
          const rx = (ev.clientX - oL) / oW;
          const ry = (ev.clientY - oT) / o.h;
          if (rx > 0.25 && rx < 0.75 && ry > 0.25 && ry < 0.75) {
            swapId = oid;
            break;
          }
        }
        card.classList.toggle('free-swapping', Boolean(swapId));
        if (swapId) {
          const o = settings.freeLayout[swapId];
          pendingDrop = { mode: 'free-swap', targetId: swapId };
          dropPreviewEl.classList.remove('hidden', 'blocked');
          dropPreviewEl.style.left = `calc(${(o.x * 100).toFixed(3)}% + 5px)`;
          dropPreviewEl.style.top = `${Math.round(o.y) + 5}px`;
          dropPreviewEl.style.width = `calc(${(o.w * 100).toFixed(3)}% - 10px)`;
          dropPreviewEl.style.height = `${Math.round(o.h) - 10}px`;
          dropPreviewEl.textContent = `Swap with ${WIDGET_LABELS[swapId] || swapId}`;
          return;
        }
        dropPreviewEl.classList.add('hidden');
        pendingDrop = { mode: 'free-move' };

        // Desired position (card's left/top include half the gap)
        let nx = (ev.clientX - curStageRect.left - offsetX - TILE_GAP / 2) / stageW;
        let ny = ev.clientY - curStageRect.top - offsetY - TILE_GAP / 2;
        nx = clamp(nx, 0, 1 - selfCfg.w);
        ny = Math.max(0, ny);

        // Magnetic edges: snap whichever edge (left/right, top/bottom) is closest
        const snappedL = snapEdge(nx, freeTargets.xs, stageW, 'x');
        if (snappedL !== nx) nx = snappedL;
        else nx = snapEdge(nx + selfCfg.w, freeTargets.xs, stageW, 'x') - selfCfg.w;
        const snappedT = snapEdge(ny, freeTargets.ys, 1, 'y');
        if (snappedT !== ny) ny = snappedT;
        else ny = snapEdge(ny + selfCfg.h, freeTargets.ys, 1, 'y') - selfCfg.h;
        nx = clamp(nx, 0, 1 - selfCfg.w);
        ny = Math.max(0, ny);

        // The card floats over others while dragging (so it can cross the layout);
        // it's tinted red while overlapping and only lands on a non-overlapping spot.
        selfCfg.x = nx;
        selfCfg.y = Math.round(ny);
        const overlapping = hasAnyCollision(selfCfg, id, settings.freeLayout, stageW);
        if (!overlapping) freeLastValid = { x: selfCfg.x, y: selfCfg.y };
        card.classList.toggle('free-blocked', overlapping);
        freeDirty = true;
        renderLayout();
      }
    };

    attachWindowDrag(card, onMove, async () => {
      if (!settings.tilingMode && freeStart && pendingDrop?.mode !== 'free-swap') {
        // Dropped on top of another widget → return to the last free spot it passed
        const self = settings.freeLayout[id];
        const stageW = stage.getBoundingClientRect().width || 1200;
        if (hasAnyCollision(self, id, settings.freeLayout, stageW)) {
          self.x = freeLastValid.x;
          self.y = freeLastValid.y;
        }
        await saveSettings();
        renderLayout();
        return;
      }
      if (!pendingDrop) return;
      if (pendingDrop.mode === 'dwindle') {
        if (pendingDrop.action === 'swap') {
          const tmp = { ...settings.dwindleTiles[id] };
          settings.dwindleTiles[id] = { ...settings.dwindleTiles[pendingDrop.targetId] };
          settings.dwindleTiles[pendingDrop.targetId] = tmp;
        } else {
          const filled = removeTileAndFill(settings.dwindleTiles, id);
          const split = splitTileWith(filled, pendingDrop.targetId, id, pendingDrop.action);
          settings.dwindleTiles = hasTileOverlap(split) ? repairDwindleTiles(split, getViewportStageHeight()) : split;
        }
      } else if (pendingDrop.mode === 'free-move') {
        // Already applied live during the drag
      } else if (pendingDrop.mode === 'free-swap') {
        // Swap with the rect the card started from (not where it was dragged to)
        const a = freeStart;
        const b = settings.freeLayout[pendingDrop.targetId];
        settings.freeLayout[id] = { x: b.x, y: b.y, w: b.w, h: b.h, visible: true };
        settings.freeLayout[pendingDrop.targetId] = { x: a.x, y: a.y, w: a.w, h: a.h, visible: true };
        freeDirty = true;
      }
      await saveSettings();
      renderLayout();
    });
  });

  let lastStageW = 0;
  const stageRo = new ResizeObserver((entries) => {
    if (isInteracting) return;
    const cr = entries[0]?.contentRect;
    if (!cr || Math.abs(cr.width - lastStageW) < 2) return;
    lastStageW = cr.width;
    requestAnimationFrame(() => {
      if (!isInteracting) renderLayout();
    });
  });
  stageRo.observe(stage);

  applyTheme();
  renderLayout();
}
