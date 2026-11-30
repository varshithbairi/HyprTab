import { Storage } from './storage.js';
import { LAND_RINGS } from './world-land.js';

// Day & Night world map: land outlines (equirectangular), the night side shaded
// with soft twilight bands, a gentle light on the day side, the sun's position,
// and a few cities with their current local time.

const LAT_TOP = 84;
const LAT_BOTTOM = -58; // Antarctica is left out to keep the map compact
const MAP_ASPECT = 360 / (LAT_TOP - LAT_BOTTOM);
const RAD = Math.PI / 180;

const CITIES = [
  { name: 'Los Angeles', lat: 34.05, lon: -118.24, tz: 'America/Los_Angeles', side: 'b' },
  { name: 'New York', lat: 40.71, lon: -74.0, tz: 'America/New_York', side: 'r' },
  { name: 'São Paulo', lat: -23.55, lon: -46.63, tz: 'America/Sao_Paulo', side: 'r' },
  { name: 'London', lat: 51.51, lon: -0.13, tz: 'Europe/London', side: 't' },
  { name: 'Dubai', lat: 25.2, lon: 55.27, tz: 'Asia/Dubai', side: 'l' },
  { name: 'Mumbai', lat: 19.08, lon: 72.88, tz: 'Asia/Kolkata', side: 'r' },
  { name: 'Singapore', lat: 1.35, lon: 103.82, tz: 'Asia/Singapore', side: 'b' },
  { name: 'Tokyo', lat: 35.68, lon: 139.69, tz: 'Asia/Tokyo', side: 'l' },
  { name: 'Sydney', lat: -33.87, lon: 151.21, tz: 'Australia/Sydney', side: 'l' }
];

// --- Sun position (Meeus, Astronomical Algorithms ch. 25; ~0.01° accuracy) ---
function sunPosition(date) {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const T = (jd - 2451545) / 36525;
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T; // mean longitude
  const M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) * RAD; // mean anomaly
  const C =
    (1.914602 - 0.004817 * T) * Math.sin(M) + (0.019993 - 0.000101 * T) * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M);
  const omega = (125.04 - 1934.136 * T) * RAD;
  const lambda = (L0 + C - 0.00569 - 0.00478 * Math.sin(omega)) * RAD; // apparent longitude
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = (eps0 + 0.00256 * Math.cos(omega)) * RAD; // obliquity
  const decl = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)) / RAD;
  const gmst = 280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * T * T; // sidereal time
  const lon = ((((ra - gmst) % 360) + 540) % 360) - 180; // where the sun is overhead
  return { lat: decl / RAD, lon };
}

// Sun altitude in degrees at a point
function sunAltitude(lat, lon, sun) {
  const s =
    Math.sin(lat * RAD) * Math.sin(sun.lat * RAD) +
    Math.cos(lat * RAD) * Math.cos(sun.lat * RAD) * Math.cos((lon - sun.lon) * RAD);
  return Math.asin(Math.max(-1, Math.min(1, s))) / RAD;
}

function phaseOf(alt) {
  if (alt > 0) return 'Day';
  if (alt > -12) return 'Twilight';
  return 'Night';
}

