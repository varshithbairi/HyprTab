// Pure Hyprland Aligned-Segment Tiling Engine & BSP Fallback Helpers
// Completely DOM-independent for deterministic verification and clean separation.

export const WORKSPACE_IDS = [
  'bookmarks',
  'search',
  'clock',
  'analog',
  'telemetry',
  'photo',
  'quicklinks',
  'weather',
  'calendar',
  'countdown',
  'worldmap',
  'worldclock',
  'yearprogress',
  'moon',
  'battery',
  'activity',
  'notes',
  'todos',
  'dailies'
];

export const WIDGET_LABELS = {
  bookmarks: 'Bookmarks',
  search: 'Search Bar',
  clock: 'Clock',
  analog: 'Analog Clock',
  telemetry: 'System',
  photo: 'Photo Frame',
  quicklinks: 'Quick Links',
  weather: 'Weather',
  calendar: 'Calendar',
  countdown: 'Countdown',
  worldmap: 'Day & Night',
  worldclock: 'World Clock',
  yearprogress: 'Year Progress',
  moon: 'Moon Phase',
  battery: 'Battery & Network',
  activity: 'Browser Activity',
  notes: 'Notes',
  todos: 'To-Do List',
  dailies: 'Daily Rituals'
};

// Free Canvas minimums in pixels. Free mode has no grid: widgets can sit and be
// sized anywhere, so the only limits are small sizes every widget can adapt to.
export const FREE_MIN_W_PX = 110;
export const FREE_MIN_H_PX = 60;
export const FREE_SNAP_PX = 8;
// Units of freeLayout: x/w are fractions of stage width, y/h are pixels
// (identical to dwindle tiles). Version 1 used a 24-column / 16px-row grid.
export const FREE_UNITS_VERSION = 2;

// Hyprland Tiling minimums (normalized fraction of stage width, pixel height)
export const TILE_LIMITS = {
  bookmarks: { minW: 0.14, minH: 80 },
  clock: { minW: 0.08, minH: 64 },
  telemetry: { minW: 0.09, minH: 64 },
  photo: { minW: 0.12, minH: 96 },
  quicklinks: { minW: 0.10, minH: 96 },
  search: { minW: 0.18, minH: 64 },
  analog: { minW: 0.09, minH: 96 },
  weather: { minW: 0.12, minH: 90 },
  calendar: { minW: 0.12, minH: 110 },
  countdown: { minW: 0.12, minH: 96 },
  worldmap: { minW: 0.12, minH: 80 },
  worldclock: { minW: 0.08, minH: 70 },
  yearprogress: { minW: 0.07, minH: 70 },
  moon: { minW: 0.07, minH: 70 },
  battery: { minW: 0.07, minH: 64 },
  activity: { minW: 0.20, minH: 160 },
  notes: { minW: 0.12, minH: 128 },
  todos: { minW: 0.12, minH: 140 },
  dailies: { minW: 0.1, minH: 90 }
};

export const LAYOUT_VERSION = 11;
export const TILE_GAP = 10;
export const MIN_TILE_W = 0.12;
export const MIN_TILE_PX_H = 80;
export const MAX_EXTEND_PX = 4000;
export const SNAP_THRESHOLD_PX = 12;
export const EPS_X = 0.004;
export const EPS_Y = 4;

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

