import { Storage } from './storage.js';

// Moon Phase: today's phase drawn from the date (no network), with the next
// full and new moon. Phase times use Meeus, "Astronomical Algorithms" ch. 49
// (accurate to a few minutes).

const RAD = Math.PI / 180;
const DAY = 86400000;
const DELTA_T_SEC = 69; // TT − UT, ~69 s in the 2020s

const sinD = (deg) => Math.sin(deg * RAD);
const cosD = (deg) => Math.cos(deg * RAD);

// Time of a lunar phase. k: integer lunation (+0 new, +0.25 first quarter,
// +0.5 full, +0.75 last quarter), counted from the Jan 2000 new moon.
export function phaseTime(k) {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const T4 = T3 * T;
  let jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T2 - 0.00000015 * T3 + 0.00000000073 * T4;
  const E = 1 - 0.002516 * T - 0.0000074 * T2;
  const M = 2.5534 + 29.1053567 * k - 0.0000014 * T2 - 0.00000011 * T3;
  const Mp = 201.5643 + 385.81693528 * k + 0.0107582 * T2 + 0.00001238 * T3 - 0.000000058 * T4;
  const F = 160.7108 + 390.67050284 * k - 0.0016118 * T2 - 0.00000227 * T3 + 0.000000011 * T4;
  const Om = 124.7746 - 1.56375588 * k + 0.0020672 * T2 + 0.00000215 * T3;

  const frac = Math.round((k - Math.floor(k)) * 4) / 4;
  let c;
  if (frac === 0 || frac === 0.5) {
    const full = frac === 0.5;
    c =
      (full ? -0.40614 : -0.4072) * sinD(Mp) +
      (full ? 0.17302 : 0.17241) * E * sinD(M) +
      (full ? 0.01614 : 0.01608) * sinD(2 * Mp) +
      (full ? 0.01043 : 0.01039) * sinD(2 * F) +
      (full ? 0.00734 : 0.00739) * E * sinD(Mp - M) -
      (full ? 0.00515 : 0.00514) * E * sinD(Mp + M) +
      (full ? 0.00209 : 0.00208) * E * E * sinD(2 * M) -
      0.00111 * sinD(Mp - 2 * F) -
      0.00057 * sinD(Mp + 2 * F) +
      0.00056 * E * sinD(2 * Mp + M) -
      0.00042 * sinD(3 * Mp) +
      0.00042 * E * sinD(M + 2 * F) +
      0.00038 * E * sinD(M - 2 * F) -
      0.00024 * E * sinD(2 * Mp - M) -
      0.00017 * sinD(Om);
  } else {
    c =
      -0.62801 * sinD(Mp) +
      0.17172 * E * sinD(M) -
      0.01183 * E * sinD(Mp + M) +
      0.00862 * sinD(2 * Mp) +
      0.00804 * sinD(2 * F) +
      0.00454 * E * sinD(Mp - M) +
      0.00204 * E * E * sinD(2 * M) -
      0.0018 * sinD(Mp - 2 * F) -
      0.0007 * sinD(Mp + 2 * F) -
      0.0004 * sinD(3 * Mp) -
      0.00034 * E * sinD(2 * Mp - M) +
      0.00032 * E * sinD(M + 2 * F) +
      0.00032 * E * sinD(M - 2 * F) -
      0.00028 * E * E * sinD(Mp + 2 * M) +
      0.00027 * E * sinD(2 * Mp + M) -
      0.00017 * sinD(Om);
    const W =
      0.00306 - 0.00038 * E * cosD(M) + 0.00026 * cosD(Mp) - 0.00002 * cosD(Mp - M) + 0.00002 * cosD(Mp + M) + 0.00002 * cosD(2 * F);
    c += frac === 0.25 ? W : -W;
  }
  jde += c;
  return new Date((jde - 2440587.5) * DAY - DELTA_T_SEC * 1000);
}

const EVENT_NAMES = { 0: 'New Moon', 0.25: 'First Quarter', 0.5: 'Full Moon', 0.75: 'Last Quarter' };

// Phase events around a date, sorted by time: [{ p, date }]
function eventsAround(date) {
  const yearFrac = date.getUTCFullYear() + (date.getUTCMonth() + 0.5) / 12;
  const k0 = Math.floor((yearFrac - 2000) * 12.3685);
  const out = [];
  for (let k = k0 - 2; k <= k0 + 3; k++) {
    for (const p of [0, 0.25, 0.5, 0.75]) out.push({ p, date: phaseTime(k + p) });
  }
  return out.sort((a, b) => a.date - b.date);
}

