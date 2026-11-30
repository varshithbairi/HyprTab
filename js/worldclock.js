import { Storage, escapeHtml } from './storage.js';

// World Clock: a compact list of chosen cities with their local time, how far
// ahead/behind they are, and whether it's already tomorrow/yesterday there.
const STORAGE_KEY = 'auraWorldClocks'; // [{ label, tz }]
const DEFAULT_CLOCKS = [
  { label: 'London', tz: 'Europe/London' },
  { label: 'New York', tz: 'America/New_York' },
  { label: 'Tokyo', tz: 'Asia/Tokyo' },
  { label: 'San Francisco', tz: 'America/Los_Angeles' }
];

// Popular cities that aren't the city named in their IANA time zone
const ALIASES = {
  hyderabad: 'Asia/Kolkata', delhi: 'Asia/Kolkata', 'new delhi': 'Asia/Kolkata', mumbai: 'Asia/Kolkata',
  bangalore: 'Asia/Kolkata', bengaluru: 'Asia/Kolkata', chennai: 'Asia/Kolkata', pune: 'Asia/Kolkata',
  'san francisco': 'America/Los_Angeles', seattle: 'America/Los_Angeles', 'san jose': 'America/Los_Angeles',
  boston: 'America/New_York', washington: 'America/New_York', miami: 'America/New_York', atlanta: 'America/New_York',
  austin: 'America/Chicago', dallas: 'America/Chicago', houston: 'America/Chicago',
  beijing: 'Asia/Shanghai', shenzhen: 'Asia/Shanghai', 'hong kong': 'Asia/Hong_Kong',
  munich: 'Europe/Berlin', frankfurt: 'Europe/Berlin', zurich: 'Europe/Zurich', 'abu dhabi': 'Asia/Dubai',
  osaka: 'Asia/Tokyo', melbourne: 'Australia/Melbourne', 'tel aviv': 'Asia/Jerusalem'
};

const cityOf = (tz) => tz.split('/').pop().replace(/_/g, ' ');

function allZones() {
  try {
    return Intl.supportedValuesOf('timeZone');
  } catch {
    return DEFAULT_CLOCKS.map((c) => c.tz);
  }
}

// Offset of a time zone from UTC, in minutes (e.g. +330 for India)
function offsetMinutes(tz, date) {
  try {
    const part = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' })
      .formatToParts(date)
      .find((p) => p.type === 'timeZoneName')?.value;
    const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(part || '');
    if (!m) return 0;
    return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] || 0));
  } catch {
    return 0;
  }
}