// Default layout with every widget, sized to the viewport height:
//   ┌──────────── bookmarks ────────────┬────── search ──────┐
//   ├ clock ┬analog┬─ weather ─┬calendar┬──── telemetry ─────┤
//   ├ activity ─┬─ notes ─┬─ todos ─┬──── quick links ──────┤
//   │           │         │         ├─ photo ─┬─ countdown ─┤
//   └───────────┴─────────┴─────────┴─────────┴─────────────┘
// Layout presets. Each is a stack of rows; a row has a fixed pixel height and
// widgets sharing its width. Sizes are chosen so every widget shows all of its
// information (no compact tiers) — presets don't squeeze into one screen, the
// page simply scrolls. Widgets a preset leaves out stay hidden.
export const LAYOUT_PRESETS = [
  // Exact layouts designed by hand (positions as saved; x/w = fraction of
  // width, y/h = px). `mode` is the mode they were designed in.
  {
    id: 'everything',
    name: 'Everything 1',
    description: 'All widgets · Snap layout',
    mode: 'snap',
    tiles: {
      bookmarks: { x: 0, y: 0, w: 0.4984831686638174, h: 95 },
      search: { x: 0.4984831686638174, y: 0, w: 0.3771373350748383, h: 95 },
      analog: { x: 0.8756205037386557, y: 0, w: 0.12437949626134426, h: 175 },
      clock: { x: 0, y: 95, w: 0.15237175694979757, h: 226 },
      weather: { x: 0.15237175694979757, y: 95, w: 0.3130170934624801, h: 226 },
      calendar: { x: 0.4653888504122777, y: 95, w: 0.15512961680409254, h: 226 },
      telemetry: { x: 0.6205184672163702, y: 95, w: 0.2551020365222855, h: 197 },
      battery: { x: 0.8756205037386557, y: 175, w: 0.12437949626134426, h: 117 },
      quicklinks: { x: 0.6205184672163702, y: 292, w: 0.3794815327836298, h: 152 },
      worldclock: { x: 0, y: 321, w: 0.2054605591449759, h: 168 },
      activity: { x: 0.2054605591449759, y: 321, w: 0.2930226095188415, h: 333 },
      yearprogress: { x: 0.4984831686638174, y: 321, w: 0.12203529855255281, h: 123 },
      todos: { x: 0.4984831686638174, y: 444, w: 0.25854936134015427, h: 331 },
      worldmap: { x: 0.7570325300039716, y: 444, w: 0.24296746999602833, h: 237 },
      moon: { x: 0, y: 489, w: 0.2054605591449759, h: 165 },
      notes: { x: 0, y: 654, w: 0.24, h: 366 },
      dailies: { x: 0.24, y: 654, w: 0.2584831686638174, h: 366 },
      countdown: { x: 0.7570325300039716, y: 681, w: 0.24296746999602833, h: 339 },
      photo: { x: 0.4984831686638174, y: 775, w: 0.25854936134015427, h: 245 }
    }
  },
  {
    id: 'everything-2',
    name: 'Everything 2',
    description: 'All widgets · Snap layout',
    mode: 'snap',
    isDefault: true,
    tiles: {
      bookmarks: { x: 0, y: 0, w: 0.64, h: 100 },
      search: { x: 0.64, y: 0, w: 0.36, h: 100 },
      clock: { x: 0, y: 100, w: 0.17, h: 262 },
      worldclock: { x: 0.17, y: 100, w: 0.19789852981191122, h: 262 },
      weather: { x: 0.36789852981191123, y: 100, w: 0.3000551184820122, h: 262 },
      calendar: { x: 0.6679536482939235, y: 100, w: 0.1720904801569678, h: 262 },
      analog: { x: 0.8400441284508913, y: 100, w: 0.1599558715491087, h: 262 },
      worldmap: { x: 0, y: 362, w: 0.42140099415259313, h: 369 },
      quicklinks: { x: 0.42140099415259313, y: 362, w: 0.43022617935161844, h: 168 },
      battery: { x: 0.8516271735042116, y: 362, w: 0.14837282649578842, h: 168 },
      telemetry: { x: 0.42140099415259313, y: 530, w: 0.32859900584740687, h: 201 },
      moon: { x: 0.75, y: 530, w: 0.25, h: 201 },
      activity: { x: 0, y: 731, w: 0.43, h: 396 },
      notes: { x: 0.43, y: 731, w: 0.32, h: 396 },
      todos: { x: 0.75, y: 731, w: 0.25000000000000006, h: 396 },
      countdown: { x: 0, y: 1127, w: 0.33, h: 401 },
      dailies: { x: 0.33, y: 1127, w: 0.2894153401072929, h: 401 },
      yearprogress: { x: 0.6194153401072929, y: 1127, w: 0.38058465989270707, h: 113 },
      photo: { x: 0.6194153401072929, y: 1240, w: 0.38058465989270707, h: 288 }
    }
  },
  {
    id: 'essentials',
    name: 'Essentials',
    description: 'Clock, weather, calendar, links, notes, to-dos and daily rituals',
    rows: [
      { h: 96, tiles: [['bookmarks', 0.64], ['search', 0.36]] },
      { h: 250, tiles: [['clock', 0.22], ['weather', 0.3], ['calendar', 0.2], ['quicklinks', 0.28]] },
      { h: 360, tiles: [['notes', 0.4], ['todos', 0.3], ['dailies', 0.3]] }
    ]
  },
  {
    id: 'focus',
    name: 'Focus',
    description: 'Countdown, year progress, to-dos, rituals and notes for study',
    rows: [
      { h: 96, tiles: [['bookmarks', 0.6], ['search', 0.4]] },
      { h: 250, tiles: [['clock', 0.22], ['countdown', 0.26], ['calendar', 0.2], ['yearprogress', 0.32]] },
      { h: 380, tiles: [['todos', 0.26], ['dailies', 0.26], ['notes', 0.3], ['quicklinks', 0.18]] }
    ]
  },
  {
    id: 'dashboard',
    name: 'Dashboard',
    description: 'System, battery, world map, clocks and activity',
    rows: [
      { h: 96, tiles: [['bookmarks', 0.64], ['search', 0.36]] },
      { h: 250, tiles: [['analog', 0.13], ['clock', 0.16], ['weather', 0.28], ['telemetry', 0.23], ['battery', 0.2]] },
      { h: 320, tiles: [['worldmap', 0.42], ['worldclock', 0.19], ['moon', 0.17], ['activity', 0.22]] }
    ]
  }
];

// Card size (px) at which each widget shows all of its information
// (measured from each widget's size tiers). Presets never go below these.
export const WIDGET_FULL_SIZE = {
  bookmarks: [300, 88], search: [300, 88], clock: [230, 200], analog: [170, 200], weather: [362, 236],
  calendar: [230, 240], telemetry: [300, 200], worldclock: [240, 220], quicklinks: [300, 180],
  photo: [260, 240], countdown: [280, 230], worldmap: [350, 240], yearprogress: [220, 170],
  moon: [260, 150], battery: [210, 150], activity: [300, 300], notes: [280, 280], todos: [260, 280],
  dailies: [300, 300]
};
const PRESET_GAP = TILE_GAP; // gap between cards