const smooth = (e0, e1, x) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export function initDayNight() {
  const cardEl = document.querySelector('[data-widget-id="worldmap"]');
  if (!cardEl) return;
  const wrap = document.getElementById('dn-map');
  const canvas = document.getElementById('dn-canvas');
  const labelsEl = document.getElementById('dn-labels');
  const tipEl = document.getElementById('dn-tip');
  const utcEl = document.getElementById('dn-utc');
  const ctx = canvas.getContext('2d');

  const shade = document.createElement('canvas');
  const shadeCtx = shade.getContext('2d');

  let use24h = true;
  let home = null; // { name, lat, lon } from the Weather widget's place
  let box = { x: 0, y: 0, w: 0, h: 0 }; // map rect in CSS px inside the canvas
  let landPath = null;
  let sun = sunPosition(new Date());
  let timer = null;

  const formatters = new Map();
  function timeIn(tz, date = new Date()) {
    const key = `${tz}|${use24h}`;
    if (!formatters.has(key)) {
      try {
        formatters.set(key, new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: !use24h, timeZone: tz }));
      } catch {
        formatters.set(key, new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: !use24h }));
      }
    }
    return formatters.get(key).format(date);
  }

  const project = (lat, lon) => ({
    x: box.x + ((lon + 180) / 360) * box.w,
    y: box.y + ((LAT_TOP - lat) / (LAT_TOP - LAT_BOTTOM)) * box.h
  });

  function buildLandPath() {
    landPath = new Path2D();
    for (const ring of LAND_RINGS) {
      // Unwrap longitudes so rings crossing the 180° line stay continuous, then
      // draw a shifted copy for the part that falls off the map edge.
      const pts = [];
      let prev = null;
      let min = Infinity;
      let max = -Infinity;
      for (let i = 0; i < ring.length; i += 2) {
        let lon = ring[i] / 10;
        if (prev !== null) {
          while (lon - prev > 180) lon -= 360;
          while (lon - prev < -180) lon += 360;
        }
        prev = lon;
        min = Math.min(min, lon);
        max = Math.max(max, lon);
        pts.push(lon, ring[i + 1] / 10);
      }
      const shifts = [0];
      if (min < -180) shifts.push(360);
      if (max > 180) shifts.push(-360);
      for (const shift of shifts) {
        for (let i = 0; i < pts.length; i += 2) {
          const p = project(pts[i + 1], pts[i] + shift);
          if (i === 0) landPath.moveTo(p.x, p.y);
          else landPath.lineTo(p.x, p.y);
        }
        landPath.closePath();
      }
    }
  }

  function resize() {
    const W = wrap.clientWidth;
    const H = wrap.clientHeight;
    if (!W || !H) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = Math.min(W, H * MAP_ASPECT);
    const h = w / MAP_ASPECT;
    box = { x: (W - w) / 2, y: (H - h) / 2, w, h };
    buildLandPath();

    const tier = cardEl.clientHeight < 120 || cardEl.clientWidth < 230 ? 'xs' : w < 320 ? 'sm' : 'lg';
    cardEl.dataset.dnTier = tier;
    draw();
  }

  // Night shading & daylight computed on a small grid, then scaled up smoothly
  function drawShade() {
    const gw = Math.max(60, Math.min(360, Math.round(box.w / 3)));
    const gh = Math.max(24, Math.round(gw / MAP_ASPECT));
    shade.width = gw;
    shade.height = gh;
    const img = shadeCtx.createImageData(gw, gh);
    const d = img.data;
    for (let j = 0; j < gh; j++) {
      const lat = LAT_TOP - ((j + 0.5) / gh) * (LAT_TOP - LAT_BOTTOM);
      for (let i = 0; i < gw; i++) {
        const lon = -180 + ((i + 0.5) / gw) * 360;
        const alt = sunAltitude(lat, lon, sun);
        const k = (j * gw + i) * 4;
        if (alt > 0) {
          // warm daylight, strongest under the sun
          d[k] = 255; d[k + 1] = 226; d[k + 2] = 160;
          d[k + 3] = Math.round(255 * 0.17 * Math.pow(Math.sin(alt * RAD), 0.8));
        } else {
          // twilight bands fading into night
          const n = 0.3 * smooth(0.5, -1.5, alt) + 0.7 * smooth(0, -18, alt);
          d[k] = 4; d[k + 1] = 7; d[k + 2] = 18;
          d[k + 3] = Math.round(255 * 0.66 * n);
        }
      }
    }
    shadeCtx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(shade, box.x, box.y, box.w, box.h);
  }

  function draw() {
    if (!box.w) return;
    const css = getComputedStyle(document.documentElement);
    const text = css.getPropertyValue('--text-primary').trim() || '#e5e7eb';

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.w, box.h, 8);
    ctx.clip();

    // Sea (a faint panel) and land
    ctx.fillStyle = text;
    ctx.globalAlpha = 0.035;
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.globalAlpha = 0.24;
    ctx.fill(landPath);
    ctx.globalAlpha = 1;

    // Day / night
    drawShade();

    // Land edge, kept faint so the map stays clean
    ctx.strokeStyle = text;
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = 0.6;
    ctx.stroke(landPath);
    ctx.restore();

    // Sun
    const s = project(Math.max(LAT_BOTTOM, Math.min(LAT_TOP, sun.lat)), sun.lon);
    const r = Math.max(3, box.w / 120);
    const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 5);
    glow.addColorStop(0, 'rgba(255, 214, 120, 0.55)');
    glow.addColorStop(1, 'rgba(255, 214, 120, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r * 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd36e';
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.fill();

    renderMarkers();
  }

  function visibleCities() {
    if (!home) return CITIES;
    // Drop cities that would sit on top of the "you" marker
    return CITIES.filter((c) => Math.hypot(c.lat - home.lat, c.lon - home.lon) > 12);
  }

  function renderMarkers() {
    const now = new Date();
    const items = visibleCities().map((c) => ({ ...c, time: timeIn(c.tz, now) }));
    if (home) items.push({ ...home, time: timeIn(undefined, now), side: 'r', you: true });

    labelsEl.innerHTML = items
      .map((c) => {
        const p = project(c.lat, c.lon);
        const phase = phaseOf(sunAltitude(c.lat, c.lon, sun)).toLowerCase();
        let side = c.side;
        if (side === 'r' && p.x > box.x + box.w - 80) side = 'l';
        if (side === 'l' && p.x < box.x + 80) side = 'r';
        return `
          <div class="dn-pin dn-${phase}${c.you ? ' dn-you' : ''}" style="left:${p.x.toFixed(1)}px;top:${p.y.toFixed(1)}px">
            <i></i>
            <span class="dn-label dn-side-${side}"><b>${c.time}</b>${c.you ? 'You' : c.name}</span>
          </div>`;
      })
      .join('');
    hideCollidingLabels();

    utcEl.textContent = `UTC ${timeIn('UTC', now)}`;
  }

  // When the map is small, labels can bump into each other or leave the map:
  // hide those (the dot stays, and hovering it still shows the time).
  function hideCollidingLabels() {
    if (cardEl.dataset.dnTier !== 'lg') return;
    const area = wrap.getBoundingClientRect();
    const pins = [...labelsEl.querySelectorAll('.dn-pin')];
    // "You" first so it always keeps its label
    pins.sort((a, b) => b.classList.contains('dn-you') - a.classList.contains('dn-you'));
    const dots = pins.map((p) => p.querySelector('i').getBoundingClientRect());
    const kept = [];
    const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    pins.forEach((pin, idx) => {
      const label = pin.querySelector('.dn-label');
      const r = label.getBoundingClientRect();
      const outside = r.left < area.left || r.right > area.right || r.top < area.top || r.bottom > area.bottom;
      const clash = kept.some((k) => hit(r, k)) || dots.some((d, j) => j !== idx && hit(r, d));
      if (outside || clash) label.style.display = 'none';
      else kept.push(r);
    });
  }

  // Hover: the nearest city's time, or the local solar time anywhere else
  function onMove(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (x < box.x || x > box.x + box.w || y < box.y || y > box.y + box.h) {
      tipEl.classList.add('hidden');
      return;
    }
    const lon = -180 + ((x - box.x) / box.w) * 360;
    const lat = LAT_TOP - ((y - box.y) / box.h) * (LAT_TOP - LAT_BOTTOM);
    const now = new Date();

    let near = null;
    let best = 16;
    const pool = home ? [...visibleCities(), { ...home, you: true }] : visibleCities();
    for (const c of pool) {
      const p = project(c.lat, c.lon);
      const dist = Math.hypot(p.x - x, p.y - y);
      if (dist < best) { best = dist; near = c; }
    }

    let html;
    if (near) {
      const phase = phaseOf(sunAltitude(near.lat, near.lon, sun));
      html = `<strong>${near.you ? escapeText(near.name || 'You') : near.name}</strong>${timeIn(near.you ? undefined : near.tz, now)} · ${phase}`;
    } else {
      // Apparent solar time: 12:00 where the sun is overhead, 15° per hour
      const solarH = ((((12 + (lon - sun.lon) / 15) % 24) + 24) % 24);
      const hm = timeIn('UTC', new Date(Date.UTC(2000, 0, 1) + Math.round(solarH * 60) * 60000));
      const phase = phaseOf(sunAltitude(lat, lon, sun));
      html = `<strong>${Math.abs(lat).toFixed(0)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(0)}°${lon >= 0 ? 'E' : 'W'}</strong>~${hm} solar time · ${phase}`;
    }
    tipEl.innerHTML = html;
    tipEl.classList.remove('hidden');
    const tw = tipEl.offsetWidth;
    tipEl.style.left = `${Math.min(Math.max(4, x - tw / 2), wrap.clientWidth - tw - 4)}px`;
    tipEl.style.top = `${y > 44 ? y - 40 : y + 14}px`;
  }

  function escapeText(s) {
    const div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  canvas.addEventListener('mousemove', onMove);
  canvas.addEventListener('mouseleave', () => tipEl.classList.add('hidden'));

  // Settings shared with other widgets
  Promise.all([Storage.get('clock24h', true), Storage.get('auraWeatherPrefs', null)]).then(([h24, wx]) => {
    use24h = Boolean(h24);
    home = wx?.place && Number.isFinite(wx.place.lat) ? wx.place : null;
    formatters.clear();
    draw();
  });
  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes.clock24h) { use24h = Boolean(changes.clock24h.newValue); formatters.clear(); }
      if (changes.auraWeatherPrefs) {
        const p = changes.auraWeatherPrefs.newValue?.place;
        home = p && Number.isFinite(p.lat) ? p : null;
      }
      if (changes.clock24h || changes.auraWeatherPrefs) draw();
    });
  }

  // Redraw on theme change so colours follow the theme
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  new ResizeObserver(resize).observe(wrap);

  // The terminator moves ~0.25° a minute: refresh on each minute boundary
  function tick() {
    sun = sunPosition(new Date());
    draw();
    timer = setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
  }
  function stop() {
    clearTimeout(timer);
    timer = null;
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { stop(); tick(); }
    else stop();
  });
  tick();
}
