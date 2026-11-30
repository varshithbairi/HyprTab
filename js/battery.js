// Battery & Network: battery level and charging state (Battery Status API),
// plus online/offline and connection quality (Network Information API).

function formatDuration(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '';
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

export function initBattery() {
  const cardEl = document.querySelector('[data-widget-id="battery"]');
  if (!cardEl) return;
  const fillEl = document.getElementById('bat-fill');
  const boltEl = document.getElementById('bat-bolt');
  const pctEl = document.getElementById('bat-pct');
  const stateEl = document.getElementById('bat-state');
  const netDot = document.getElementById('net-dot');
  const netLabel = document.getElementById('net-label');
  const netDetail = document.getElementById('net-detail');

  let battery = null;

  function renderBattery() {
    if (!battery) {
      pctEl.textContent = '—';
      stateEl.textContent = 'Battery info unavailable';
      fillEl.setAttribute('width', '0');
      cardEl.removeAttribute('data-bat-level');
      return;
    }
    const pct = Math.round(battery.level * 100);
    // A desktop without a battery reports 100%, charging, and no time estimates
    const noBattery = battery.level === 1 && battery.charging && battery.chargingTime === 0 && battery.dischargingTime === Infinity;

    pctEl.textContent = `${pct}%`;
    fillEl.setAttribute('width', String((pct / 100) * 34));
    boltEl.style.display = battery.charging ? '' : 'none';
    cardEl.dataset.batLevel = battery.charging ? 'charging' : pct <= 15 ? 'low' : pct <= 30 ? 'mid' : 'ok';

    if (noBattery) stateEl.textContent = 'Plugged in';
    else if (battery.charging) {
      const t = formatDuration(battery.chargingTime);
      stateEl.textContent = pct >= 100 ? 'Fully charged' : `Charging${t ? ` · full in ${t}` : ''}`;
    } else {
      const t = formatDuration(battery.dischargingTime);
      stateEl.textContent = `On battery${t ? ` · ${t} left` : ''}`;
    }
  }

  function renderNetwork() {
    const online = navigator.onLine;
    const c = navigator.connection;
    netDot.classList.toggle('offline', !online);
    cardEl.toggleAttribute('data-offline', !online);
    netLabel.textContent = online ? 'Online' : 'Offline';
    if (!online) {
      netDetail.textContent = 'No internet connection';
      return;
    }
    const parts = [];
    if (c?.effectiveType) parts.push(c.effectiveType.toUpperCase());
    if (Number.isFinite(c?.downlink) && c.downlink > 0) parts.push(`~${c.downlink >= 10 ? Math.round(c.downlink) : c.downlink} Mbps`);
    if (Number.isFinite(c?.rtt) && c.rtt > 0) parts.push(`${c.rtt} ms`);
    if (c?.saveData) parts.push('Data saver');
    netDetail.textContent = parts.join(' · ') || 'Connected';
  }

  window.addEventListener('online', renderNetwork);
  window.addEventListener('offline', renderNetwork);
  navigator.connection?.addEventListener?.('change', renderNetwork);
  renderNetwork();

  if (navigator.getBattery) {
    navigator
      .getBattery()
      .then((b) => {
        battery = b;
        for (const ev of ['levelchange', 'chargingchange', 'chargingtimechange', 'dischargingtimechange']) {
          b.addEventListener(ev, renderBattery);
        }
        renderBattery();
      })
      .catch(renderBattery);
  } else {
    renderBattery();
  }

  // Tiers: lg = battery + state + network details · sm = battery % + online dot · xs = just the %
  new ResizeObserver(() => {
    const w = cardEl.clientWidth;
    const h = cardEl.clientHeight;
    if (!w || !h) return;
    cardEl.dataset.batTier = h < 90 || w < 120 ? 'xs' : h < 140 || w < 200 ? 'sm' : 'lg';
  }).observe(cardEl);
}
