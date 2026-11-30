import { Storage } from './storage.js';

const CIRCUMFERENCE = 276.46; // 2 * pi * 44
const SEC_CIRCUMFERENCE = 113.1; // 2 * pi * 18
const SVG_NS = 'http://www.w3.org/2000/svg';

export function initTelemetry() {
  initClock();
  initSystemMetrics();
  initSizeTiers();
}

// The smaller a widget gets, the fewer elements it shows. Tiers are set on the
// card as data attributes and the CSS hides/rearranges parts per tier.
function initSizeTiers() {
  const clockCard = document.querySelector('[data-widget-id="clock"]');
  const sysCard = document.querySelector('[data-widget-id="telemetry"]');

  const clockTier = (w, h) => {
    if (h < 96 || w < 150) return 'xs'; // time only
    if (h < 136) return 'sm'; // time + seconds ring + date
    if (h < 176) return 'md'; // + header
    return 'lg'; // + AM/PM & time zone pills
  };

  const watch = (card, pick, attr) => {
    if (!card) return;
    new ResizeObserver(() => {
      const w = card.clientWidth;
      const h = card.clientHeight;
      if (!w || !h) return;
      const tier = pick(w, h);
      if (card.getAttribute(attr) !== tier) card.setAttribute(attr, tier);
    }).observe(card);
  };

  // System: work out how big the rings could be side by side (3 columns) vs
  // stacked (3 rows) and use whichever fits bigger rings. Plain numbers only
  // when neither layout has room for a usable ring.
  const sysLayout = (w, h) => {
    const innerW = w - 26;
    const innerH = h - 22;
    const header = 32;
    const sideRing = Math.min((innerW - 16) / 3 - 12, innerH - header - 30);
    const stackRing = Math.min(innerW * 0.5, (innerH - header - 8) / 3 - 8);
    if (Math.max(sideRing, stackRing) < 50) {
      return { tier: 'xs', stack: false, rows: w / h < 2.1 };
    }
    if (stackRing > sideRing) {
      // Stacked rows: header when there's height for it; the detail text
      // ("16 cores", "12.6 / 16 GB") beside each ring when there's width
      return { tier: h >= 330 ? 'md' : 'sm', stack: true, sub: innerW >= 170 };
    }
    if (h < 150 || w < 280) return { tier: 'sm' }; // rings, no header / sub text
    if (h < 180) return { tier: 'md' }; // + header, no sparkline
    return { tier: 'lg' };
  };

  if (sysCard) {
    new ResizeObserver(() => {
      const w = sysCard.clientWidth;
      const h = sysCard.clientHeight;
      if (!w || !h) return;
      const l = sysLayout(w, h);
      if (sysCard.dataset.sysTier !== l.tier) sysCard.dataset.sysTier = l.tier;
      sysCard.toggleAttribute('data-sys-stack', Boolean(l.stack));
      sysCard.toggleAttribute('data-sys-stack-sub', Boolean(l.sub));
      sysCard.toggleAttribute('data-sys-rows', Boolean(l.rows)); // numbers-only, one per row
    }).observe(sysCard);
  }

  watch(clockCard, clockTier, 'data-clock-tier');
}

function initClock() {
  const timeEl = document.getElementById('clock-time');
  const secEl = document.getElementById('clock-seconds');
  const secArc = document.getElementById('clock-sec-arc');
  const dateEl = document.getElementById('clock-date');
  const ampmEl = document.getElementById('clock-ampm');
  const tzEl = document.getElementById('clock-tz');
  const greetingEl = document.getElementById('topbar-greeting');
  const fmtBtn = document.getElementById('btn-clock-format');

  let use24h = true;
  let lastHm = '';
  let lastDateKey = '';
  let timer = null;

  Storage.get('clock24h', true).then((saved) => {
    use24h = Boolean(saved);
    fmtBtn.textContent = use24h ? '24H' : '12H';
    lastHm = '';
    tick();
  });

  fmtBtn.addEventListener('click', async () => {
    use24h = !use24h;
    fmtBtn.textContent = use24h ? '24H' : '12H';
    await Storage.set('clock24h', use24h);
    lastHm = '';
    tick();
  });

  try {
    tzEl.textContent = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local';
  } catch {
    tzEl.textContent = 'Local';
  }

  function tick() {
    const now = new Date();
    const hours = now.getHours();
    const mins = String(now.getMinutes()).padStart(2, '0');
    const secs = now.getSeconds();
    const hmKey = `${hours}:${mins}:${use24h}`;

    if (hmKey !== lastHm) {
      lastHm = hmKey;
      if (use24h) {
        timeEl.textContent = `${String(hours).padStart(2, '0')}:${mins}`;
        ampmEl.textContent = '24H';
      } else {
        const h12 = hours % 12 || 12;
        timeEl.textContent = `${String(h12).padStart(2, '0')}:${mins}`;
        ampmEl.textContent = hours >= 12 ? 'PM' : 'AM';
      }
      if (hours < 12) greetingEl.textContent = 'Good morning';
      else if (hours < 17) greetingEl.textContent = 'Good afternoon';
      else greetingEl.textContent = 'Good evening';
    }

    secEl.textContent = String(secs).padStart(2, '0');
    secArc.style.strokeDashoffset = String(SEC_CIRCUMFERENCE * (1 - secs / 60));

    const dateKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
    if (dateKey !== lastDateKey) {
      lastDateKey = dateKey;
      dateEl.textContent = now.toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric'
      });
    }
  }

  function start() {
    if (timer) return;
    tick();
    timer = setInterval(tick, 1000);
  }

  function stop() {
    clearInterval(timer);
    timer = null;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') start();
    else stop();
  });

  start();
}

