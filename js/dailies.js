import { Storage, escapeHtml } from './storage.js';

// Daily Rituals: a checklist that starts fresh every local day.
// Checks aren't wiped — each day has its own log entry, so a new day simply
// starts with an empty one. That history powers per-task streaks, a 7-day dot
// trail and a "perfect days" streak.
//
// auraDailies = {
//   tasks: [{ id, text, days: [bool × 7, Sun..Sat], created: 'YYYY-MM-DD' }],
//   log:   { 'YYYY-MM-DD': { done: [id], due: n } }   // due = tasks scheduled that day
// }
const STORAGE_KEY = 'auraDailies';
const KEEP_DAYS = 120;
const ALL_DAYS = [true, true, true, true, true, true, true];
const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const RING_R = 26;
const RING_C = 2 * Math.PI * RING_R;

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

// Lines that start with an emoji get it as their icon
const EMOJI_RE = /^(\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*)\s*/u;

const SUGGESTIONS = ['💧 Drink water', '📖 Read 10 pages', '🚶 Go for a walk', '🧘 Stretch', '📝 Plan tomorrow'];

const CHEERS = ['Perfect day ✨', 'All done — nice! 🌟', 'Ritual complete 🎉', 'Nailed it today 💫'];

export function initDailies() {
  const cardEl = document.querySelector('[data-widget-id="dailies"]');
  const bodyEl = document.getElementById('dl-body');
  const editBtn = document.getElementById('btn-dl-edit');
  const streakEl = document.getElementById('dl-streak');

  let state = { tasks: [], log: {} };
  let editing = false;
  let today = dayKey();
  let lastPct = -1;

  Storage.get(STORAGE_KEY, null).then((saved) => {
    if (saved && Array.isArray(saved.tasks)) {
      state = { tasks: saved.tasks, log: saved.log && typeof saved.log === 'object' ? saved.log : {} };
    }
    render();
    syncDue();
  });

  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[STORAGE_KEY]?.newValue && !editing) {
        const v = changes[STORAGE_KEY].newValue;
        state = { tasks: v.tasks || [], log: v.log || {} };
        render();
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Data helpers
  // ---------------------------------------------------------------------------
  const isScheduled = (task, date) => (task.days || ALL_DAYS)[date.getDay()] !== false;
  const existedOn = (task, key) => !task.created || key >= task.created;
  const doneOn = (key) => state.log[key]?.done || [];
  const todaysTasks = () => state.tasks.filter((t) => isScheduled(t, new Date()));

  async function save() {
    // Prune old history so storage stays small
    const cutoff = dayKey(addDays(new Date(), -KEEP_DAYS));
    for (const k of Object.keys(state.log)) if (k < cutoff) delete state.log[k];
    await Storage.set(STORAGE_KEY, state);
  }

  // Record how many tasks are due today (needed to judge "perfect" days later)
  function syncDue() {
    const due = todaysTasks().length;
    const entry = state.log[today];
    if ((entry?.due ?? 0) === due) return;
    state.log[today] = { done: entry?.done || [], due };
    save();
  }

  // Consecutive scheduled days a task was done. Today only counts once ticked,
  // so an unchecked task this morning doesn't show a broken streak.
  function taskStreak(task) {
    let n = 0;
    const now = new Date();
    for (let i = 0; i < 366; i++) {
      const d = addDays(now, -i);
      const key = dayKey(d);
      if (!existedOn(task, key)) break;
      if (!isScheduled(task, d)) continue;
      if (doneOn(key).includes(task.id)) n++;
      else if (i > 0) break;
    }
    return n;
  }

  // Consecutive days where everything due was done (today counts once finished)
  function perfectStreak() {
    let n = 0;
    const now = new Date();
    for (let i = 0; i < 366; i++) {
      const key = dayKey(addDays(now, -i));
      const entry = state.log[key];
      if (!entry) {
        if (i === 0) continue;
        break;
      }
      if (!entry.due) continue; // rest day: nothing was due
      const ids = new Set(state.tasks.map((t) => t.id));
      const done = i === 0 ? entry.done.filter((id) => ids.has(id)).length : entry.done.length;
      if (done >= entry.due) n++;
      else if (i > 0) break;
    }
    return n;
  }

  // Last 7 days for a task, oldest → today
  function weekTrail(task) {
    const now = new Date();
    const out = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDays(now, -i);
      const key = dayKey(d);
      let s;
      if (!existedOn(task, key) || !isScheduled(task, d)) s = 'off';
      else if (doneOn(key).includes(task.id)) s = 'done';
      else s = i === 0 ? 'today' : 'miss';
      out.push({ s, label: `${DAY_NAMES[d.getDay()]} ${d.getDate()}: ${s === 'done' ? 'done' : s === 'miss' ? 'missed' : s === 'today' ? 'not yet' : 'not scheduled'}` });
    }
    return out;
  }

  function splitIcon(text) {
    const m = String(text).match(EMOJI_RE);
    return m ? { icon: m[1], label: text.slice(m[0].length) || m[1] } : { icon: '', label: text };
  }

  function resetIn() {
    const now = new Date();
    const ms = addDays(now, 1).getTime() - now.getTime();
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    return h > 0 ? `${h}h ${pad(m)}m` : `${m}m`;
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  function render() {
    const due = todaysTasks();
    const done = new Set(doneOn(today));
    const doneCount = due.filter((t) => done.has(t.id)).length;
    const pct = due.length ? doneCount / due.length : 0;
    const perfect = due.length > 0 && doneCount === due.length;
    const streak = perfectStreak();

    streakEl.textContent = `🔥 ${streak}`;
    streakEl.title = `${streak} perfect day${streak === 1 ? '' : 's'} in a row`;
    streakEl.classList.toggle('hidden', streak === 0);
    cardEl.toggleAttribute('data-dl-perfect', perfect);

    if (!state.tasks.length && !editing) {
      bodyEl.innerHTML = `
        <div class="dl-empty">
          <div class="dl-empty-title">Build a daily ritual</div>
          <p class="muted-text">Tasks here uncheck themselves every midnight, so each day starts fresh — and keep a streak going.</p>
          <div class="dl-suggest">${SUGGESTIONS.map((s) => `<button type="button" class="pill-btn" data-dl-suggest="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join('')}</div>
          ${formHtml()}
        </div>`;
      return;
    }

    const now = new Date();
    const yKey = dayKey(addDays(now, -1));
    const yEntry = state.log[yKey];
    const yText = yEntry?.due ? `Yesterday ${Math.min(yEntry.done.length, yEntry.due)}/${yEntry.due}` : '';
    const cheer = CHEERS[now.getDate() % CHEERS.length];

    // Today's tasks first (pending, then done), then tasks that rest today
    const order = [
      ...due.filter((t) => !done.has(t.id)),
      ...due.filter((t) => done.has(t.id)),
      ...state.tasks.filter((t) => !isScheduled(t, now))
    ];
    const list = editing ? state.tasks : order;

    bodyEl.innerHTML = `
      <div class="dl-top">
        <div class="dl-ring" title="${doneCount} of ${due.length} done today">
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <circle class="dl-ring-track" cx="32" cy="32" r="${RING_R}" />
            <circle class="dl-ring-fill" cx="32" cy="32" r="${RING_R}"
              stroke-dasharray="${RING_C.toFixed(2)}"
              stroke-dashoffset="${((lastPct < 0 ? pct : lastPct) * -RING_C + RING_C).toFixed(2)}" />
          </svg>
          <span class="dl-ring-num">${due.length ? Math.round(pct * 100) : '–'}<small>${due.length ? '%' : ''}</small></span>
        </div>
        <div class="dl-summary">
          <div class="dl-day">${perfect ? cheer : DAY_NAMES[now.getDay()]}</div>
          <div class="dl-status">${due.length ? `${doneCount} of ${due.length} done` : 'Rest day — nothing due'}</div>
          <div class="dl-sub"><span data-dl="reset">Resets in ${resetIn()}</span>${yText ? ` · <span>${yText}</span>` : ''}</div>
        </div>
      </div>
      <ul class="dl-list">${list.map((t) => (editing ? editRowHtml(t) : rowHtml(t, done, now))).join('')}</ul>
      ${formHtml()}
    `;

    // Animate the ring from its previous value
    const fill = bodyEl.querySelector('.dl-ring-fill');
    if (fill && lastPct >= 0 && lastPct !== pct) {
      requestAnimationFrame(() => {
        fill.style.strokeDashoffset = (RING_C - pct * RING_C).toFixed(2);
      });
    }
    lastPct = pct;
    layout();
  }

  function rowHtml(t, done, now) {
    const { icon, label } = splitIcon(t.text);
    const off = !isScheduled(t, now);
    const isDone = done.has(t.id);
    const streak = off ? 0 : taskStreak(t);
    const trail = weekTrail(t)
      .map((d) => `<i class="dl-dot ${d.s}" title="${d.label}"></i>`)
      .join('');
    return `
      <li class="dl-item ${isDone ? 'done' : ''} ${off ? 'off' : ''}" data-id="${t.id}">
        <button type="button" class="dl-check" role="checkbox" aria-checked="${isDone}" ${off ? 'disabled' : ''}
          aria-label="${escapeHtml(label)}">
          <span class="dl-check-mark">${icon ? escapeHtml(icon) : ''}</span>
        </button>
        <span class="dl-text">${escapeHtml(label)}${off ? '<em class="dl-off-tag">rest day</em>' : ''}</span>
        ${streak >= 2 ? `<span class="dl-tstreak" title="${streak}-day streak">🔥${streak}</span>` : ''}
        <span class="dl-week" aria-hidden="true">${trail}</span>
      </li>`;
  }

  function editRowHtml(t) {
    const days = t.days || ALL_DAYS;
    return `
      <li class="dl-item editing" data-id="${t.id}">
        <input class="dl-edit-text input-glass" type="text" value="${escapeHtml(t.text)}" maxlength="60" aria-label="Task name" />
        <span class="dl-days" role="group" aria-label="Repeat on">
          ${DAY_LETTERS.map(
            (l, i) =>
              `<button type="button" class="dl-daychip ${days[i] !== false ? 'on' : ''}" data-dl-day="${i}" title="${DAY_NAMES[i]}" aria-pressed="${days[i] !== false}">${l}</button>`
          ).join('')}
        </span>
        <span class="dl-move">
          <button type="button" class="dl-icon-btn" data-dl-move="-1" title="Move up">↑</button>
          <button type="button" class="dl-icon-btn" data-dl-move="1" title="Move down">↓</button>
        </span>
        <button type="button" class="dl-icon-btn danger" data-dl-del title="Delete">✕</button>
      </li>`;
  }

  function formHtml() {
    return `
      <form class="dl-form" data-dl-form>
        <input class="input-glass" name="text" type="text" maxlength="60" placeholder="New daily task…" title="Tip: start with an emoji to give it an icon" autocomplete="off" />
        <button class="btn-accent-sm" type="submit">Add</button>
      </form>`;
  }

  // Size tiers: xs = ring only · sm = ring + list · md = + add form · lg = + 7-day trail
  function layout() {
    const w = cardEl.clientWidth;
    const h = cardEl.clientHeight;
    if (!w || !h) return;
    const tier = h < 120 ? 'xs' : h < 200 || w < 200 ? 'sm' : w < 300 ? 'md' : 'lg';
    if (cardEl.dataset.dlTier !== tier) cardEl.dataset.dlTier = tier;
  }

  // Small burst of sparks from the ring when the day is completed
  function celebrate() {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const ring = bodyEl.querySelector('.dl-ring');
    if (!ring) return;
    const colors = ['var(--accent)', 'var(--accent-2)', 'var(--success)', 'var(--warning)'];
    for (let i = 0; i < 14; i++) {
      const s = document.createElement('i');
      s.className = 'dl-spark';
      const a = (i / 14) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 34 + Math.random() * 22;
      s.style.setProperty('--dx', `${Math.cos(a) * dist}px`);
      s.style.setProperty('--dy', `${Math.sin(a) * dist}px`);
      s.style.background = colors[i % colors.length];
      ring.appendChild(s);
      s.addEventListener('animationend', () => s.remove());
    }
  }

  // ---------------------------------------------------------------------------
  // Interactions
  // ---------------------------------------------------------------------------
  async function addTask(text) {
    text = text.trim();
    if (!text) return;
    state.tasks.push({ id: Date.now() + Math.floor(Math.random() * 1000), text, days: ALL_DAYS.slice(), created: today });
    syncDue();
    await save();
    render();
    bodyEl.querySelector('.dl-form input')?.focus();
  }

  async function toggle(id) {
    const entry = state.log[today] || { done: [], due: todaysTasks().length };
    const wasPerfect = isPerfectToday();
    entry.done = entry.done.includes(id) ? entry.done.filter((x) => x !== id) : [...entry.done, id];
    state.log[today] = entry;
    await save();
    render();
    if (!wasPerfect && isPerfectToday()) celebrate();
  }

  function isPerfectToday() {
    const due = todaysTasks();
    const done = new Set(doneOn(today));
    return due.length > 0 && due.every((t) => done.has(t.id));
  }

  async function commitEdits() {
    bodyEl.querySelectorAll('.dl-item.editing').forEach((li) => {
      const t = state.tasks.find((x) => x.id === Number(li.dataset.id));
      const val = li.querySelector('.dl-edit-text')?.value.trim();
      if (t && val) t.text = val;
    });
    syncDue();
    await save();
  }

  editBtn.addEventListener('click', async () => {
    if (editing) await commitEdits();
    editing = !editing;
    editBtn.textContent = editing ? 'Done' : 'Edit';
    editBtn.classList.toggle('active', editing);
    render();
  });

  bodyEl.addEventListener('submit', (e) => {
    const form = e.target.closest('[data-dl-form]');
    if (!form) return;
    e.preventDefault();
    addTask(form.text.value);
  });

  bodyEl.addEventListener('click', async (e) => {
    const suggest = e.target.closest('[data-dl-suggest]');
    if (suggest) return addTask(suggest.dataset.dlSuggest);

    const li = e.target.closest('.dl-item');
    const id = Number(li?.dataset.id);
    if (!li) return;

    if (!editing) {
      // The whole row toggles, not just the circle
      if (!li.classList.contains('off')) toggle(id);
      return;
    }

    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    const chip = e.target.closest('[data-dl-day]');
    const move = e.target.closest('[data-dl-move]');
    if (chip) {
      const days = (task.days || ALL_DAYS).slice();
      const i = Number(chip.dataset.dlDay);
      days[i] = !days[i];
      if (!days.some(Boolean)) return; // keep at least one day
      task.days = days;
      chip.classList.toggle('on', days[i]);
      chip.setAttribute('aria-pressed', String(days[i]));
      syncDue();
      await save();
    } else if (move) {
      await commitEdits();
      const from = state.tasks.indexOf(task);
      const to = from + Number(move.dataset.dlMove);
      if (to < 0 || to >= state.tasks.length) return;
      state.tasks.splice(from, 1);
      state.tasks.splice(to, 0, task);
      await save();
      render();
    } else if (e.target.closest('[data-dl-del]')) {
      await commitEdits();
      state.tasks = state.tasks.filter((t) => t.id !== id);
      if (state.log[today]) state.log[today].done = state.log[today].done.filter((x) => x !== id);
      syncDue();
      await save();
      if (!state.tasks.length) {
        editing = false;
        editBtn.textContent = 'Edit';
        editBtn.classList.remove('active');
      }
      render();
    }
  });

  bodyEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.classList.contains('dl-edit-text')) {
      e.preventDefault();
      e.target.blur();
      commitEdits();
    }
  });

  new ResizeObserver(layout).observe(cardEl);

  // Midnight rollover: a new day key means a fresh, empty checklist
  function tick() {
    const key = dayKey();
    if (key !== today) {
      today = key;
      lastPct = -1;
      syncDue();
      if (!editing) render();
      return;
    }
    const node = bodyEl.querySelector('[data-dl="reset"]');
    if (node) node.textContent = `Resets in ${resetIn()}`;
  }
  setInterval(tick, 20000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') tick();
  });
}
