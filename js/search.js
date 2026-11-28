import { Storage, getFaviconUrl, escapeHtml } from './storage.js';

const STORAGE_KEY = 'auraSearchEngine';

const GROUPS = [
  {
    label: 'Search engines',
    items: [
      { id: 'google', name: 'Google', home: 'https://www.google.com', url: 'https://www.google.com/search?q=' },
      { id: 'bing', name: 'Bing', home: 'https://www.bing.com', url: 'https://www.bing.com/search?q=' },
      { id: 'duckduckgo', name: 'DuckDuckGo', home: 'https://duckduckgo.com', url: 'https://duckduckgo.com/?q=' },
      { id: 'brave', name: 'Brave', home: 'https://search.brave.com', url: 'https://search.brave.com/search?q=' },
      { id: 'yahoo', name: 'Yahoo', home: 'https://search.yahoo.com', url: 'https://search.yahoo.com/search?p=' },
      { id: 'ecosia', name: 'Ecosia', home: 'https://www.ecosia.org', url: 'https://www.ecosia.org/search?q=' }
    ]
  },
  {
    label: 'AI',
    items: [
      { id: 'chatgpt', name: 'ChatGPT', home: 'https://chatgpt.com', url: 'https://chatgpt.com/?q=' },
      { id: 'perplexity', name: 'Perplexity', home: 'https://www.perplexity.ai', url: 'https://www.perplexity.ai/search?q=' },
      { id: 'claude', name: 'Claude', home: 'https://claude.ai', url: 'https://claude.ai/new?q=' }
    ]
  },
  {
    label: 'Platforms',
    items: [
      { id: 'youtube', name: 'YouTube', home: 'https://www.youtube.com', url: 'https://www.youtube.com/results?search_query=' },
      { id: 'wikipedia', name: 'Wikipedia', home: 'https://en.wikipedia.org', url: 'https://en.wikipedia.org/w/index.php?search=' },
      { id: 'reddit', name: 'Reddit', home: 'https://www.reddit.com', url: 'https://www.reddit.com/search/?q=' },
      { id: 'github', name: 'GitHub', home: 'https://github.com', url: 'https://github.com/search?q=' },
      { id: 'amazon', name: 'Amazon', home: 'https://www.amazon.com', url: 'https://www.amazon.com/s?k=' },
      { id: 'maps', name: 'Maps', home: 'https://maps.google.com', url: 'https://www.google.com/maps/search/' }
    ]
  }
];

const ENGINES = GROUPS.flatMap((g) => g.items);

function engineIcon(engine) {
  const fav = getFaviconUrl(engine.home, 32);
  const letter = escapeHtml(engine.name.charAt(0));
  return fav
    ? `<img src="${escapeHtml(fav)}" alt="" decoding="async" />`
    : `<span class="srch-letter">${letter}</span>`;
}

// "example.com", "localhost:3000", "https://x.y/z" → open directly instead of searching
function asDirectUrl(text) {
  if (/\s/.test(text)) return null;
  if (/^https?:\/\//i.test(text)) return text;
  if (/^localhost(:\d+)?(\/|$)/i.test(text)) return `http://${text}`;
  if (/^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(:\d+)?(\/\S*)?$/i.test(text)) return `https://${text}`;
  return null;
}

export function initSearch() {
  const formEl = document.getElementById('srch-form');
  const inputEl = document.getElementById('srch-input');
  const engineBtn = document.getElementById('srch-engine-btn');
  const engineIconEl = document.getElementById('srch-engine-icon');
  const menuEl = document.getElementById('srch-menu');

  let engine = ENGINES[0];

  Storage.get(STORAGE_KEY, 'google').then((id) => {
    engine = ENGINES.find((e) => e.id === id) || ENGINES[0];
    applyEngine();
  });

  function applyEngine() {
    engineIconEl.innerHTML = engineIcon(engine);
    engineBtn.title = `Searching with ${engine.name} — click to change`;
    inputEl.placeholder = `Search ${engine.name} or type a URL`;
  }

  function renderMenu() {
    menuEl.innerHTML = GROUPS.map(
      (g) => `
        <div class="srch-group">
          <div class="srch-group-label">${escapeHtml(g.label)}</div>
          <div class="srch-group-items">
            ${g.items
              .map(
                (e) => `
              <button type="button" class="srch-option${e.id === engine.id ? ' active' : ''}" data-engine="${e.id}" role="menuitemradio" aria-checked="${e.id === engine.id}">
                <span class="srch-opt-icon">${engineIcon(e)}</span>
                <span class="srch-opt-name">${escapeHtml(e.name)}</span>
              </button>`
              )
              .join('')}
          </div>
        </div>`
    ).join('');
  }

  function positionMenu() {
    const r = formEl.getBoundingClientRect();
    const width = Math.min(Math.max(r.width, 300), 460, window.innerWidth - 16);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
    menuEl.style.width = `${width}px`;
    menuEl.style.left = `${left}px`;
    // Open below; flip above if it would run off the bottom of the viewport
    menuEl.style.top = '0px';
    const menuH = menuEl.offsetHeight;
    const below = r.bottom + 6;
    menuEl.style.top = `${below + menuH > window.innerHeight - 8 ? Math.max(8, r.top - menuH - 6) : below}px`;
  }

  function openMenu() {
    renderMenu();
    menuEl.classList.remove('hidden');
    engineBtn.setAttribute('aria-expanded', 'true');
    positionMenu();
    menuEl.querySelector('.srch-option.active')?.focus();
  }

  function closeMenu(focusInput = false) {
    if (menuEl.classList.contains('hidden')) return;
    menuEl.classList.add('hidden');
    engineBtn.setAttribute('aria-expanded', 'false');
    if (focusInput) inputEl.focus();
  }

  engineBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (menuEl.classList.contains('hidden')) openMenu();
    else closeMenu();
  });

  menuEl.addEventListener('click', async (e) => {
    const opt = e.target.closest('.srch-option');
    if (!opt) return;
    engine = ENGINES.find((x) => x.id === opt.dataset.engine) || engine;
    applyEngine();
    closeMenu(true);
    await Storage.set(STORAGE_KEY, engine.id);
  });

  menuEl.addEventListener('keydown', (e) => {
    const opts = Array.from(menuEl.querySelectorAll('.srch-option'));
    const idx = opts.indexOf(document.activeElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      closeMenu(true);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      opts[(idx + 1) % opts.length]?.focus();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      opts[(idx - 1 + opts.length) % opts.length]?.focus();
    }
  });

  document.addEventListener('click', (e) => {
    if (!menuEl.contains(e.target) && e.target !== engineBtn) closeMenu();
  });
  window.addEventListener('resize', () => closeMenu());
  document.addEventListener('scroll', () => closeMenu(), true);

  formEl.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = inputEl.value.trim();
    if (!text) return;
    const target = asDirectUrl(text) || `${engine.url}${encodeURIComponent(text)}`;
    if (e.submitter?.dataset.newTab === 'true') {
      window.open(target, '_blank', 'noopener');
    } else {
      window.location.href = target;
    }
  });

  // Shift/Ctrl+Enter opens results in a new tab
  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.shiftKey || e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      const text = inputEl.value.trim();
      if (!text) return;
      window.open(asDirectUrl(text) || `${engine.url}${encodeURIComponent(text)}`, '_blank', 'noopener');
    }
  });
}
