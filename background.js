// HyprTab Background Service Worker (MV3)
// Tracks active browser usage (time spent & visit counts per domain per day)
// and optionally pins newly created bookmarks to the front of their folder.

const STORAGE_KEY_ACTIVITY = 'activityLog';
const STORAGE_KEY_SESSION = 'activeTabSession';
const STORAGE_KEY_SETTINGS = 'auraSettings';
const HEARTBEAT_ALARM = 'auraActivityHeartbeat';
const IDLE_THRESHOLD_SEC = 60;
const MAX_FLUSH_SEC = 300;
const MAX_RETENTION_DAYS = 90;

let activityQueue = Promise.resolve();

function enqueueActivity(task) {
  const run = activityQueue.then(task, task);
  activityQueue = run.catch(() => {});
  return run;
}

function getTodayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function extractDomain(url) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.hostname.replace(/^www\./i, '');
  } catch {
    return null;
  }
}

async function getSession() {
  const area = chrome.storage.session || chrome.storage.local;
  const res = await area.get(STORAGE_KEY_SESSION);
  return res[STORAGE_KEY_SESSION] || null;
}

async function setSession(session) {
  const area = chrome.storage.session || chrome.storage.local;
  if (session) {
    await area.set({ [STORAGE_KEY_SESSION]: session });
  } else {
    await area.remove(STORAGE_KEY_SESSION);
  }
}

function pruneOldDays(log) {
  const keys = Object.keys(log).sort();
  if (keys.length > MAX_RETENTION_DAYS) {
    const toRemove = keys.slice(0, keys.length - MAX_RETENTION_DAYS);
    for (const k of toRemove) delete log[k];
  }
}

async function recordTime(domain, seconds) {
  if (!domain || seconds <= 0) return;
  // Cap single-flush delta to 5 minutes to guard against sleep/suspend spikes
  const clamped = Math.min(seconds, MAX_FLUSH_SEC);
  const dayKey = getTodayKey();
  const res = await chrome.storage.local.get(STORAGE_KEY_ACTIVITY);
  const log = res[STORAGE_KEY_ACTIVITY] || {};
  if (!log[dayKey]) log[dayKey] = {};
  if (!log[dayKey][domain]) {
    log[dayKey][domain] = { timeSec: 0, visits: 1, lastVisit: Date.now() };
  } else if (log[dayKey][domain].visits === 0) {
    log[dayKey][domain].visits = 1;
  }
  log[dayKey][domain].timeSec += clamped;
  log[dayKey][domain].lastVisit = Date.now();
  pruneOldDays(log);
  await chrome.storage.local.set({ [STORAGE_KEY_ACTIVITY]: log });
}

// pageUrl: the real address that was loaded. Chrome's favicon cache is keyed by
// visited page URLs, so the widget needs one (e.g. https://www.google.com/...)
// rather than the bare domain to find the site's icon.
async function recordVisit(domain, pageUrl) {
  if (!domain) return;
  const dayKey = getTodayKey();
  const res = await chrome.storage.local.get(STORAGE_KEY_ACTIVITY);
  const log = res[STORAGE_KEY_ACTIVITY] || {};
  if (!log[dayKey]) log[dayKey] = {};
  if (!log[dayKey][domain]) {
    log[dayKey][domain] = { timeSec: 0, visits: 0, lastVisit: Date.now() };
  }
  log[dayKey][domain].visits += 1;
  log[dayKey][domain].lastVisit = Date.now();
  if (pageUrl) log[dayKey][domain].page = pageUrl;
  pruneOldDays(log);
  await chrome.storage.local.set({ [STORAGE_KEY_ACTIVITY]: log });
}