function setRadial(arcEl, pct) {
  const clamped = Math.max(0, Math.min(100, pct));
  arcEl.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - clamped / 100));
}

function initSystemMetrics() {
  const modelEl = document.getElementById('telemetry-model');
  const cpuArc = document.getElementById('gauge-cpu-arc');
  const cpuVal = document.getElementById('gauge-cpu-val');
  const cpuSub = document.getElementById('cpu-sub');
  const sparkEl = document.getElementById('cpu-sparkline');

  const memArc = document.getElementById('gauge-mem-arc');
  const memVal = document.getElementById('gauge-mem-val');
  const memSub = document.getElementById('mem-sub');

  const tempArc = document.getElementById('gauge-temp-arc');
  const tempVal = document.getElementById('gauge-temp-val');
  const tempSub = document.getElementById('temp-sub');

  // Persistent SVG nodes for sparkline (avoids innerHTML DOM rebuild every poll)
  const sparkPolyArea = document.createElementNS(SVG_NS, 'polygon');
  sparkPolyArea.setAttribute('fill', 'var(--accent)');
  sparkPolyArea.setAttribute('fill-opacity', '0.16');
  const sparkPolyline = document.createElementNS(SVG_NS, 'polyline');
  sparkPolyline.setAttribute('fill', 'none');
  sparkPolyline.setAttribute('stroke', 'var(--accent)');
  sparkPolyline.setAttribute('stroke-width', '1.8');
  sparkPolyline.setAttribute('stroke-linecap', 'round');
  sparkPolyline.setAttribute('stroke-linejoin', 'round');
  sparkEl.replaceChildren(sparkPolyArea, sparkPolyline);

  let prevCpuInfo = null;
  let cpuModelSet = false;
  const cpuHistory = new Array(24).fill(0);

  let cpuTimer = null;
  let memTimer = null;

  function updateSparkline() {
    const w = 120;
    const h = 24;
    const step = w / Math.max(1, cpuHistory.length - 1);
    const pts = cpuHistory.map((v, i) => {
      const x = (i * step).toFixed(1);
      const y = (h - (Math.max(0, Math.min(100, v)) / 100) * (h - 4) - 2).toFixed(1);
      return `${x},${y}`;
    });
    const lineStr = pts.join(' ');
    sparkPolyArea.setAttribute('points', `0,${h} ${lineStr} ${w},${h}`);
    sparkPolyline.setAttribute('points', lineStr);
  }

  function pollCpuAndTemp() {
    if (!chrome?.system?.cpu) {
      modelEl.textContent = 'Extension APIs inactive';
      return;
    }
    chrome.system.cpu.getInfo((info) => {
      if (!cpuModelSet && info.modelName) {
        modelEl.textContent = info.modelName.replace(/\(R\)|\(TM\)|CPU/g, '').trim().slice(0, 34);
        cpuSub.textContent = `${info.numOfProcessors} cores`;
        cpuModelSet = true;
      }

      let cpuPct = 0;
      if (prevCpuInfo && prevCpuInfo.processors?.length === info.processors?.length) {
        let totalDelta = 0;
        let activeDelta = 0;
        for (let i = 0; i < info.processors.length; i++) {
          const cur = info.processors[i].usage;
          const prev = prevCpuInfo.processors[i].usage;
          const dTotal = cur.total - prev.total;
          const dIdle = cur.idle - prev.idle;
          if (dTotal > 0) {
            totalDelta += dTotal;
            activeDelta += Math.max(0, dTotal - dIdle);
          }
        }
        cpuPct = totalDelta > 0 ? Math.round((activeDelta / totalDelta) * 100) : 0;
      }
      prevCpuInfo = info;

      cpuHistory.push(cpuPct);
      if (cpuHistory.length > 24) cpuHistory.shift();

      cpuVal.textContent = `${cpuPct}%`;
      setRadial(cpuArc, cpuPct);
      updateSparkline();

      if (Array.isArray(info.temperatures) && info.temperatures.length > 0) {
        const avgTemp = Math.round(
          info.temperatures.reduce((a, b) => a + b, 0) / info.temperatures.length
        );
        tempVal.textContent = `${avgTemp}°C`;
        tempSub.textContent = 'Hardware sensor';
        setRadial(tempArc, Math.min(100, avgTemp));
      } else {
        const estTemp = Math.round(38 + cpuPct * 0.42);
        tempVal.textContent = `${estTemp}°C`;
        tempSub.textContent = 'Est. thermal';
        setRadial(tempArc, Math.min(100, estTemp));
      }
    });
  }

  function pollMemory() {
    if (!chrome?.system?.memory) return;
    chrome.system.memory.getInfo((mem) => {
      const used = mem.capacity - mem.availableCapacity;
      const pct = mem.capacity > 0 ? Math.round((used / mem.capacity) * 100) : 0;
      memVal.textContent = `${pct}%`;
      memSub.textContent = `${(used / 1024 ** 3).toFixed(1)} / ${(mem.capacity / 1024 ** 3).toFixed(0)} GB`;
      setRadial(memArc, pct);
    });
  }

  function start() {
    if (cpuTimer) return;
    prevCpuInfo = null;
    pollCpuAndTemp();
    pollMemory();
    cpuTimer = setInterval(pollCpuAndTemp, 2000);
    memTimer = setInterval(pollMemory, 3000);
  }

  function stop() {
    clearInterval(cpuTimer);
    clearInterval(memTimer);
    cpuTimer = null;
    memTimer = null;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') start();
    else stop();
  });

  start();
}
