// Analog clock drawn as one SVG (viewBox centred on 0,0). The face scales with
// the widget; numerals and the date line drop out as the widget gets smaller.

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

function buildFace(svg) {
  svg.append(el('circle', { class: 'ac-face', r: 96 }));

  const ticks = el('g', { class: 'ac-ticks' });
  for (let i = 0; i < 60; i++) {
    const major = i % 5 === 0;
    const a = (i * Math.PI) / 30;
    const r1 = major ? 80 : 85;
    const r2 = 90;
    ticks.append(
      el('line', {
        class: major ? 'ac-tick major' : 'ac-tick',
        x1: (Math.sin(a) * r1).toFixed(2),
        y1: (-Math.cos(a) * r1).toFixed(2),
        x2: (Math.sin(a) * r2).toFixed(2),
        y2: (-Math.cos(a) * r2).toFixed(2)
      })
    );
  }
  svg.append(ticks);

  const nums = el('g', { class: 'ac-nums' });
  for (let h = 1; h <= 12; h++) {
    const a = (h * Math.PI) / 6;
    const t = el('text', {
      x: (Math.sin(a) * 67).toFixed(2),
      y: (-Math.cos(a) * 67).toFixed(2),
      'text-anchor': 'middle',
      'dominant-baseline': 'central'
    });
    t.textContent = String(h);
    nums.append(t);
  }
  svg.append(nums);

  const hour = el('g', { class: 'ac-hand ac-hour' });
  hour.append(el('line', { x1: 0, y1: 10, x2: 0, y2: -46 }));
  const minute = el('g', { class: 'ac-hand ac-min' });
  minute.append(el('line', { x1: 0, y1: 12, x2: 0, y2: -70 }));
  const second = el('g', { class: 'ac-hand ac-sec' });
  second.append(el('line', { x1: 0, y1: 18, x2: 0, y2: -80 }));
  second.append(el('circle', { cx: 0, cy: 0, r: 4.5 }));

  svg.append(hour, minute, second, el('circle', { class: 'ac-pin', r: 2 }));
  return { hour, minute, second };
}

export function initAnalogClock() {
  const cardEl = document.querySelector('[data-widget-id="analog"]');
  const bodyEl = document.getElementById('ac-body');
  const svg = document.getElementById('ac-svg');
  const dateEl = document.getElementById('ac-date');

  const hands = buildFace(svg);
  let timer = null;
  let lastSecAngle = null;
  let lastDateKey = '';

  function tick() {
    const now = new Date();
    const s = now.getSeconds();
    const m = now.getMinutes() + s / 60;
    const h = (now.getHours() % 12) + m / 60;

    hands.hour.style.transform = `rotate(${h * 30}deg)`;
    hands.minute.style.transform = `rotate(${m * 6}deg)`;

    // Keep the second-hand angle increasing so 59→0 doesn't spin backwards.
    let secAngle = s * 6;
    if (lastSecAngle !== null) {
      const base = lastSecAngle - (lastSecAngle % 360);
      secAngle += base;
      if (secAngle < lastSecAngle) secAngle += 360;
    }
    // Only animate normal 1-second steps (not catch-up jumps after the tab was hidden)
    hands.second.classList.toggle('animate', lastSecAngle !== null && secAngle - lastSecAngle <= 6);
    hands.second.style.transform = `rotate(${secAngle}deg)`;
    lastSecAngle = secAngle;

    const dateKey = now.toDateString();
    if (dateKey !== lastDateKey) {
      lastDateKey = dateKey;
      dateEl.textContent = now.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
    }
  }

  function start() {
    if (timer) return;
    lastSecAngle = null;
    tick();
    // Align ticks to the start of each second
    timer = setTimeout(function loop() {
      tick();
      timer = setTimeout(loop, 1000 - (Date.now() % 1000));
    }, 1000 - (Date.now() % 1000));
  }

  function stop() {
    clearTimeout(timer);
    timer = null;
  }

  function layout() {
    const w = bodyEl.clientWidth;
    const h = bodyEl.clientHeight;
    if (!w || !h) return;
    const face = Math.min(w, h);
    cardEl.toggleAttribute('data-ac-small', face < 120);
    cardEl.toggleAttribute('data-ac-date', h - Math.min(w, h - 26) >= 24 && h >= 140);
  }

  new ResizeObserver(layout).observe(bodyEl);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') start();
    else stop();
  });
  start();
}
