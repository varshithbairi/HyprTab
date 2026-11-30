// Year Progress: a live percentage of the year (ticks every second), the
// number of days left, and 12 month bars (the current one partly filled).
const DAY = 86400000;

export function initYearProgress() {
  const cardEl = document.querySelector('[data-widget-id="yearprogress"]');
  if (!cardEl) return;
  const yearEl = document.getElementById('yp-year');
  const pctEl = document.getElementById('yp-pct');
  const intEl = pctEl.querySelector('b');
  const decEl = pctEl.querySelector('span');
  const leftEl = document.getElementById('yp-left');
  const monthsEl = document.getElementById('yp-months');
  const labelsEl = document.getElementById('yp-labels');

  let timer = null;
  let builtFor = -1; // year the month bars were built for
  let lastMonthKey = '';

  function buildMonths(year) {
    builtFor = year;
    monthsEl.innerHTML = Array.from({ length: 12 }, () => '<div class="yp-m"><i></i></div>').join('');
    labelsEl.innerHTML = Array.from({ length: 12 }, (_, m) =>
      `<span>${new Date(year, m, 1).toLocaleDateString(undefined, { month: 'narrow' })}</span>`
    ).join('');
  }

  function update() {
    const now = new Date();
    const y = now.getFullYear();
    const start = new Date(y, 0, 1);
    const end = new Date(y + 1, 0, 1);
    if (builtFor !== y) buildMonths(y);

    // Live percentage: more decimals when there's room for them
    const pct = ((now - start) / (end - start)) * 100;
    const decimals = cardEl.dataset.ypTier === 'xs' ? 2 : 5;
    const [whole, frac] = pct.toFixed(decimals).split('.');
    if (intEl.textContent !== whole) intEl.textContent = whole;
    decEl.textContent = `.${frac}`;

    // Days left, counting by calendar date (DST-safe)
    const totalDays = Math.round((end - start) / DAY);
    const dayIdx = Math.round((new Date(y, now.getMonth(), now.getDate()) - start) / DAY);
    const left = totalDays - dayIdx - 1;
    const leftText = left === 0 ? 'Last day of the year' : `${left} day${left === 1 ? '' : 's'} left`;
    if (leftEl.textContent !== leftText) leftEl.textContent = leftText;
    yearEl.textContent = String(y);
    cardEl.title = `${y}: day ${dayIdx + 1} of ${totalDays} · ${left} days left`;

    // Month bars: only need to change a few times a day
    const monthKey = `${y}-${now.getMonth()}-${now.getDate()}-${now.getHours()}`;
    if (monthKey !== lastMonthKey) {
      lastMonthKey = monthKey;
      const m = now.getMonth();
      const mStart = new Date(y, m, 1);
      const mEnd = new Date(y, m + 1, 1);
      const partial = (now - mStart) / (mEnd - mStart);
      [...monthsEl.children].forEach((bar, i) => {
        const fill = i < m ? 1 : i === m ? partial : 0;
        bar.firstElementChild.style.height = `${(fill * 100).toFixed(1)}%`;
        bar.classList.toggle('current', i === m);
      });
      [...labelsEl.children].forEach((lbl, i) => lbl.classList.toggle('current', i === m));
    }
  }

  // Tiers: lg = header + % + days left + bars + month letters · sm = no header or
  // letters · xs = just the %. Wide & short widgets put the bars beside the number.
  new ResizeObserver(() => {
    const w = cardEl.clientWidth;
    const h = cardEl.clientHeight;
    if (!w || !h) return;
    const tier = h < 58 || w < 130 ? 'xs' : h < 150 ? 'sm' : 'lg';
    cardEl.dataset.ypTier = tier;
    cardEl.toggleAttribute('data-yp-wide', tier !== 'xs' && w / h > 2.6);
    update();
  }).observe(cardEl);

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
  start();
}
