import { Storage, escapeHtml } from './storage.js';

// Countdown to a chosen date. A dot grid shows progress from when the countdown
// was set until the target: one dot per day (or per week / month for long spans).
const STORAGE_KEY = 'auraCountdown'; // { title, target: ms, start: ms }

const DAY = 86400000;
const UNITS = [
  { name: 'day', ms: DAY, max: 400 },
  { name: 'week', ms: 7 * DAY, max: 400 },
  { name: 'month', ms: 30.44 * DAY, max: Infinity }
];

const pad = (n) => String(n).padStart(2, '0');

function splitDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    d: Math.floor(total / 86400),
    h: Math.floor((total % 86400) / 3600),
    m: Math.floor((total % 3600) / 60),
    s: total % 60
  };
}

function toDateInput(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toTimeInput(ms) {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function initCountdown() {
  const cardEl = document.querySelector('[data-widget-id="countdown"]');
  const bodyEl = document.getElementById('cd-body');
  const editBtn = document.getElementById('btn-cd-edit');

  let state = null;
  let editing = false;
  let timer = null;
  let gridKey = '';

  Storage.get(STORAGE_KEY, null).then((saved) => {
    if (saved && Number.isFinite(saved.target)) state = saved;
    render();
    start();
  });

  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[STORAGE_KEY] && !editing) {
        state = changes[STORAGE_KEY].newValue || null;
        render();
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  function render() {
    gridKey = '';
    if (!state || editing) {
      renderForm();
      return;
    }
    bodyEl.innerHTML = `
      <div class="cd-head">
        <div class="cd-title" title="${escapeHtml(state.title)}">${escapeHtml(state.title || 'Countdown')}</div>
        <div class="cd-target">${new Date(state.target).toLocaleString(undefined, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        })}</div>
      </div>
      <div class="cd-grid-wrap" title="${escapeHtml(state.title || 'Countdown')}"><div class="cd-grid"></div></div>
      <div class="cd-meta">
        <span class="cd-time" data-cd="time"></span>
        <span class="cd-foot" data-cd="foot"></span>
      </div>
    `;
    layout();
    update();
  }

  function renderForm() {
    const target = state?.target ?? Date.now() + 30 * DAY;
    bodyEl.innerHTML = `
      <form class="cd-form" data-cd-form>
        <label class="bm-field"><span>What are you counting down to?</span>
          <input class="input-glass" name="title" type="text" maxlength="40" placeholder="e.g. Semester exams" value="${escapeHtml(state?.title || '')}" autocomplete="off" />
        </label>
        <div class="cd-form-row">
          <label class="bm-field"><span>Date</span>
            <input class="input-glass" name="date" type="date" required value="${toDateInput(target)}" />
          </label>
          <label class="bm-field"><span>Time</span>
            <input class="input-glass" name="time" type="time" value="${state ? toTimeInput(target) : '00:00'}" />
          </label>
        </div>
        <p class="cd-form-error hidden">Pick a date in the future.</p>
        <div class="cd-form-actions">
          ${state ? '<button type="button" class="link-danger" data-cd-action="clear">Remove</button>' : ''}
          ${state ? '<button type="button" class="btn-ghost-sm" data-cd-action="cancel">Cancel</button>' : ''}
          <button type="submit" class="btn-accent-sm">Start</button>
        </div>
      </form>
    `;
  }

  function pickUnit(spanMs) {
    return UNITS.find((u) => Math.ceil(spanMs / u.ms) <= u.max) || UNITS[UNITS.length - 1];
  }

  function update() {
    if (!state || editing) return;
    const now = Date.now();
    const left = state.target - now;
    const done = left <= 0;
    const { d, h, m, s } = splitDuration(left);

    const set = (key, val) => {
      const node = bodyEl.querySelector(`[data-cd="${key}"]`);
      if (node && node.textContent !== val) node.textContent = val;
    };
    set('time', done ? 'Reached 🎉' : `${d > 0 ? `${d}d ` : ''}${pad(h)}h ${pad(m)}m ${pad(s)}s`);
    cardEl.toggleAttribute('data-cd-done', done);

    const span = Math.max(1, state.target - state.start);
    const pct = Math.min(100, Math.max(0, ((now - state.start) / span) * 100));
    set('foot', done ? 'Complete' : `${pct < 10 ? pct.toFixed(1) : Math.round(pct)}% done`);

    renderGrid(pickUnit(span), span, now);
  }

  // Draw dots (only when the elapsed count or size changes)
  function renderGrid(unit, span, now) {
    const gridEl = bodyEl.querySelector('.cd-grid');
    const wrap = bodyEl.querySelector('.cd-grid-wrap');
    if (!gridEl || !wrap) return;

    const W = wrap.clientWidth;
    const H = wrap.clientHeight;
    if (!W || !H) return;

    // Pick the column count that gives the largest dots while fitting all of them
    const fit = (count) => {
      let best = { cell: 0, cols: 1 };
      for (let cols = 1; cols <= count; cols++) {
        const cell = Math.min(W / cols, H / Math.ceil(count / cols));
        if (cell > best.cell) best = { cell, cols };
      }
      return best;
    };

    // In a small widget, switch to coarser dots (days → weeks → months) so they stay visible
    let total = Math.max(1, Math.ceil(span / unit.ms));
    let best = fit(total);
    for (let i = UNITS.indexOf(unit) + 1; best.cell < 5 && i < UNITS.length; i++) {
      unit = UNITS[i];
      total = Math.max(1, Math.ceil(span / unit.ms));
      best = fit(total);
    }

    const elapsed = Math.min(total, Math.max(0, Math.floor((now - state.start) / unit.ms)));
    const key = `${total}|${elapsed}|${W}|${H}`;
    if (key === gridKey) return;
    gridKey = key;
    const cell = Math.min(best.cell, 30);
    gridEl.style.setProperty('--cd-cols', String(best.cols));
    gridEl.style.setProperty('--cd-cell', `${Math.max(3, Math.floor(cell * 100) / 100)}px`);
    gridEl.classList.toggle('tiny-dots', cell < 8);

    let html = '';
    for (let i = 0; i < total; i++) {
      const cls = i < elapsed ? 'past' : i === elapsed && elapsed < total ? 'now' : '';
      html += `<i class="${cls}"></i>`;
    }
    gridEl.innerHTML = html;
    gridEl.title = `Each dot = 1 ${unit.name}`;
  }

  // Size tiers — the dots always stay; other parts drop away as the widget shrinks:
  // xs = dots only · sm = dots + time · md = + title & % · lg = + target date
  function layout() {
    const w = cardEl.clientWidth;
    const h = cardEl.clientHeight;
    if (!w || !h) return;
    const tier = h < 96 || w < 130 ? 'xs' : h < 150 ? 'sm' : h < 210 ? 'md' : 'lg';
    cardEl.dataset.cdTier = tier;
    gridKey = '';
    update();
  }

  // ---------------------------------------------------------------------------
  // Interactions
  // ---------------------------------------------------------------------------
  editBtn.addEventListener('click', () => {
    editing = !editing || !state;
    editBtn.textContent = editing && state ? 'Cancel' : 'Edit';
    render();
    if (editing) bodyEl.querySelector('input[name="title"]')?.focus();
  });

  bodyEl.addEventListener('submit', async (e) => {
    const form = e.target.closest('[data-cd-form]');
    if (!form) return;
    e.preventDefault();
    const [y, mo, da] = form.date.value.split('-').map(Number);
    const [hh, mm] = (form.time.value || '00:00').split(':').map(Number);
    const target = new Date(y, mo - 1, da, hh || 0, mm || 0).getTime();
    if (!Number.isFinite(target) || target <= Date.now()) {
      form.querySelector('.cd-form-error').classList.remove('hidden');
      return;
    }
    // Keep the original start when only the title changes, so progress isn't reset
    const keepStart = state && state.target === target && state.start < Date.now();
    state = { title: form.title.value.trim(), target, start: keepStart ? state.start : Date.now() };
    editing = false;
    editBtn.textContent = 'Edit';
    await Storage.set(STORAGE_KEY, state);
    render();
  });

  bodyEl.addEventListener('click', async (e) => {
    const action = e.target.closest('[data-cd-action]')?.dataset.cdAction;
    if (action === 'cancel') {
      editing = false;
      editBtn.textContent = 'Edit';
      render();
    } else if (action === 'clear') {
      state = null;
      editing = false;
      editBtn.textContent = 'Edit';
      await Storage.set(STORAGE_KEY, null);
      render();
    }
  });

  new ResizeObserver(layout).observe(bodyEl);

  function start() {
    if (timer) return;
    update();
    timer = setInterval(update, 1000);
  }
  function stop() {
    clearInterval(timer);
    timer = null;
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') start();
    else stop();
  });
}
