import { initTelemetry } from './telemetry.js';
import { initBookmarks } from './bookmarks.js';
import { initActivity } from './activity.js';
import { initNotes } from './notes.js';
import { initTodos } from './todos.js';
import { initDailies } from './dailies.js';
import { initPhoto } from './photo.js';
import { initCustomizer } from './customizer.js';
import { initQuickLinks } from './quicklinks.js';
import { initSearch } from './search.js';
import { initWeather } from './weather.js';
import { initCalendar } from './calendar.js';
import { initAnalogClock } from './analog-clock.js';
import { initCountdown } from './countdown.js';
import { initDayNight } from './daynight.js';
import { initWorldClock } from './worldclock.js';
import { initYearProgress } from './yearprogress.js';
import { initMoon } from './moon.js';
import { initBattery } from './battery.js';

// Note: Intentionally do NOT call .focus() on any input on load.
// This ensures Ctrl+N / Ctrl+T keeps the cursor in the browser's URL bar.

document.addEventListener('DOMContentLoaded', async () => {
  await initCustomizer();
  initTelemetry();
  initBookmarks();
  initActivity();
  initNotes();
  initTodos();
  initDailies();
  initPhoto();
  initQuickLinks();
  initSearch();
  initWeather();
  initCalendar();
  initAnalogClock();
  initCountdown();
  initDayNight();
  initWorldClock();
  initYearProgress();
  initMoon();
  initBattery();
});
