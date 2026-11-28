import { Storage, escapeHtml } from './storage.js';

// Weather data from Open-Meteo (free, no API key, CORS-enabled).
const PREFS_KEY = 'auraWeatherPrefs'; // { place: { name, lat, lon }, unit: 'c' | 'f' }
const CACHE_KEY = 'auraWeatherCache'; // { key, fetchedAt, data }
const CACHE_TTL_MS = 30 * 60 * 1000;

// Minimal line icons (stroke = currentColor) so they follow the theme
const ICONS = {
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  partly: '<path d="M8.5 3.8v1.6M3.3 9h1.6M4.8 5.3l1.1 1.1M12.2 5.3l-1.1 1.1"/><path d="M11.4 9.6a3.4 3.4 0 0 0-6.2 1.9"/><path d="M8 20h9.5a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6 1.2A2.9 2.9 0 0 0 8 20z"/>',
  cloud: '<path d="M7 19h10.5a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.4 12.3 3.4 3.4 0 0 0 7 19z"/>',
  fog: '<path d="M6.5 13.5a3.4 3.4 0 0 1 .3-6.7 5.5 5.5 0 0 1 10.6 1.5"/><path d="M4 16h16M6 19.5h12"/>',
  drizzle: '<path d="M7 15h10.5a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.4 8.3 3.4 3.4 0 0 0 7 15z"/><path d="M9 18v1.5M13 18v1.5M17 18v1.5"/>',
  rain: '<path d="M7 14h10.5a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.4 7.3 3.4 3.4 0 0 0 7 14z"/><path d="M8.5 17l-1 3M12.5 17l-1 3M16.5 17l-1 3"/>',
  snow: '<path d="M7 14h10.5a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.4 7.3 3.4 3.4 0 0 0 7 14z"/><path d="M8 18h.01M12 20h.01M16 18h.01M10 21.5h.01M14 21.5h.01" stroke-width="2.6"/>',
  storm: '<path d="M7 14h10.5a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.4 7.3 3.4 3.4 0 0 0 7 14z"/><path d="M12.5 14.5l-2 3.5h3l-2 3.5"/>'
};