// Current phase: t in [0,1) (0 new, .25 first quarter, .5 full, .75 last quarter)
export function moonState(now = new Date()) {
  const ev = eventsAround(now);
  const i = ev.findIndex((e) => e.date > now);
  const prev = ev[i - 1];
  const next = ev[i];
  const t = (prev.p + 0.25 * ((now - prev.date) / (next.date - prev.date))) % 1;
  const illum = (1 - Math.cos(2 * Math.PI * t)) / 2;
  const lastNew = [...ev].reverse().find((e) => e.p === 0 && e.date <= now);
  const nextFull = ev.find((e) => e.p === 0.5 && e.date > now);
  const nextNew = ev.find((e) => e.p === 0 && e.date > now);

  // Name: an event's name within ~18 h of it, otherwise the in-between phase
  const near = [prev, next].find((e) => Math.abs(e.date - now) < 18 * 3600000);
  let name;
  if (near) name = EVENT_NAMES[near.p];
  else if (t < 0.25) name = 'Waxing Crescent';
  else if (t < 0.5) name = 'Waxing Gibbous';
  else if (t < 0.75) name = 'Waning Gibbous';
  else name = 'Waning Crescent';

  return { t, illum, name, age: (now - lastNew.date) / DAY, nextFull: nextFull.date, nextNew: nextNew.date };
}

// SVG path of the lit part for phase t (lit on the right while waxing)
function litPath(t, r) {
  const k = Math.cos(2 * Math.PI * t); // terminator x position / r
  const rx = Math.abs(k) * r;
  const sweep = k > 0 ? 0 : 1;
  const waxing = t < 0.5;
  // Right limb (waxing) or left limb (waning), then back along the terminator
  return waxing
    ? `M0,${-r} A${r},${r} 0 0 1 0,${r} A${rx},${r} 0 0 ${sweep} 0,${-r}Z`
    : `M0,${-r} A${r},${r} 0 0 0 0,${r} A${rx},${r} 0 0 ${1 - sweep} 0,${-r}Z`;
}

function relDays(date, now) {
  const a = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const b = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const d = Math.round((b - a) / DAY);
  return d === 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`;
}

export function initMoon() {
  const cardEl = document.querySelector('[data-widget-id="moon"]');
  if (!cardEl) return;
  const svgLit = document.getElementById('moon-lit');
  const svgGroup = document.getElementById('moon-disc');
  const nameEl = document.getElementById('moon-name');
  const illumEl = document.getElementById('moon-illum');
  const fullEl = document.getElementById('moon-full');
  const newEl = document.getElementById('moon-new');

  let south = false; // southern hemisphere sees the phase mirrored
  let timer = null;

  function render() {
    const now = new Date();
    const s = moonState(now);
    svgLit.setAttribute('d', litPath(s.t, 46));
    svgGroup.setAttribute('transform', south ? 'scale(-1,1)' : '');
    nameEl.textContent = s.name;
    illumEl.innerHTML = `${Math.round(s.illum * 100)}% lit<span class="moon-age"> · day ${s.age.toFixed(1)}</span>`;
    const dateFmt = { weekday: 'short', month: 'short', day: 'numeric' };
    fullEl.innerHTML = `<span>Full</span> ${s.nextFull.toLocaleDateString(undefined, dateFmt)} <em>${relDays(s.nextFull, now)}</em>`;
    newEl.innerHTML = `<span>New</span> ${s.nextNew.toLocaleDateString(undefined, dateFmt)} <em>${relDays(s.nextNew, now)}</em>`;
    cardEl.title = `${s.name} · ${Math.round(s.illum * 100)}% lit`;
  }

  // Tiers: lg = moon + name + details + next full/new · sm = moon + name · xs = moon only
  new ResizeObserver(() => {
    const w = cardEl.clientWidth;
    const h = cardEl.clientHeight;
    if (!w || !h) return;
    cardEl.dataset.moonTier = h < 100 || w < 130 ? 'xs' : (w < 260 && h < 230) || h < 130 ? 'sm' : 'lg';
    cardEl.toggleAttribute('data-moon-stack', w / h < 1.15);
  }).observe(cardEl);

  Storage.get('auraWeatherPrefs', null).then((wx) => {
    south = Number.isFinite(wx?.place?.lat) && wx.place.lat < 0;
    render();
  });

  function tick() {
    render();
    timer = setTimeout(tick, 10 * 60000);
  }
  document.addEventListener('visibilitychange', () => {
    clearTimeout(timer);
    if (document.visibilityState === 'visible') tick();
  });
  tick();
}
