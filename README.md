# HyprTab

A customizable, local-first New Tab dashboard extension inspired by **Hyprland** dynamic window tiling. Arrange 13 adaptive widgets with snap tiling or free placement, save named layout snapshots, switch themes, and keep your bookmarks, tasks, notes, activity, and system metrics in one clean screen — with zero build steps or external accounts.

---

## Supported Browsers & Recommendations

HyprTab is built on **Chrome Extension Manifest V3** and uses Chromium extension APIs (`chrome.bookmarks`, `chrome.system.cpu`, `chrome.system.memory`, `chrome.storage`, `chrome.tabs`, `chrome.idle`, `chrome.alarms`, and `/_favicon/`).

| Browser | Support | Extensions Page | Notes |
| --- | --- | --- | --- |
| **Google Chrome** (Desktop) | **Recommended** | `chrome://extensions` | Full native support across Windows, macOS, and Linux. |
| **Brave** (Desktop) | **Recommended** | `brave://extensions` | Full support for all widgets and system APIs. |
| **Microsoft Edge** (Desktop) | Supported | `edge://extensions` | Click **Keep changes** when Edge prompts to confirm the New Tab override on first launch. |
| **Vivaldi** (Desktop) | Supported | `vivaldi://extensions` | Enable **Settings → Tabs → New Tab Page → Controlled by Extension** after loading. |
| **Opera / Other Chromium Desktop** | Supported | `opera://extensions` *(or browser equivalent)* | Works on modern Chromium-based desktop browsers (v114+ recommended). |
| **Firefox / Safari / Mobile** | Not supported | — | Relies on Chromium-only `chrome.system.*` and `/_favicon/` APIs; desktop extensions are not supported on mobile Chrome. |

### Recommended Setup
- **Best browser choices:** **Google Chrome** or **Brave** (Desktop) for zero extra configuration.
- **Recommended viewport:** Desktop / laptop display (`1280×720` or larger; `1920×1080`+ ideal when showing all 13 widgets at once).
- **Recommended layout mode:** Keep **Layout: Snap** (Hyprland-style tiling) enabled if you want widgets to fill the screen cleanly and resize together; switch to **Layout: Free** when you want overlapping or arbitrary gaps.
- **Recommended storage habit:** Move the extension folder to a **permanent location** on your computer (e.g., `Documents/HyprTab`) **before** loading it in your browser — deleting or moving the folder later disables the extension.
- **Recommended backup:** Use **Edit → Layouts ▾** to save snapshots before experimenting with major widget rearrangements.

---

## Installation (Load Unpacked)

No Node.js, npm, or build tools are required.

1. **Get the files:**
   - Clone with Git:
     ```bash
     git clone https://github.com/varshithbairi/HyprTab.git
     ```
   - **Or** click **Code → Download ZIP** on GitHub, extract it, and place the extracted `HyprTab` folder in a permanent folder.
2. **Open your browser's Extensions page:**
   - Chrome: `chrome://extensions`
   - Brave: `brave://extensions`
   - Edge: `edge://extensions`
3. Turn **Developer mode** **ON** (usually top-right).
4. Click **Load unpacked** and select the `HyprTab` folder (the folder containing `manifest.json`).
5. Open a **New Tab** (`Ctrl+T` / `Cmd+T`).
   - *Microsoft Edge users:* Click **Keep changes** if prompted about the New Tab page override.
   - *Vivaldi users:* Go to **Settings → Tabs → New Tab Page** and choose **Controlled by Extension**.

> **Tip:** To keep the browser address bar focused when you press `Ctrl+T` / `Ctrl+N`, HyprTab intentionally avoids auto-focusing any input inside the page on load.

---

## Widgets Overview

HyprTab includes **13 widgets**, all resizable and toggleable:

1. **Bookmarks** — Displays your Chrome bookmarks newest-first alongside top-level folders. Drag items to reorder, right-click to edit or delete, and optionally pin newly created bookmarks to the front of your bookmark bar (*Edit → Appearance ▾*).
2. **Search Bar** — Type a search query or enter a URL/domain (`github.com`, `localhost:3000`) directly. Click the engine icon to switch between **Search engines** (Google, Bing, DuckDuckGo, Brave, Yahoo, Ecosia), **AI** (ChatGPT, Perplexity, Claude), and **Platforms** (YouTube, Wikipedia, Reddit, GitHub, Amazon, Maps). Press `Shift+Enter` or `Ctrl/Cmd+Enter` to open results in a new tab.
3. **Clock** — Digital clock with a live seconds ring, `12H / 24H` toggle, full date, local timezone badge, and time-of-day greeting in the top bar.
4. **Analog Clock** — Vector SVG clock face that scales smoothly with its tile size and hides numerals/date automatically when resized compact.
5. **Weather** — Current conditions and 5-day forecast powered by [Open-Meteo](https://open-meteo.com/) (**no API key required**). Set a city by name or click **Use my location**, click the temperature to switch `°C / °F`, and enjoy 30-minute local caching.
6. **Calendar** — Monday-start monthly calendar with month navigation (`‹` / `›`), click the month title to jump back to today, and an automatic "Today" card mode when resized small.
7. **System** — Live CPU utilization gauge + history sparkline and core count (`chrome.system.cpu`), RAM usage (`chrome.system.memory`), and thermal readout (hardware sensor where exposed by the OS, or estimated thermal fallback).
8. **Browser Activity** — Tracks time spent and visit counts per domain locally (up to 90 days retention, pausing after 60 seconds of idle time). Filter by **Today / This Week / This Month / All** and sort by **Visits** or **Time**.
9. **Notes** — Multi-tab persistent notepad with live word/character count and automatic saving across sessions.
10. **To-Do List** — Quick task checklist with a completion progress bar and one-click **Clear Done**.
11. **Quick Links** — Auto-fitting square site shortcut tiles with crisp favicons and letter-avatar fallbacks. Click **+ Site** to add, **Edit** (or right-click any tile) to modify or delete, synced automatically across open tabs.
12. **Photo Frame** — Drag-and-drop or upload multiple photos (compressed to WebP and stored locally in IndexedDB), complete with captions, slideshow controls, and **Cover / Contain** toggle.
13. **Countdown** — Count down to any target date and time with an adaptive dot-matrix progress grid (automatically scaling dots by days, weeks, or months to fit the tile).

---

## Customizing Layout, Themes & Appearance

### Arrange & Resize Widgets
Click **Edit** in the top-right corner to enter Customize Mode:
- **Layout: Snap (Hyprland-inspired Tiling):**
  - Drag shared borders or corners between aligned widgets to resize adjacent tiles together.
  - Drag a widget by its **`⋮⋮`** handle and drop it onto the center of another widget to **swap** them, or drop near a **top / bottom / left / right edge** to **split** that slot.
- **Layout: Free:**
  - Switch via the **Layout: Snap** pill in the edit banner to move and resize widgets anywhere on an `8px` snap canvas without disturbing neighbors.
- **Show / Hide Widgets:** Open **Widgets ▾** (or click `✕` on any widget while in Edit mode) to toggle individual widgets on or off. In Snap mode, neighboring tiles automatically expand to fill removed widgets.
- **Saved Layouts (`Layouts ▾`):** Save named layout snapshots (storing mode, positions, and visible widgets), apply or update saved presets anytime, or click **↺ Restore default layout**.

### Themes & Visual Styling
- **Themes dropdown:** Switch instantly between 5 built-in themes:
  - **Obsidian Glass** *(default dark)*
  - **Solaris Light** *(warm light)*
  - **Emerald Cyber**
  - **Nordic Frost**
  - **Crimson Sunset**
- **Appearance (`Edit → Appearance ▾`):**
  - Pick a custom **Accent Color** (or reset to theme default).
  - Upload a **Background Wallpaper** (stored locally in IndexedDB) and tune **Wallpaper Blur** (`0–30px`) and **Card Opacity** (`35–95%`).

---

## Privacy & Permissions

All notes, to-dos, quick links, saved layouts, activity logs, wallpapers, and photos are stored **locally on your device** using `chrome.storage.local` and browser `IndexedDB`.

| Permission | Why it is requested |
| --- | --- |
| `bookmarks` | Reads and edits bookmarks in the Bookmarks widget. |
| `storage` | Saves preferences, notes, to-dos, quick links, layouts, weather cache, and activity logs locally. |
| `tabs`, `idle`, `alarms` | Measures active domain time/visits accurately and pauses tracking when idle (`background.js`). |
| `favicon` | Loads crisp website icons via Chromium's local `/_favicon/` service for Bookmarks, Search, Quick Links, and Browser Activity. |
| `system.cpu`, `system.memory` | Reads live CPU usage, core count, and RAM stats for the System widget. |

**External requests:**
- **Weather widget** (only when a location is configured): requests forecast and geocoding data from `api.open-meteo.com` and `geocoding-api.open-meteo.com`.
- **Search Bar**: navigates directly to the search URL of whichever search engine you choose upon submitting a query.

---

## Updating & Troubleshooting

- **Updating:** Run `git pull` (or replace the folder with the latest download), open `chrome://extensions`, and click the **Reload (↻)** icon on the HyprTab card. Your saved settings, notes, tasks, and photos remain intact.
- **Layout looks crowded on a small window:** Hide widgets you don't need via **Edit → Widgets ▾**, or save a dedicated compact snapshot in **Edit → Layouts ▾**.
- **System widget shows `Est. thermal`:** On Windows and many desktop systems, Chrome does not expose hardware CPU temperature sensors to extensions, so HyprTab displays an estimated thermal value based on CPU load.
- **Weather location not working:** If **Use my location** is blocked by browser privacy settings, type your city name directly in the Weather setup box instead.