function icon(name, cls = 'wx-icon') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.cloud}</svg>`;
}

// WMO weather interpretation codes → label + icon
function describe(code, isDay = 1) {
  if (code === 0) return { label: 'Clear', icon: isDay ? 'sun' : 'moon' };
  if (code === 1) return { label: 'Mostly clear', icon: isDay ? 'sun' : 'moon' };
  if (code === 2) return { label: 'Partly cloudy', icon: 'partly' };
  if (code === 3) return { label: 'Cloudy', icon: 'cloud' };
  if (code === 45 || code === 48) return { label: 'Fog', icon: 'fog' };
  if (code >= 51 && code <= 57) return { label: 'Drizzle', icon: 'drizzle' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label: code >= 80 ? 'Showers' : 'Rain', icon: 'rain' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: 'Snow', icon: 'snow' };
  if (code >= 95) return { label: 'Thunderstorm', icon: 'storm' };
  return { label: 'Cloudy', icon: 'cloud' };
}

const toUnit = (c, unit) => (unit === 'f' ? Math.round((c * 9) / 5 + 32) : Math.round(c));

async function geocode(query) {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.searchParams.set('name', query);
  url.searchParams.set('count', '1');
  url.searchParams.set('format', 'json');
  const res = await fetch(url);
  if (!res.ok) throw new Error('Location lookup failed');
  const json = await res.json();
  const hit = json.results?.[0];
  if (!hit) throw new Error(`No place found for “${query}”`);
  return { name: hit.name, lat: hit.latitude, lon: hit.longitude };
}

async function fetchForecast(place) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', String(place.lat));
  url.searchParams.set('longitude', String(place.lon));
  url.searchParams.set(
    'current',
    'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day'
  );
  url.searchParams.set('daily', 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max');
  url.searchParams.set('timezone', 'auto');
  url.searchParams.set('forecast_days', '6');
  const res = await fetch(url);
  if (!res.ok) throw new Error('Weather service unavailable');
  return res.json();
}

export function initWeather() {
  const cardEl = document.querySelector('[data-widget-id="weather"]');
  const bodyEl = document.getElementById('wx-body');
  const placeBtn = document.getElementById('btn-wx-place');
  const refreshBtn = document.getElementById('btn-wx-refresh');

  let prefs = { place: null, unit: 'c' };
  let data = null;
  let loading = false;
  let errorMsg = '';
  let showSetup = false;

  Promise.all([Storage.get(PREFS_KEY, null), Storage.get(CACHE_KEY, null)]).then(([savedPrefs, cache]) => {
    if (savedPrefs) prefs = { ...prefs, ...savedPrefs };
    if (cache && prefs.place && cache.key === placeKey(prefs.place)) data = cache.data;
    render();
    refresh(false);
  });

  function placeKey(p) {
    return `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`;
  }

  async function refresh(force) {
    if (!prefs.place || loading) return;
    const cache = await Storage.get(CACHE_KEY, null);
    const fresh = cache && cache.key === placeKey(prefs.place) && Date.now() - cache.fetchedAt < CACHE_TTL_MS;
    if (fresh && !force) {
      data = cache.data;
      render();
      return;
    }
    loading = true;
    errorMsg = '';
    refreshBtn.classList.add('spinning');
    try {
      data = await fetchForecast(prefs.place);
      await Storage.set(CACHE_KEY, { key: placeKey(prefs.place), fetchedAt: Date.now(), data });
    } catch (err) {
      errorMsg = data ? '' : err.message || 'Could not load weather';
    } finally {
      loading = false;
      refreshBtn.classList.remove('spinning');
      render();
    }
  }

  async function setPlace(place) {
    prefs.place = place;
    showSetup = false;
    data = null;
    await Storage.set(PREFS_KEY, prefs);
    render();
    await refresh(true);
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  function render() {
    if (!prefs.place || showSetup) {
      renderSetup();
      return;
    }
    if (!data) {
      bodyEl.innerHTML = errorMsg
        ? `<div class="wx-message"><p>${escapeHtml(errorMsg)}</p><button type="button" class="pill-btn" data-wx-action="retry">Try again</button></div>`
        : `<div class="wx-message"><div class="wx-loader"></div><p>Loading weather…</p></div>`;
      return;
    }

    const cur = data.current;
    const daily = data.daily;
    const unit = prefs.unit;
    const now = describe(cur.weather_code, cur.is_day);
    const rainToday = daily.precipitation_probability_max?.[0];

    const days = daily.time.slice(0, 5).map((iso, i) => {
      const d = describe(daily.weather_code[i], 1);
      const name =
        i === 0 ? 'Today' : new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' });
      return `
        <div class="wx-day">
          <span class="wx-day-name">${escapeHtml(name)}</span>
          ${icon(d.icon, 'wx-day-icon')}
          <span class="wx-day-temps"><strong>${toUnit(daily.temperature_2m_max[i], unit)}°</strong><span>${toUnit(daily.temperature_2m_min[i], unit)}°</span></span>
        </div>`;
    });

    bodyEl.innerHTML = `
      <div class="wx-main">
        <div class="wx-now">
          ${icon(now.icon, 'wx-now-icon')}
          <button type="button" class="wx-temp" data-wx-action="unit" title="Switch °C / °F">${toUnit(cur.temperature_2m, unit)}°<span class="wx-unit">${unit.toUpperCase()}</span></button>
          <div class="wx-meta">
            <span class="wx-cond">${escapeHtml(now.label)}</span>
            <span class="wx-place" title="${escapeHtml(prefs.place.name)}">${escapeHtml(prefs.place.name)}</span>
          </div>
        </div>
        <div class="wx-forecast">${days.join('')}</div>
      </div>
      <div class="wx-stats">
        <div class="wx-stat"><strong>${toUnit(cur.apparent_temperature, unit)}°</strong><span>feels like</span></div>
        <div class="wx-stat"><strong>${Math.round(cur.wind_speed_10m)}</strong><span>km/h wind</span></div>
        <div class="wx-stat"><strong>${Math.round(cur.relative_humidity_2m)}%</strong><span>humidity</span></div>
        <div class="wx-stat"><strong>${rainToday ?? '–'}%</strong><span>rain chance</span></div>
      </div>
    `;
  }

  function renderSetup() {
    const canCancel = Boolean(prefs.place);
    bodyEl.innerHTML = `
      <form class="wx-setup" data-wx-form>
        <p class="wx-setup-title">Show weather for</p>
        <div class="wx-setup-row">
          <input class="input-glass" name="city" type="text" placeholder="City, e.g. Hyderabad" autocomplete="off" />
          <button class="btn-accent-sm" type="submit">Set</button>
        </div>
        <div class="wx-setup-row wx-setup-alt">
          <button type="button" class="pill-btn" data-wx-action="locate">◎ Use my location</button>
          ${canCancel ? '<button type="button" class="pill-btn" data-wx-action="cancel">Cancel</button>' : ''}
        </div>
        <p class="wx-setup-error ${errorMsg ? '' : 'hidden'}">${escapeHtml(errorMsg)}</p>
      </form>
    `;
  }

  // ---------------------------------------------------------------------------
  // Interactions
  // ---------------------------------------------------------------------------
  bodyEl.addEventListener('submit', async (e) => {
    const form = e.target.closest('[data-wx-form]');
    if (!form) return;
    e.preventDefault();
    const query = form.city.value.trim();
    if (!query) return;
    try {
      errorMsg = '';
      await setPlace(await geocode(query));
    } catch (err) {
      errorMsg = err.message || 'Location lookup failed';
      showSetup = true;
      render();
    }
  });

  bodyEl.addEventListener('click', async (e) => {
    const action = e.target.closest('[data-wx-action]')?.dataset.wxAction;
    if (!action) return;
    if (action === 'unit') {
      prefs.unit = prefs.unit === 'c' ? 'f' : 'c';
      await Storage.set(PREFS_KEY, prefs);
      render();
    } else if (action === 'retry') {
      refresh(true);
    } else if (action === 'cancel') {
      showSetup = false;
      errorMsg = '';
      render();
    } else if (action === 'locate') {
      if (!navigator.geolocation) return;
      e.target.textContent = 'Locating…';
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          errorMsg = '';
          setPlace({ name: 'My location', lat: pos.coords.latitude, lon: pos.coords.longitude });
        },
        () => {
          errorMsg = 'Location access was blocked. Type a city instead.';
          render();
        },
        { timeout: 10000, maximumAge: 30 * 60 * 1000 }
      );
    }
  });

  placeBtn.addEventListener('click', () => {
    showSetup = !showSetup || !prefs.place;
    errorMsg = '';
    render();
    if (showSetup) bodyEl.querySelector('input[name="city"]')?.focus();
  });

  refreshBtn.addEventListener('click', () => refresh(true));

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !cardEl.classList.contains('hidden-widget')) refresh(false);
  });
}