// Snap tiles for a preset at a given stage width (x/w = fraction, y/h = px).
// Each row gives every widget at least its full-info width and shares the
// rest by the preset's proportions; a row that can't fit wraps onto another
// row instead of squeezing widgets.
export function buildPresetTiles(preset, stageW = 1392) {
  const W = Math.max(600, stageW);
  const needW = (id) => (WIDGET_FULL_SIZE[id]?.[0] ?? 200) + PRESET_GAP;
  const needH = (id) => (WIDGET_FULL_SIZE[id]?.[1] ?? 150) + PRESET_GAP;

  // Split a row that doesn't fit into the fewest balanced rows (5 widgets
  // become 3 + 2, never 4 + 1), so no widget ends up stretched alone
  const fits = (list) => list.reduce((sum, [id]) => sum + needW(id), 0) <= W;
  const rows = [];
  for (const row of preset.rows) {
    const n = row.tiles.length;
    for (let k = 1; k <= n; k++) {
      const size = Math.ceil(n / k);
      const chunks = [];
      for (let i = 0; i < n; i += size) chunks.push(row.tiles.slice(i, i + size));
      if (chunks.every(fits) || k === n) {
        for (const tilesInRow of chunks) rows.push({ h: row.h, tiles: tilesInRow });
        break;
      }
    }
  }

  const tiles = {};
  let y = 0;
  for (const row of rows) {
    // Water-fill: proportional widths, but never below a widget's full width
    const px = new Map();
    let free = row.tiles.slice();
    let room = W;
    for (let guard = 0; guard < row.tiles.length; guard++) {
      const weight = free.reduce((sum, [, w]) => sum + w, 0);
      const short = free.filter(([id, w]) => (w / weight) * room < needW(id));
      if (!short.length) break;
      for (const [id] of short) {
        px.set(id, needW(id));
        room -= needW(id);
      }
      free = free.filter((t) => !short.includes(t));
    }
    const weight = free.reduce((sum, [, w]) => sum + w, 0);
    for (const [id, w] of free) px.set(id, (w / weight) * room);

    const h = Math.max(row.h, ...row.tiles.map(([id]) => needH(id)));
    let x = 0;
    row.tiles.forEach(([id], i) => {
      // Last tile takes the remainder so rounding never leaves a sliver
      const frac = i === row.tiles.length - 1 ? 1 - x : px.get(id) / W;
      tiles[id] = { x, y, w: frac, h };
      x += frac;
    });
    y += h;
  }
  return tiles;
}

export const DEFAULT_PRESET = LAYOUT_PRESETS.find((p) => p.isDefault) || LAYOUT_PRESETS[0];

export function presetWidgetCount(preset) {
  return preset.tiles ? Object.keys(preset.tiles).length : preset.rows.reduce((n, r) => n + r.tiles.length, 0);
}

// Everything needed to apply a preset: Snap tiles, Free positions, and the
// mode it was designed in (null = keep the current mode)
export function presetLayout(preset, stageW = 1392) {
  if (!preset.tiles) {
    const tiles = buildPresetTiles(preset, stageW);
    const free = {};
    for (const [id, r] of Object.entries(tiles)) free[id] = { ...r, visible: true };
    return { tilingMode: null, dwindleTiles: tiles, freeLayout: free };
  }
  const free = {};
  for (const [id, r] of Object.entries(preset.tiles)) free[id] = { x: r.x, y: r.y, w: r.w, h: r.h, visible: true };
  const dwindleTiles =
    preset.mode === 'free'
      ? freeToSnapTiles(Object.entries(preset.tiles).map(([id, r]) => ({ id, ...r })), stageW)
      : cloneTiles(preset.tiles);
  return { tilingMode: preset.mode !== 'free', dwindleTiles, freeLayout: free };
}

// The default layout is the default preset
export function createDefaultDwindleTiles(_stageH, stageW) {
  return presetLayout(DEFAULT_PRESET, stageW).dwindleTiles;
}

// Free Canvas starts from the same arrangement (same units), all visible
export function createDefaultFreeLayout(stageH = 650, stageW) {
  const out = {};
  for (const [id, r] of Object.entries(createDefaultDwindleTiles(stageH, stageW))) {
    out[id] = { ...r, visible: true };
  }
  return out;
}

// Convert a version-1 grid freeLayout (24 cols × 16px rows) to fraction/px units
export function migrateFreeLayoutV1(layout) {
  const out = {};
  for (const [id, r] of Object.entries(layout || {})) {
    if (!r) continue;
    out[id] = { x: r.x / 24, y: r.y * 16, w: r.w / 24, h: r.h * 16, visible: r.visible !== false };
  }
  return out;
}

export function cloneTiles(tiles) {
  const out = {};
  for (const [id, r] of Object.entries(tiles || {})) {
    if (r) out[id] = { x: r.x, y: r.y, w: r.w, h: r.h };
  }
  return out;
}

export function hasTileOverlap(tilesMap, epsX = 0.0005, epsY = 0.5) {
  const entries = Object.entries(tilesMap || {}).filter(([, r]) => r && r.w > 0 && r.h > 0);
  for (let i = 0; i < entries.length; i++) {
    const [, a] = entries[i];
    for (let j = i + 1; j < entries.length; j++) {
      const [, b] = entries[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox > epsX && oy > epsY) return true;
    }
  }
  return false;
}