async function flushAndSwitch(newDomain) {
  const now = Date.now();
  const prev = await getSession();

  if (prev && prev.domain && prev.startedAt) {
    const diffMs = Math.max(0, now - prev.startedAt);
    const elapsedSec =
      prev.domain === newDomain ? Math.floor(diffMs / 1000) : Math.round(diffMs / 1000);

    if (elapsedSec > 0) {
      await recordTime(prev.domain, elapsedSec);
    }

    if (prev.domain === newDomain) {
      if (elapsedSec > 0) {
        const nextStart = diffMs > MAX_FLUSH_SEC * 1000 ? now : prev.startedAt + elapsedSec * 1000;
        await setSession({ domain: newDomain, startedAt: nextStart });
      }
      return;
    }
  }

  if (newDomain) {
    await setSession({ domain: newDomain, startedAt: now });
  } else {
    await setSession(null);
  }
}

async function getCurrentActiveDomain({ focusHint, idleHint } = {}) {
  if (idleHint === false || focusHint === false) {
    return null;
  }

  if (idleHint === undefined) {
    try {
      const idleState = await chrome.idle.queryState(IDLE_THRESHOLD_SEC);
      if (idleState !== 'active') return null;
    } catch {
      // Proceed if idle query is unavailable
    }
  }

  if (focusHint !== true) {
    const wins = await chrome.windows.getAll({ populate: false });
    if (!wins.some((w) => w.focused)) {
      return null;
    }
  }

  try {
    const win = await chrome.windows.getLastFocused({
      populate: true,
      windowTypes: ['normal', 'popup']
    });
    const activeTab = win?.tabs?.find((t) => t.active);
    if (activeTab) {
      return extractDomain(activeTab.url);
    }
  } catch {
    // Fallback to tabs.query below
  }

  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab ? extractDomain(tab.url) : null;
}

function syncActiveTab(hints = {}) {
  return enqueueActivity(async () => {
    try {
      const domain = await getCurrentActiveDomain(hints);
      await flushAndSwitch(domain);
    } catch {
      // Ignore transient tab/window query errors during window close
    }
  });
}

async function ensureHeartbeatAlarm() {
  if (!chrome.alarms) return;
  try {
    const existing = await chrome.alarms.get(HEARTBEAT_ALARM);
    if (!existing) {
      await chrome.alarms.create(HEARTBEAT_ALARM, { periodInMinutes: 1 });
    }
  } catch {
    // Ignore transient alarm registration errors
  }
}

chrome.tabs.onActivated.addListener(() => {
  syncActiveTab();
});

chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    const domain = extractDomain(tab.url);
    if (domain) {
      const pageUrl = tab.url.split('#')[0];
      enqueueActivity(() => recordVisit(domain, pageUrl));
    }
    if (tab.active) {
      syncActiveTab();
    }
  } else if (changeInfo.url && tab.active) {
    syncActiveTab();
  }
});

chrome.windows.onFocusChanged.addListener((windowId) => {
  syncActiveTab({ focusHint: windowId !== chrome.windows.WINDOW_ID_NONE });
});

chrome.idle.setDetectionInterval(IDLE_THRESHOLD_SEC);
chrome.idle.onStateChanged.addListener((newState) => {
  syncActiveTab({ idleHint: newState === 'active' });
});

// Periodic heartbeat every 1 minute to persist elapsed time even on long reads
ensureHeartbeatAlarm();
if (chrome.alarms?.onAlarm) {
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === HEARTBEAT_ALARM) {
      syncActiveTab();
    }
  });
}

// Optional: move newly created bookmarks to index 0 in their Chrome folder
chrome.bookmarks.onCreated.addListener(async (id, bookmark) => {
  try {
    const res = await chrome.storage.local.get(STORAGE_KEY_SETTINGS);
    const settings = res[STORAGE_KEY_SETTINGS] || {};
    if (settings.pinNewBookmarksFirst && bookmark.parentId) {
      await chrome.bookmarks.move(id, { parentId: bookmark.parentId, index: 0 });
    }
  } catch {
    // Ignore if bookmark cannot be moved
  }
});

chrome.runtime.onInstalled.addListener(() => {
  ensureHeartbeatAlarm();
  syncActiveTab();
});

chrome.runtime.onStartup.addListener(() => {
  ensureHeartbeatAlarm();
  syncActiveTab();
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'FLUSH_ACTIVITY') {
    syncActiveTab()
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
});
