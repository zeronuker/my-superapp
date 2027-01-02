---
paths:
  - "src/App.jsx"
  - "src/components/**"
  - "src/index.css"
  - "src/oxygen.css"
  - "src/freshStart.js"
---
# Shell, navigation, settings, shared components

- **Navigation is the launcher only** (the Tabs and Grouped styles, Tab position, Tab order and Default tab are gone; the
  app always opens on Home, `activeCalculator === null`; `loadSettings` deletes those old saved keys). Home = widgets, then a
  FAVOURITES row, then the groups. Favourites: a star on EVERY tile pins / unpins (`settings.favourites`, tool ids in the order
  pinned, max 6 = `MAX_FAVOURITES`, `utils/favourites.js`); a 7th pin is refused with a toast; unpinning animates the
  favourites tile out first (`.cp-launch-in.is-closing`); a pinned tool also stays in its group; the empty row shows a hint
  of the same height so Home never jumps.
  Home layout: the FAVOURITES row is a single row of 6 small tiles (3 + 3 under 700px); the groups under it are the
  old big cards in the auto-fill grid (max width 720, 2 columns on a phone), so Home scrolls like it always did. Inside a tool the bar is
  a home icon + the tool's name with a ▾ menu (`LauncherBar`) listing every tool by group, so a tool-to-tool jump is 2 taps;
  it goes through `handleSelectCalculator`, so the Duty Log's leave guard still asks first. Tool slide direction follows
  the `CALCULATORS` order. `scripts/check-fit.mjs` counts tools with `.cp-launcher-grid .cp-launch-card` (favourites
  copies live in `.cp-fav-grid`, so they are not counted twice).
  The open tool menu locks page scroll (`useScrollLock`) over a `.cp-switch-scrim` portalled into `<body>` (z 29, under
  `.cb-top-chrome`, which therefore stays positioned even on a sideways phone).
- **Settings** (`components/settings/SettingsPanel.jsx`) is the brand kit's shared `SettingsWindow`
  (`@brand/SettingsWindow`, same in every ClaudeBorne app): tabs Appearance / Widgets (id `navigation`) / Modules (id `tools`;
  incl. Prayer) / About, built from `SettingsSection` / `SettingsRow` / `Seg` / `Switch` / `Reveal`. Its colours
  come from the `--cp-*` tokens via the `.cbs` block at the end of `index.css`. Widgets holds only the
  dashboard widget switches. The tab icons live in the
  brand kit's `SettingsWindow.jsx`, so an icon fix is pushed to the brand-kit repo and the pointer bumped here.
- **Swap buttons** — `components/SwapButton.jsx` is the one swap (⇄) button; only its `.cp-swap-ic` icon spins (`liveEffects.js`).
- **Open / close arrow (`components/Chevron.jsx`)** — every section that unfolds uses it (▶ closed, turns to ▼ open). Drop-down menus and
  pick-lists keep their ▾; the currency ▲▼ are reorder buttons.
- **Mode strip (`components/ModeStrip.jsx`)** — the Calculator-style boxed tab strip, left-aligned, one even row on a phone
  (`cp-mode-*` rules in `index.css`). Used by Prayer (SOLAT/QIBLAT/FLIGHT), Satellite (CLOUD/WINDS/STORMS) and Aerodromes
  (Departure/Arrival); use it for any new sub-tabs. The Calculator and B737 Performance still carry their own copy of the markup.
- **`.cp-btn` clips its overflow (oxygen.css)**, so as a flex item it can shrink below its own text (a phone cut the Aerodromes
  "Searching…" button). Give a button beside an input `flexShrink: 0` and a `minWidth` that fits its longest label, and the
  input `minWidth: 0`.
- **Tab highlight (`components/useGlide.jsx`)** — the gliding highlight under the active tab (saved-briefing
  tabs; the `underline` option is unused since the grouped nav went) is placed from `getBoundingClientRect` converted back with the tab's
  rendered/layout width ratio, NOT from `offsetLeft`: under the app's CSS `zoom` (Settings → Text size) iPad Safari
  returns `offsetLeft` already scaled, which pushed the highlight off its tab. Onto a row's outer tabs it glides without the spring
  (`is-edge`): the bounce went ~18px past the row and made a phone scroll sideways.
- **Where a briefing opens** — from the Briefing tab (generate, saved list, cloud VIEW) it shows inside the tab
  (`briefing.inPanel`, ‹ BACK); from anywhere else (Duty Log) it is a window (`App.jsx`). A window over the tab's
  UNSAVED briefing parks it (`briefing.parked`) and `closeBriefing` brings it back.
- **Fresh start (`src/freshStart.js`)** — opening the app after it was closed (no `sessionStorage` flag) empties the
  METAR/TAF, NOTAM, SIGMET, Aerodromes, Briefing-form and Qiblat flight inputs; a reload keeps them. A new stored
  tool input must be added there.
- **Fixed header (`App.jsx`)** — the logo header and the tool bar (home icon + tool switcher, shown inside a tool only) sit in one
  `.cb-top-chrome` block (sticky, z-index 30), so they stay in view on every screen EXCEPT a phone held sideways
  (`landscape` + `max-height: 500px`, like the Duty Log's phone-landscape rule: 110 px of 390 was too much), where
  they scroll away and every offset is 0 (an iPad in landscape keeps them fixed). Its height is published as
  `--cb-chrome-h` (app pixels) and `--cb-chrome-px` (screen pixels); `--cb-top-chrome` (index.css, built from `--cb-top-chrome-base`) is what anything
  else that sticks to the top adds to its own offset (FTL result panel, Duty Log editor), and `html`'s
  `scroll-padding-top` keeps scrolled-into-view things below it. New sticky-to-top elements must use it. The
  landscape-compact pane is zoomed 0.82, so it rescales `--cb-top-chrome` from `--cb-top-chrome-base`. On a phone the block is 110 px
  inside a tool and just the header on Home; both bars must keep opaque backgrounds.
  Inside a tool, tapping the logo (`.cp-logotap`) hides the title bar: the header and the tool bar each sit in a
  `.cp-collapse` (grid rows 1fr to 0fr, animated only while `data-bar-anim` is on: the logo tap, and a move between Home and a tool, where it starts at
  the tap and lasts the whole page move; it follows Page transitions, not Animations),
  and the tool bar then also shows the logo and Settings (`.cp-rowextra`): logo, home, settings, tool menu at the far right.
  The choice is saved per device (`cp_titlebar_hidden`) and applies only inside a tool; Home always shows the full bar.
