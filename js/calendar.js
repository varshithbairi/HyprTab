// Month calendar. Week starts Monday. Cells scale with the widget's size;
// when the widget is very small it collapses to a single "today" card.

const sameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function initCalendar() {
  const cardEl = document.querySelector('[data-widget-id="calendar"]');
  const bodyEl = document.getElementById('cal-body');
  const titleEl = document.getElementById('cal-title');
  const prevBtn = document.getElementById('btn-cal-prev');
  const nextBtn = document.getElementById('btn-cal-next');

  const today = () => new Date();
  let view = new Date(today().getFullYear(), today().getMonth(), 1);
  let lastDayKey = today().toDateString();

  const weekdayNames = Array.from({ length: 7 }, (_, i) =>
    // 2024-01-01 was a Monday
    new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'narrow' })
  );

  function render() {
    const now = today();
    const isCurrentMonth = view.getFullYear() === now.getFullYear() && view.getMonth() === now.getMonth();
    titleEl.textContent = view.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    titleEl.classList.toggle('off-month', !isCurrentMonth);
    titleEl.title = isCurrentMonth ? '' : 'Back to this month';

    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    const weeks = Math.ceil((offset + daysInMonth) / 7);

    const cells = [];
    for (let i = 0; i < weeks * 7; i++) {
      const d = new Date(view.getFullYear(), view.getMonth(), 1 - offset + i);
      const classes = ['cal-day'];
      if (d.getMonth() !== view.getMonth()) classes.push('outside');
      if (sameDay(d, now)) classes.push('today');
      const dow = (d.getDay() + 6) % 7;
      if (dow >= 5) classes.push('weekend');
      cells.push(`<span class="${classes.join(' ')}" title="${d.toDateString()}">${d.getDate()}</span>`);
    }

    bodyEl.innerHTML = `
      <div class="cal-today-card">
        <span class="cal-today-dow">${now.toLocaleDateString(undefined, { weekday: 'long' })}</span>
        <span class="cal-today-num">${now.getDate()}</span>
        <span class="cal-today-month">${now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span>
      </div>
      <div class="cal-grid" style="--cal-weeks:${weeks}">
        ${weekdayNames.map((n, i) => `<span class="cal-dow${i >= 5 ? ' weekend' : ''}">${n}</span>`).join('')}
        ${cells.join('')}
      </div>
    `;
    layout();
  }

  // Size cells to fill the available area; collapse to the today card when tiny
  function layout() {
    const w = bodyEl.clientWidth;
    const h = bodyEl.clientHeight;
    if (!w || !h) return;
    const grid = bodyEl.querySelector('.cal-grid');
    const weeks = Number(grid?.style.getPropertyValue('--cal-weeks')) || 6;
    const cell = Math.min(w / 7, h / (weeks + 0.8));
    const compact = cell < 17;
    cardEl.toggleAttribute('data-cal-compact', compact);
    bodyEl.style.setProperty('--cal-cell', `${Math.floor(Math.min(cell, 56))}px`);
  }

  function shift(months) {
    view = new Date(view.getFullYear(), view.getMonth() + months, 1);
    render();
  }

  prevBtn.addEventListener('click', () => shift(-1));
  nextBtn.addEventListener('click', () => shift(1));
  titleEl.addEventListener('click', () => {
    view = new Date(today().getFullYear(), today().getMonth(), 1);
    render();
  });
  new ResizeObserver(layout).observe(bodyEl);

  // Roll over at midnight (checked once a minute; cheap)
  setInterval(() => {
    const key = today().toDateString();
    if (key !== lastDayKey) {
      lastDayKey = key;
      render();
    }
  }, 60 * 1000);

  render();
}