function relativeLabel(diffMin) {
  if (diffMin === 0) return 'Same time';
  const sign = diffMin > 0 ? '+' : '−';
  const abs = Math.abs(diffMin);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${sign}${h}h${m ? ` ${m}m` : ''}`;
}

export function initWorldClock() {
  const cardEl = document.querySelector('[data-widget-id="worldclock"]');
  if (!cardEl) return;
  const listEl = document.getElementById('wc-list');
  const editBtn = document.getElementById('btn-wc-edit');
  const formEl = document.getElementById('wc-form');
  const inputEl = document.getElementById('wc-input');
  const optionsEl = document.getElementById('wc-options');
  const errorEl = document.getElementById('wc-error');

  let clocks = DEFAULT_CLOCKS;
  let use24h = true;
  let editing = false;
  let timer = null;
  const formatters = new Map();

  const zones = allZones();
  const zoneByCity = new Map(zones.map((tz) => [cityOf(tz).toLowerCase(), tz]));

  function fmtTime(tz, date) {
    const key = `${tz}|${use24h}`;
    if (!formatters.has(key)) {
      formatters.set(key, new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: !use24h, timeZone: tz }));
    }
    return formatters.get(key).format(date);
  }

  function dayDiff(tz, date) {
    const ymd = (zone) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
    const there = Date.parse(ymd(tz));
    const here = Date.parse(ymd(undefined));
    return Math.round((there - here) / 86400000);
  }

  function render() {
    const now = new Date();
    const localOff = -now.getTimezoneOffset();
    if (!clocks.length) {
      listEl.innerHTML = '<div class="wc-empty">No cities yet — click Edit to add one.</div>';
      return;
    }
    listEl.innerHTML = clocks
      .map((c, i) => {
        const diff = offsetMinutes(c.tz, now) - localOff;
        const dd = dayDiff(c.tz, now);
        const dayTag = dd === 0 ? 'Today' : dd > 0 ? 'Tomorrow' : 'Yesterday';
        const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: c.tz }).format(now));
        const night = hour < 6 || hour >= 18;
        return `
          <div class="wc-row${night ? ' wc-night' : ''}" title="${escapeHtml(c.tz)}">
            <div class="wc-place">
              <span class="wc-name">${escapeHtml(c.label)}</span>
              <span class="wc-rel">${dayTag} · ${relativeLabel(diff)}</span>
            </div>
            <span class="wc-time">${fmtTime(c.tz, now)}</span>
            <button type="button" class="wc-del" data-wc-del="${i}" title="Remove ${escapeHtml(c.label)}" aria-label="Remove ${escapeHtml(c.label)}">✕</button>
          </div>`;
      })
      .join('');
  }

  function setEditing(on) {
    editing = on;
    cardEl.toggleAttribute('data-wc-editing', on);
    editBtn.textContent = on ? 'Done' : 'Edit';
    formEl.classList.toggle('hidden', !on);
    errorEl.classList.add('hidden');
    if (on) {
      if (!optionsEl.childElementCount) {
        const names = new Set([...Object.keys(ALIASES).map((a) => a.replace(/\b\w/g, (ch) => ch.toUpperCase())), ...zones.map(cityOf)]);
        optionsEl.innerHTML = [...names].sort().map((n) => `<option value="${escapeHtml(n)}"></option>`).join('');
      }
      inputEl.focus();
    }
  }

  function resolve(text) {
    const q = text.trim();
    if (!q) return null;
    const key = q.toLowerCase();
    if (ALIASES[key]) return { label: key.replace(/\b\w/g, (ch) => ch.toUpperCase()), tz: ALIASES[key] };
    if (zoneByCity.has(key)) return { label: cityOf(zoneByCity.get(key)), tz: zoneByCity.get(key) };
    const exact = zones.find((z) => z.toLowerCase() === key);
    if (exact) return { label: cityOf(exact), tz: exact };
    const partial = zones.find((z) => cityOf(z).toLowerCase().startsWith(key));
    return partial ? { label: cityOf(partial), tz: partial } : null;
  }

  async function save() {
    await Storage.set(STORAGE_KEY, clocks);
  }

  editBtn.addEventListener('click', () => setEditing(!editing));

  formEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    const hit = resolve(inputEl.value);
    if (!hit) {
      errorEl.textContent = 'City not found — try a nearby big city.';
      errorEl.classList.remove('hidden');
      return;
    }
    if (clocks.some((c) => c.label.toLowerCase() === hit.label.toLowerCase())) {
      errorEl.textContent = `${hit.label} is already in the list.`;
      errorEl.classList.remove('hidden');
      return;
    }
    errorEl.classList.add('hidden');
    clocks = [...clocks, hit];
    inputEl.value = '';
    render();
    await save();
  });

  listEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-wc-del]');
    if (!btn) return;
    clocks = clocks.filter((_, i) => i !== Number(btn.dataset.wcDel));
    render();
    await save();
  });

  // Size tiers: lg = name + relative info + time · sm = name + time · xs = no header
  new ResizeObserver(() => {
    const w = cardEl.clientWidth;
    const h = cardEl.clientHeight;
    if (!w || !h) return;
    cardEl.dataset.wcTier = h < 110 || w < 150 ? 'xs' : w < 230 ? 'sm' : 'lg';
  }).observe(cardEl);

  Promise.all([Storage.get(STORAGE_KEY, null), Storage.get('clock24h', true)]).then(([saved, h24]) => {
    if (Array.isArray(saved)) clocks = saved.filter((c) => c && c.tz && c.label);
    use24h = Boolean(h24);
    render();
  });

  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes[STORAGE_KEY] && Array.isArray(changes[STORAGE_KEY].newValue)) clocks = changes[STORAGE_KEY].newValue;
      if (changes.clock24h) { use24h = Boolean(changes.clock24h.newValue); formatters.clear(); }
      if (changes[STORAGE_KEY] || changes.clock24h) render();
    });
  }

  function tick() {
    render();
    timer = setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
  }
  document.addEventListener('visibilitychange', () => {
    clearTimeout(timer);
    if (document.visibilityState === 'visible') tick();
  });
  tick();
}
