import { Storage, getFaviconUrl, escapeHtml } from './storage.js';

function getDayKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() - offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDuration(sec) {
  if (!sec || sec <= 0) return '—';
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM > 0 ? `${h}h ${remM}m` : `${h}h`;
}

// Chrome stores icons per visited page, and the tracker drops "www." from
// domains, so https://google.com finds nothing (the real page was
// https://www.google.com/...). Use the recorded page when there is one; older
// entries fall back to the bare domain until the site is visited again.
function iconPageFor(item) {
  return item.page || `https://${item.domain}/`;
}

export function initActivity() {
  const listEl = document.getElementById('activity-list');
  const tfGroup = document.getElementById('activity-timeframe');
  const sortGroup = document.getElementById('activity-sort');
  const refreshBtn = document.getElementById('btn-activity-refresh');

  let timeframe = 'today'; // today | 7d | 30d | all
  let sortBy = 'visits'; // visits | time
  let renderSeq = 0;

  tfGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    timeframe = btn.dataset.tf;
    tfGroup.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    render();
  });

  sortGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    sortBy = btn.dataset.sort;
    sortGroup.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    render();
  });

  async function flushAndRender() {
    try {
      if (chrome?.runtime?.sendMessage) {
        await chrome.runtime.sendMessage({ type: 'FLUSH_ACTIVITY' });
      }
    } catch {
      // ignore if service worker waking
    }
    render();
  }

  refreshBtn.addEventListener('click', flushAndRender);

  async function render() {
    const seq = ++renderSeq;
    const log = (await Storage.get('activityLog', {})) || {};
    if (seq !== renderSeq) return;

    const allowedDays = new Set();
    if (timeframe === 'today') allowedDays.add(getDayKey(0));
    else if (timeframe === '7d') {
      for (let i = 0; i < 7; i++) allowedDays.add(getDayKey(i));
    } else if (timeframe === '30d') {
      for (let i = 0; i < 30; i++) allowedDays.add(getDayKey(i));
    }

    const agg = {};
    for (const [dayKey, domains] of Object.entries(log)) {
      if (timeframe !== 'all' && !allowedDays.has(dayKey)) continue;
      for (const [domain, stats] of Object.entries(domains || {})) {
        if (!agg[domain]) agg[domain] = { domain, timeSec: 0, visits: 0, page: '', pageAt: 0 };
        const a = agg[domain];
        a.timeSec += stats.timeSec || 0;
        a.visits += stats.visits || 0;
        // Keep the most recently visited real page (used to look up the icon)
        if (stats.page && (stats.lastVisit || 0) >= a.pageAt) {
          a.page = stats.page;
          a.pageAt = stats.lastVisit || 0;
        }
      }
    }

    const entries = Object.values(agg).sort((a, b) =>
      sortBy === 'visits'
        ? b.visits - a.visits || b.timeSec - a.timeSec
        : b.timeSec - a.timeSec || b.visits - a.visits
    );

    if (!entries.length) {
      listEl.innerHTML = '<div class="muted-text">No tracked activity in this timeframe yet. Browse a few sites and check back!</div>';
      return;
    }

    const maxVal = Math.max(1, ...entries.map((e) => (sortBy === 'visits' ? e.visits : e.timeSec)));

    listEl.innerHTML = entries
      .slice(0, 60)
      .map((item) => {
        const val = sortBy === 'visits' ? item.visits : item.timeSec;
        const pct = val > 0 ? Math.max(4, Math.round((val / maxVal) * 100)) : 0;
        const fav = getFaviconUrl(iconPageFor(item));
        const visitLabel = `${item.visits} visit${item.visits === 1 ? '' : 's'}`;
        return `
          <div class="activity-row">
            <div class="activity-top">
              <div class="activity-site">
                ${fav ? `<img src="${escapeHtml(fav)}" width="13" height="13" alt="" loading="lazy" decoding="async" />` : ''}
                <span class="activity-domain" title="${escapeHtml(item.domain)}">${escapeHtml(item.domain)}</span>
              </div>
              <span class="activity-metrics">${visitLabel} · ${formatDuration(item.timeSec)}</span>
            </div>
            <div class="activity-bar-track">
              <div class="activity-bar-fill" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // Background service worker already flushes previous tab on tabs.onActivated;
  // render once cleanly on load and auto-update when background updates storage.
  render();

  if (chrome?.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.activityLog && document.visibilityState === 'visible') {
        render();
      }
    });
  }
}