export function findClosedBoundarySegment(tilesMap, selfId, edge) {
  const self = tilesMap[selfId];
  if (!self) return null;

  const isHorizontalBoundary = edge === 'top' || edge === 'bottom';
  const entries = Object.entries(tilesMap).map(([id, r]) => ({ id, ...r }));

  if (isHorizontalBoundary) {
    const coord = edge === 'top' ? self.y : self.y + self.h;
    if (coord <= EPS_Y) return null;

    let spanStart = self.x;
    let spanEnd = self.x + self.w;
    const topAll = entries.filter((t) => Math.abs(t.y + t.h - coord) <= EPS_Y);
    const botAll = entries.filter((t) => Math.abs(t.y - coord) <= EPS_Y);

    const overlappingBot = botAll.filter((t) => t.x < spanEnd - EPS_X && t.x + t.w > spanStart + EPS_X);
    if (edge === 'bottom' && overlappingBot.length === 0) {
      const minCoord = self.y + (TILE_LIMITS[selfId]?.minH ?? MIN_TILE_PX_H);
      let maxCoord = MAX_EXTEND_PX;
      for (const other of entries) {
        if (other.id === selfId) continue;
        if (other.x < spanEnd - EPS_X && other.x + other.w > spanStart + EPS_X) {
          if (other.y >= coord - EPS_Y) {
            maxCoord = Math.min(maxCoord, other.y);
          } else if (other.y + other.h > coord + EPS_Y) {
            return null;
          }
        }
      }
      if (minCoord > maxCoord) return null;
      return {
        axis: 'y',
        openBottom: true,
        coord,
        spanStart,
        spanEnd,
        sideA: [{ id: selfId, ...self }],
        sideB: [],
        minCoord,
        maxCoord
      };
    }

    let changed = true;
    while (changed) {
      changed = false;
      for (const t of [...topAll, ...botAll]) {
        if (t.x < spanEnd - EPS_X && t.x + t.w > spanStart + EPS_X) {
          if (t.x < spanStart - EPS_X) {
            spanStart = t.x;
            changed = true;
          }
          if (t.x + t.w > spanEnd + EPS_X) {
            spanEnd = t.x + t.w;
            changed = true;
          }
        }
      }
    }

    const sideA = topAll.filter((t) => t.x >= spanStart - EPS_X && t.x + t.w <= spanEnd + EPS_X);
    const sideB = botAll.filter((t) => t.x >= spanStart - EPS_X && t.x + t.w <= spanEnd + EPS_X);
    if (!sideA.length || !sideB.length) return null;

    let minCoord = Math.max(
      ...sideA.map((t) => Math.min(coord, t.y + (TILE_LIMITS[t.id]?.minH ?? MIN_TILE_PX_H)))
    );
    let maxCoord = Math.min(
      ...sideB.map((t) => Math.max(coord, t.y + t.h - (TILE_LIMITS[t.id]?.minH ?? MIN_TILE_PX_H)))
    );

    const inSeg = new Set([...sideA.map((t) => t.id), ...sideB.map((t) => t.id)]);
    for (const other of entries) {
      if (inSeg.has(other.id)) continue;
      const hitsA = sideA.some((a) => other.x < a.x + a.w - 0.0005 && other.x + other.w > a.x + 0.0005);
      const hitsB = sideB.some((b) => other.x < b.x + b.w - 0.0005 && other.x + other.w > b.x + 0.0005);
      if (!hitsA && !hitsB) continue;

      if (other.y < coord - EPS_Y && other.y + other.h > coord + EPS_Y) {
        return null;
      }
      if (hitsA && other.y >= coord - EPS_Y) {
        maxCoord = Math.min(maxCoord, Math.max(coord, other.y));
      }
      if (hitsB && other.y + other.h <= coord + EPS_Y) {
        minCoord = Math.max(minCoord, Math.min(coord, other.y + other.h));
      }
    }

    if (minCoord > maxCoord) return null;
    return { axis: 'y', openBottom: false, coord, spanStart, spanEnd, sideA, sideB, minCoord, maxCoord };
  }

  const coord = edge === 'left' ? self.x : self.x + self.w;
  if (coord <= EPS_X || coord >= 1 - EPS_X) return null;

  let spanStart = self.y;
  let spanEnd = self.y + self.h;
  const leftAll = entries.filter((t) => Math.abs(t.x + t.w - coord) <= EPS_X);
  const rightAll = entries.filter((t) => Math.abs(t.x - coord) <= EPS_X);

  let changed = true;
  while (changed) {
    changed = false;
    for (const t of [...leftAll, ...rightAll]) {
      if (t.y < spanEnd - EPS_Y && t.y + t.h > spanStart + EPS_Y) {
        if (t.y < spanStart - EPS_Y) {
          spanStart = t.y;
          changed = true;
        }
        if (t.y + t.h > spanEnd + EPS_Y) {
          spanEnd = t.y + t.h;
          changed = true;
        }
      }
    }
  }

  const sideA = leftAll.filter((t) => t.y >= spanStart - EPS_Y && t.y + t.h <= spanEnd + EPS_Y);
  const sideB = rightAll.filter((t) => t.y >= spanStart - EPS_Y && t.y + t.h <= spanEnd + EPS_Y);
  if (!sideA.length || !sideB.length) return null;

  let minCoord = Math.max(
    0,
    ...sideA.map((t) => Math.min(coord, t.x + (TILE_LIMITS[t.id]?.minW ?? MIN_TILE_W)))
  );
  let maxCoord = Math.min(
    1,
    ...sideB.map((t) => Math.max(coord, t.x + t.w - (TILE_LIMITS[t.id]?.minW ?? MIN_TILE_W)))
  );

  const inSeg = new Set([...sideA.map((t) => t.id), ...sideB.map((t) => t.id)]);
  for (const other of entries) {
    if (inSeg.has(other.id)) continue;
    const hitsA = sideA.some((a) => other.y < a.y + a.h - 0.5 && other.y + other.h > a.y + 0.5);
    const hitsB = sideB.some((b) => other.y < b.y + b.h - 0.5 && other.y + other.h > b.y + 0.5);
    if (!hitsA && !hitsB) continue;

    if (other.x < coord - EPS_X && other.x + other.w > coord + EPS_X) {
      return null;
    }
    if (hitsA && other.x >= coord - EPS_X) {
      maxCoord = Math.min(maxCoord, Math.max(coord, other.x));
    }
    if (hitsB && other.x + other.w <= coord + EPS_X) {
      minCoord = Math.max(minCoord, Math.min(coord, other.x + other.w));
    }
  }

  if (minCoord > maxCoord) return null;
  return { axis: 'x', openBottom: false, coord, spanStart, spanEnd, sideA, sideB, minCoord, maxCoord };
}

export function getSnapCandidates(tilesMap, seg, baseStageH = 650) {
  const excluded = new Set([...seg.sideA.map((t) => t.id), ...seg.sideB.map((t) => t.id)]);
  const vals = new Set();
  for (const [id, r] of Object.entries(tilesMap)) {
    if (excluded.has(id)) continue;
    if (seg.axis === 'x') {
      vals.add(r.x);
      vals.add(r.x + r.w);
    } else {
      vals.add(r.y);
      vals.add(r.y + r.h);
    }
  }
  if (seg.axis === 'y' && seg.openBottom) {
    vals.add(baseStageH);
  }
  return [...vals].filter((v) => v >= seg.minCoord && v <= seg.maxCoord);
}

export function applySnap(rawCoord, candidates, axis, stageWidthPx) {
  const threshold = axis === 'x' ? SNAP_THRESHOLD_PX / Math.max(200, stageWidthPx) : SNAP_THRESHOLD_PX;
  let best = null;
  let bestDist = threshold;
  for (const c of candidates) {
    const d = Math.abs(rawCoord - c);
    if (d <= bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best !== null ? { coord: best, snappedTo: best } : { coord: rawCoord, snappedTo: null };
}

export function applyAxisMove(tilesMap, id, edge, desiredCoord, baseStageH, stageW) {
  const seg = findClosedBoundarySegment(tilesMap, id, edge);
  if (!seg) return { tiles: tilesMap, snappedTo: null, seg: null, moved: false };

  const snapTargets = getSnapCandidates(tilesMap, seg, baseStageH);
  const clamped =
    seg.axis === 'x'
      ? clamp(desiredCoord, seg.minCoord, seg.maxCoord)
      : clamp(Math.round(desiredCoord), seg.minCoord, seg.maxCoord);
  const { coord: nextCoord, snappedTo } = applySnap(clamped, snapTargets, seg.axis, stageW);

  const next = cloneTiles(tilesMap);
  if (seg.axis === 'x') {
    for (const t of seg.sideA) {
      next[t.id].w = nextCoord - tilesMap[t.id].x;
    }
    for (const t of seg.sideB) {
      next[t.id].x = nextCoord;
      next[t.id].w = tilesMap[t.id].x + tilesMap[t.id].w - nextCoord;
    }
  } else {
    for (const t of seg.sideA) {
      next[t.id].h = nextCoord - tilesMap[t.id].y;
    }
    for (const t of seg.sideB) {
      next[t.id].y = nextCoord;
      next[t.id].h = tilesMap[t.id].y + tilesMap[t.id].h - nextCoord;
    }
  }

  if (hasTileOverlap(next)) {
    return { tiles: tilesMap, snappedTo: null, seg, moved: false };
  }
  const moved = Math.abs(nextCoord - seg.coord) > (seg.axis === 'x' ? 1e-6 : 0.5);
  return { tiles: next, snappedTo, seg, moved };
}

export function applyCornerOrEdgeResize(snapshot, id, hEdge, vEdge, desiredX, desiredY, baseStageH, stageW) {
  if (hEdge && !vEdge) {
    const res = applyAxisMove(snapshot, id, hEdge, desiredX, baseStageH, stageW);
    return { tiles: res.tiles, snapX: res.snappedTo, snapY: null, hSeg: res.seg, vSeg: null };
  }
  if (vEdge && !hEdge) {
    const res = applyAxisMove(snapshot, id, vEdge, desiredY, baseStageH, stageW);
    return { tiles: res.tiles, snapX: null, snapY: res.snappedTo, hSeg: null, vSeg: res.seg };
  }
  if (!hEdge && !vEdge) {
    return { tiles: snapshot, snapX: null, snapY: null, hSeg: null, vSeg: null };
  }

  const hFirst = applyAxisMove(snapshot, id, hEdge, desiredX, baseStageH, stageW);
  const hvSecond = applyAxisMove(hFirst.tiles, id, vEdge, desiredY, baseStageH, stageW);

  if (!hvSecond.moved && hFirst.moved && snapshot[id]) {
    const origY = vEdge === 'top' ? snapshot[id].y : snapshot[id].y + snapshot[id].h;
    if (Math.abs(desiredY - origY) > 2) {
      const vFirst = applyAxisMove(snapshot, id, vEdge, desiredY, baseStageH, stageW);
      const vhSecond = applyAxisMove(vFirst.tiles, id, hEdge, desiredX, baseStageH, stageW);
      if (vFirst.moved && vhSecond.moved) {
        return {
          tiles: vhSecond.tiles,
          snapX: vhSecond.snappedTo,
          snapY: vFirst.snappedTo,
          hSeg: vhSecond.seg,
          vSeg: vFirst.seg
        };
      }
    }
  }

  return {
    tiles: hvSecond.tiles,
    snapX: hFirst.snappedTo,
    snapY: hvSecond.snappedTo,
    hSeg: hFirst.seg,
    vSeg: hvSecond.seg
  };
}

function coverSpanExact(candidates, start, end, axis) {
  const eps = axis === 'x' ? EPS_X : EPS_Y;
  const sorted = [...candidates]
    .filter((t) => (axis === 'x' ? t.x >= start - eps && t.x + t.w <= end + eps : t.y >= start - eps && t.y + t.h <= end + eps))
    .sort((a, b) => (axis === 'x' ? a.x - b.x : a.y - b.y));
  if (!sorted.length) return null;
  let cursor = start;
  for (const t of sorted) {
    const s = axis === 'x' ? t.x : t.y;
    const e = axis === 'x' ? t.x + t.w : t.y + t.h;
    if (Math.abs(s - cursor) > eps) return null;
    cursor = e;
  }
  return Math.abs(cursor - end) <= eps ? sorted : null;
}

export function removeTileAndFill(tilesMap, removeId) {
  const R = tilesMap[removeId];
  if (!R) return cloneTiles(tilesMap);
  const next = cloneTiles(tilesMap);
  delete next[removeId];
  const entries = Object.entries(next).map(([id, r]) => ({ id, ...r }));
  if (!entries.length) return next;

  const sideChecks = [
    {
      list: coverSpanExact(entries.filter((t) => Math.abs(t.y + t.h - R.y) <= EPS_Y), R.x, R.x + R.w, 'x'),
      grow: (t) => {
        next[t.id].h += R.h;
      }
    },
    {
      list: coverSpanExact(entries.filter((t) => Math.abs(t.y - (R.y + R.h)) <= EPS_Y), R.x, R.x + R.w, 'x'),
      grow: (t) => {
        next[t.id].y = R.y;
        next[t.id].h += R.h;
      }
    },
    {
      list: coverSpanExact(entries.filter((t) => Math.abs(t.x + t.w - R.x) <= EPS_X), R.y, R.y + R.h, 'y'),
      grow: (t) => {
        next[t.id].w += R.w;
      }
    },
    {
      list: coverSpanExact(entries.filter((t) => Math.abs(t.x - (R.x + R.w)) <= EPS_X), R.y, R.y + R.h, 'y'),
      grow: (t) => {
        next[t.id].x = R.x;
        next[t.id].w += R.w;
      }
    }
  ].filter((c) => c.list && c.list.length > 0);

  if (sideChecks.length > 0) {
    sideChecks.sort((a, b) => a.list.length - b.list.length);
    for (const t of sideChecks[0].list) {
      sideChecks[0].grow(t);
    }
    if (!hasTileOverlap(next)) return next;
  }

  return repairDwindleTiles(next, 650);
}

export function splitTileWith(tilesMap, targetId, newId, side) {
  const next = cloneTiles(tilesMap);
  const t = next[targetId];
  if (!t) {
    const maxY = Object.values(next).reduce((m, r) => Math.max(m, r.y + r.h), 0);
    next[newId] = { x: 0, y: maxY, w: 1, h: 240 };
    return next;
  }
  if (side === 'left') {
    const hw = t.w * 0.5;
    next[newId] = { x: t.x, y: t.y, w: hw, h: t.h };
    next[targetId] = { x: t.x + hw, y: t.y, w: t.w - hw, h: t.h };
  } else if (side === 'right') {
    const hw = t.w * 0.5;
    next[targetId] = { x: t.x, y: t.y, w: hw, h: t.h };
    next[newId] = { x: t.x + hw, y: t.y, w: t.w - hw, h: t.h };
  } else if (side === 'top') {
    const hh = Math.round(t.h * 0.5);
    next[newId] = { x: t.x, y: t.y, w: t.w, h: hh };
    next[targetId] = { x: t.x, y: t.y + hh, w: t.w, h: t.h - hh };
  } else {
    const hh = Math.round(t.h * 0.5);
    next[targetId] = { x: t.x, y: t.y, w: t.w, h: hh };
    next[newId] = { x: t.x, y: t.y + hh, w: t.w, h: t.h - hh };
  }
  return next;
}

export function insertTileDwindle(tilesMap, newId, stageW) {
  const entries = Object.entries(tilesMap);
  if (!entries.length) {
    return { [newId]: { x: 0, y: 0, w: 1, h: 240 } };
  }
  const newMinW = TILE_LIMITS[newId]?.minW ?? MIN_TILE_W;
  const newMinH = TILE_LIMITS[newId]?.minH ?? MIN_TILE_PX_H;
  let bestId = null;
  let bestArea = -1;
  for (const [id, r] of entries) {
    const idMinW = TILE_LIMITS[id]?.minW ?? MIN_TILE_W;
    const idMinH = TILE_LIMITS[id]?.minH ?? MIN_TILE_PX_H;
    const canH = r.w * 0.5 >= Math.max(idMinW, newMinW) && r.h >= Math.max(idMinH, newMinH);
    const canV = r.h * 0.5 >= Math.max(idMinH, newMinH) && r.w >= Math.max(idMinW, newMinW);
    if (!canH && !canV) continue;
    const area = r.w * stageW * r.h;
    if (area > bestArea) {
      bestArea = area;
      bestId = id;
    }
  }
  if (bestId) {
    const best = tilesMap[bestId];
    const idMinW = TILE_LIMITS[bestId]?.minW ?? MIN_TILE_W;
    const idMinH = TILE_LIMITS[bestId]?.minH ?? MIN_TILE_PX_H;
    const canH = best.w * 0.5 >= Math.max(idMinW, newMinW);
    const canV = best.h * 0.5 >= Math.max(idMinH, newMinH);
    const side = canH && (!canV || best.w * stageW >= best.h) ? 'right' : 'bottom';
    return splitTileWith(tilesMap, bestId, newId, side);
  }
  const maxBottom = Math.max(...entries.map(([, r]) => r.y + r.h));
  const next = cloneTiles(tilesMap);
  next[newId] = { x: 0, y: maxBottom, w: 1, h: Math.max(240, newMinH) };
  return next;
}

export function buildDwindleFromRects(items) {
  if (!items.length) return null;
  if (items.length === 1) return { type: 'leaf', id: items[0].id };

  const minX = Math.min(...items.map((i) => i.x));
  const maxX = Math.max(...items.map((i) => i.x + i.w));
  const minY = Math.min(...items.map((i) => i.y));
  const maxY = Math.max(...items.map((i) => i.y + i.h));
  const spanX = Math.max(0.001, maxX - minX);
  const spanY = Math.max(0.001, maxY - minY);

  let bestCut = null;
  let bestScore = Infinity;

  const candXs = [...new Set(items.flatMap((i) => [i.x, i.x + i.w]))].filter((x) => x > minX + EPS_X && x < maxX - EPS_X);
  for (const cx of candXs) {
    const left = items.filter((i) => i.x + i.w <= cx + EPS_X);
    const right = items.filter((i) => i.x >= cx - EPS_X);
    if (left.length + right.length === items.length && left.length > 0 && right.length > 0) {
      const ratio = (cx - minX) / spanX;
      const score = Math.abs(ratio - 0.5);
      if (score < bestScore) {
        bestScore = score;
        bestCut = { dir: 'h', ratio, a: left, b: right };
      }
    }
  }

  const candYs = [...new Set(items.flatMap((i) => [i.y, i.y + i.h]))].filter((y) => y > minY + 0.004 && y < maxY - 0.004);
  for (const cy of candYs) {
    const top = items.filter((i) => i.y + i.h <= cy + 0.004);
    const bottom = items.filter((i) => i.y >= cy - 0.004);
    if (top.length + bottom.length === items.length && top.length > 0 && bottom.length > 0) {
      const ratio = (cy - minY) / spanY;
      const score = Math.abs(ratio - 0.5);
      if (score < bestScore) {
        bestScore = score;
        bestCut = { dir: 'v', ratio, a: top, b: bottom };
      }
    }
  }

  if (bestCut) {
    return {
      type: 'split',
      dir: bestCut.dir,
      ratio: clamp(bestCut.ratio, 0.14, 0.86),
      a: buildDwindleFromRects(bestCut.a),
      b: buildDwindleFromRects(bestCut.b)
    };
  }

  const byH = spanX >= spanY;
  const sorted = [...items].sort((p, q) =>
    byH ? p.x + p.w / 2 - (q.x + q.w / 2) : p.y + p.h / 2 - (q.y + q.h / 2)
  );
  const mid = Math.max(1, Math.floor(sorted.length / 2));
  return {
    type: 'split',
    dir: byH ? 'h' : 'v',
    ratio: 0.5,
    a: buildDwindleFromRects(sorted.slice(0, mid)),
    b: buildDwindleFromRects(sorted.slice(mid))
  };
}

export function getBspMinSize(node) {
  if (!node) return { minW: 0, minH: 0 };
  if (node.type === 'leaf') {
    const lim = TILE_LIMITS[node.id];
    return { minW: lim?.minW ?? MIN_TILE_W, minH: lim?.minH ?? MIN_TILE_PX_H };
  }
  const a = getBspMinSize(node.a);
  const b = getBspMinSize(node.b);
  if (node.dir === 'h') {
    return { minW: a.minW + b.minW, minH: Math.max(a.minH, b.minH) };
  }
  return { minW: Math.max(a.minW, b.minW), minH: a.minH + b.minH };
}

export function computePixelBspRects(node, rect, out = {}) {
  if (!node) return out;
  if (node.type === 'leaf') {
    out[node.id] = { x: rect.x, y: Math.round(rect.y), w: rect.w, h: Math.round(rect.h) };
    return out;
  }
  const aMin = getBspMinSize(node.a);
  const bMin = getBspMinSize(node.b);
  const r = clamp(node.ratio ?? 0.5, 0.12, 0.88);
  if (node.dir === 'h') {
    const totalMin = aMin.minW + bMin.minW;
    const aw =
      totalMin <= rect.w
        ? clamp(rect.w * r, aMin.minW, rect.w - bMin.minW)
        : rect.w * (aMin.minW / Math.max(0.001, totalMin));
    computePixelBspRects(node.a, { x: rect.x, y: rect.y, w: aw, h: rect.h }, out);
    computePixelBspRects(node.b, { x: rect.x + aw, y: rect.y, w: rect.w - aw, h: rect.h }, out);
  } else {
    const totalMin = aMin.minH + bMin.minH;
    const ah =
      totalMin <= rect.h
        ? clamp(Math.round(rect.h * r), aMin.minH, rect.h - bMin.minH)
        : Math.max(1, Math.round(rect.h * (aMin.minH / Math.max(1, totalMin))));
    computePixelBspRects(node.a, { x: rect.x, y: rect.y, w: rect.w, h: ah }, out);
    computePixelBspRects(node.b, { x: rect.x, y: rect.y + ah, w: rect.w, h: rect.h - ah }, out);
  }
  return out;
}

export function repairDwindleTiles(tilesMap, baseStageH = 650) {
  const entries = Object.entries(tilesMap || {}).filter(([, r]) => r && r.w > 0 && r.h > 0);
  if (!entries.length) return {};
  const maxY = Math.max(...entries.map(([, r]) => r.y + r.h), baseStageH, 500);
  const norm = entries.map(([id, r]) => ({ id, x: r.x, y: r.y / maxY, w: r.w, h: r.h / maxY }));
  const tree = buildDwindleFromRects(norm);
  const minRoot = getBspMinSize(tree);
  const totalPx = Math.max(Math.round(maxY), minRoot.minH);
  return computePixelBspRects(tree, { x: 0, y: 0, w: 1, h: totalPx });
}

// Free → Snap with as little change as possible. Snap needs widgets to tile
// the page with no gaps or overlaps, so: (1) line up edges that are within a
// few pixels of each other, (2) grow each widget into the gaps around it.
// Only if a gap is left that no widget can fill do we fall back to rebuilding
// the layout as a split tree.
export function freeToSnapTiles(items, stageW = 1200, tolPx = 24) {
  if (!items.length) return {};
  const W = Math.max(1, stageW);
  const minTop = Math.min(...items.map((i) => i.y));
  const rects = items.map((i) => ({
    id: i.id,
    l: clamp(i.x * W, 0, W),
    r: clamp((i.x + i.w) * W, 0, W),
    t: i.y - minTop,
    b: i.y + i.h - minTop
  }));

  const overlapY = (a, b) => Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5;
  const overlapX = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5;
  const isTiling = () => {
    const H = Math.max(...rects.map((r) => r.b));
    const area = rects.reduce((sum, r) => sum + (r.r - r.l) * (r.b - r.t), 0);
    const overlapping = rects.some((a, i) => rects.some((b, j) => j > i && overlapX(a, b) && overlapY(a, b)));
    return !overlapping && Math.abs(area - W * H) < W * 2;
  };
  const toTiles = () => {
    const out = {};
    for (const r of rects) out[r.id] = { x: r.l / W, y: Math.round(r.t), w: (r.r - r.l) / W, h: Math.round(r.b - r.t) };
    return out;
  };

  // Already gap-free and overlap-free (e.g. it came from Snap): keep it exactly
  if (isTiling()) return toTiles();

  // 1. Line up nearby edges (chain-clustered; page edges win)
  const snapAxis = (lo, hi, anchors) => {
    const vals = [...new Set([...anchors, ...rects.flatMap((r) => [r[lo], r[hi]])])].sort((a, b) => a - b);
    const groups = [];
    for (const v of vals) {
      const g = groups[groups.length - 1];
      if (g && v - g[g.length - 1] <= tolPx) g.push(v);
      else groups.push([v]);
    }
    const rep = new Map();
    for (const g of groups) {
      const anchor = anchors.find((a) => g.includes(a));
      const value = anchor ?? Math.round(g.reduce((sum, v) => sum + v, 0) / g.length);
      for (const v of g) rep.set(v, value);
    }
    for (const r of rects) {
      const nlo = rep.get(r[lo]);
      const nhi = rep.get(r[hi]);
      if (nhi - nlo >= 40) {
        r[lo] = nlo;
        r[hi] = nhi;
      }
    }
  };
  snapAxis('l', 'r', [0, W]);
  snapAxis('t', 'b', [0]);
  const H = Math.max(...rects.map((r) => r.b));

  // 2. Grow into gaps (never into another widget)
  for (let pass = 0; pass < 3; pass++) {
    for (const a of rects) {
      const others = rects.filter((o) => o !== a);
      a.r = Math.min(W, ...others.filter((o) => overlapY(a, o) && o.l >= a.r - 0.5).map((o) => o.l));
      a.b = Math.min(H, ...others.filter((o) => overlapX(a, o) && o.t >= a.b - 0.5).map((o) => o.t));
      a.l = Math.max(0, ...others.filter((o) => overlapY(a, o) && o.r <= a.l + 0.5).map((o) => o.r));
      a.t = Math.max(0, ...others.filter((o) => overlapX(a, o) && o.b <= a.t + 0.5).map((o) => o.b));
    }
  }

  if (isTiling()) return toTiles();

  // Fallback: rebuild as a split tree from the lined-up rects
  const norm = rects.map((r) => ({ id: r.id, x: r.l / W, y: r.t / H, w: (r.r - r.l) / W, h: (r.b - r.t) / H }));
  const tree = buildDwindleFromRects(norm);
  return computePixelBspRects(tree, { x: 0, y: 0, w: 1, h: Math.max(Math.round(H), getBspMinSize(tree).minH) });
}

export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// Free-canvas overlap test in fraction/px units. Touching edges (within 1px) is fine.
export function freeRectsOverlap(a, b, stageW) {
  const ox = (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * stageW;
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return ox > 1 && oy > 1;
}

export function hasAnyCollision(candidate, selfId, freeLayout, stageW = 1200) {
  for (const [id, r] of Object.entries(freeLayout)) {
    if (id === selfId || !r?.visible) continue;
    if (freeRectsOverlap(candidate, r, stageW)) return true;
  }
  return false;
}

// First free spot (top-to-bottom, left-to-right) for a w×h rect, trying the
// stage edges and the right/bottom edges of existing widgets as anchors.
export function findNearestFreeSpot(w, h, selfId, freeLayout, stageW = 1200) {
  const others = Object.entries(freeLayout).filter(([id, r]) => id !== selfId && r?.visible).map(([, r]) => r);
  const width = Math.min(w, 1);
  const xs = new Set([0, 1 - width]);
  const ys = new Set([0]);
  for (const o of others) {
    xs.add(o.x + o.w);
    xs.add(o.x - width);
    ys.add(o.y + o.h);
  }
  const xList = [...xs].filter((x) => x >= -1e-6 && x + width <= 1 + 1e-6).sort((a, b) => a - b);
  const yList = [...ys].filter((y) => y >= 0).sort((a, b) => a - b);
  for (const y of yList) {
    for (const x of xList) {
      if (!hasAnyCollision({ x, y, w: width, h }, selfId, freeLayout, stageW)) {
        return { x: Math.max(0, x), y };
      }
    }
  }
  const maxBottom = others.reduce((m, o) => Math.max(m, o.y + o.h), 0);
  return { x: 0, y: maxBottom };
}
