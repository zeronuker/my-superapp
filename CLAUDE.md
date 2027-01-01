# CLAUDE.md

Guidance for working in this repository.

## What this is

**ClaudeBorne SuperApp** — an offline-capable PWA of aviation tools for pilots,
plus a prayer-times module. Single-page app, tabbed calculators, deployed to
Vercel (auto-deploys from `master`).

Current version: **v4.2** — driven by `src/changelog.js`'s `current: true`
entry (`currentVersion(CHANGELOG)` in `App.jsx`); also keep `package.json`'s
`version` and `README.md`'s "Current version" line in sync with it.

## Tech stack

- **React 18** + **Vite 8** (do not assume Vite 9+ APIs)
- **Zustand** for state (`src/store/calculatorStore.js`, plus a self-contained
  store inside the prayer module)
- **adhan** for prayer-time / Qibla astronomy
- **vite-plugin-pwa** (Workbox) for offline + install
- **Vitest** for unit tests (node environment, isolated config)
- No TypeScript; plain `.js` / `.jsx`. No CSS framework — styling is inline
  styles + CSS custom properties (`--cp-*`) defined in `src/index.css`.

## Commands

```bash
npm run dev          # local dev server
npm test             # run unit tests once
npm run test:watch   # watch mode
npm run build        # production build (also what Vercel runs)
```

There is no lint script. Match the surrounding code style.

## Layout

```
src/
  App.jsx                     # shell: header, tool bar, settings, theme/zoom.
                              #   CALCULATORS array = the tab registry — add new tabs here.
  components/                 # one file per calculator tab (+ shared UI)
    BriefingModule.jsx        #   Briefing tab, laid out like the Duty Log (ModuleChrome.jsx
                              #   header shared with it): a list page (saved
                              #   briefings shown by month through MonthBrowser.jsx like the Duty Log, 5 per page, "Have a code?" box with shared recent
                              #   codes) and a New page opened by + NEW (import the OFP or type
                              #   it in, GENERATE BRIEFING)
    METARTAFCalculator.jsx    #   METAR/TAF tab.  NotamViewer.jsx = own NOTAM tab
    B737Performance.jsx, FTLCalculator.jsx, InterpolationCalculator.jsx,
    CurrencyCalculator.jsx, CombinedCalculator.jsx (basic+scientific),
    NotamViewer.jsx, SigmetViewer.jsx  #   SIGMET tab (own SigmetCard.jsx,
                              #   services/sigmetAPI.js, utils/sigmet.js, api/isigmet.js)
    Navigation.jsx            #   the launcher: Home (FAVOURITES + grouped tiles) and the slim tool bar with its switcher menu
    BriefingView.jsx          #   ✈ Briefing overlay (Flight Details when from an
                              #   OFP + METAR/TAF+NOTAM+SIGMET
                              #   combined) — saved briefings live in
                              #   store/calculatorStore.js's `briefing.saves`,
                              #   persisted to IndexedDB by services/briefingStorage.js
    ErrorBoundary.jsx         #   per-tab crash isolation (wraps the active tab)
                              #   EDTOCalculator.jsx is now a mode nested inside
                              #   B737Performance.jsx, not its own tab
  utils/                      # PURE, TESTED logic (no React/DOM)
    metarSeverity.js          #   flight category, wind severity, raw/TAF tokenising
    metarDecode.js            #   plain-English METAR/TAF decoder
    interpolation.js          #   1D/2D table interpolation
  data/ftlTables.js           # CAAM FTL lookup tables + helpers (pure, tested)
  data/airports.js + .json    # worldwide ICAO airport DB (shared: Flight tab +
                              #   NOTAM). Regenerate: node scripts/generate-airports.mjs
  data/iata.json              # IATA -> ICAO for those airports (CVR labels use IATA).
                              #   Regenerate: node scripts/generate-iata.mjs
  store/calculatorStore.js    # global UI state, settings
  modules/prayer/             # self-contained module (own store/hooks/services/pages)
  modules/dutylog/            # self-contained module (own store/components/pages)
  modules/roster/             # self-contained module (Roster tool: own store/services/components; pure logic in utils/roster*.js)
api/
  weather.js                  # Vercel serverless proxy → aviationweather.gov
  notam.js                    # Vercel serverless proxy → autorouter.aero (OAuth)
```

## Brand rulebook (mandatory)

- Before any change that touches the screen, read `brand-kit/DESIGN.md` and build to it. If the folder is empty,
  run `git submodule update --init brand-kit`. If it still cannot be read, stop and tell the user.
- After a screen change, run only `npm run check:brand` (about a second), then say "Full test not run".
- **Run the full test only when the user asks** ("run the full test"): browser checks, screenshots, every device
  size, dark and light, and the pass / fail table in DESIGN.md section 10. Never claim something was checked
  when it was not.

## Design language (mandatory)

Every UI change (new screen, feature, fix, dialog, toast, animation) follows `brand-kit/DESIGN.md`:

- Use brand tokens (`--cb-*`, or this app's `--cp-*` aliases) and the kit components (`@brand/Select`,
  `@brand/DatePicker`, `AccentSwatches`, `FontPicker`, `SizeSlider`, `DrawnLoader`, `SettingsWindow`,
  `ChamferFrame`, `motion.js`). No hard-coded colours or font names, 4px corners, no browser-native controls.
- Buttons are keycaps: `.cp-btn` / `.cp-fetch-btn` get it from `src/oxygen.css`; an inline-styled button adds `boxShadow: 'var(--cp-key)'`.
- Anything that appears gets a matching enter and exit animation (`motion.css`); every close runs at exactly 1x;
  it still works with animations off.
- Design for phone, iPad and desktop, portrait and landscape, dark and light (DESIGN.md section 9). Test them
  when the user asks for the full test.
- Never rename or remove a class, id, `data-*` or `aria-*` attribute. Exports (`briefingPdfRender.js`, `mapPicture.js`, wind / satellite / storm snapshots) never follow the theme.
- Something the kit lacks goes into the kit (`C:\Users\Amir Rashid\my-brandkit`), not only here (DESIGN.md
  section 11). Never run `npm run brand:sync` while the kit has unpushed commits.

## Page transitions and Animations (DESIGN.md 7.1)

- **Two settings.** Page transitions (`pageEnabled` / `pageStyle` slide·rise·fade / `pageSpeed`, `--cp-page-dur`, `pageMs()`)
  move one page to another: old leaves, then new enters. Animations (`animEnabled` / `animStyle` slide·rise·cascade /
  `animSpeed`, `--cp-dur`) move what is inside a page: tabs in windows, PREV / NEXT, unfolding sections. Windows only pop
  (Animations speed). Animations off does not turn page moves off; the device's reduce motion stops both.
- **SuperApp differs from DESIGN.md 7.1 here (owner's choice):** tabs and sub-tabs inside a module (Calculator, Convert,
  B737, Aerodromes, Satellite, Prayer, Roster, briefing tabs) follow Animations. Page moves are: module to module and
  Home, screens inside a module (list to editor or detail), month / year, and another person's roster.
- **Every page move goes through `components/PageSwitch.jsx`** (`inner` = follows Animations). It holds the old content while
  it leaves and does not remount by itself: key the child, or leave it unkeyed to keep panes mounted. For a tab move it
  finds the blocks Cascade steps by itself.
- A leaving page must not change under it: read on-screen state from `onSwap` (App's `shownTool`, Roster's `wideTab`), and
  BriefingView keeps the last open briefing. A scroll or jump to a row waits `pageMs()`. A window opened from inside a page
  is portaled to `<body>`, or the moving page drags it.
- The brand kit pointer must be committed: the session-start hook checks out the committed version.

## Conventions & gotchas

- **Pure logic lives in `utils/` and `services/`** and is unit-tested. When
  adding or changing calculation behaviour, put the math in a pure function and
  add a `*.test.js` next to it. Tests have already caught two real bugs.
- **METAR/TAF visibility thresholds are in METRES** (ICAO), not statute miles.
  The aviationweather.gov API returns `visib` in SM, so it is converted to
  metres before comparison. Cloud ceilings stay in feet.
- **Severity colours** (in `metarSeverity.js` / the weather legend): green VFR,
  blue MVFR, red IFR, magenta LIFR; amber/red wind; yellow present weather +
  CB/TCU. Token colour priority: wind > weather > category.
- **Role colours** in the weather tab: dep/arr cyan, dest-alt white, enroute
  purple (`getRoleStyle` in `METARTAFCalculator.jsx`).
- **Styling**: use the `cp-*` CSS variables and helper classes (`cp-input`,
  `cp-label`, `cp-section-header`, `cp-divider`). Don't hard-code theme colours.
- **Adding a calculator tab**: create the component, then add an entry to the
  `CALCULATORS` array in `App.jsx`.
  React to global "Reset All" via a per-module `resetXxx()` store action wired
  to the shared `<ResetButton onReset={...}>` component (see
  `CurrencyCalculator.jsx` for the pattern). Also add the new id to a group in
  `NAV_GROUPS` (Navigation.jsx): that is where Home and the tool switcher menu get it from; a tool in no group lands in an OTHER group.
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
- **Prayer times (`modules/prayer/services/`)** — JAKIM has used Fajr **18°** (not 20°) since 2020; Aladhan's method 17 still says 20°,
  so `prayerTimes.js` never shows its numbers for id 17 (`trustApi` recalculates with `methods.js`). In Malaysia (box in
  `jakimAPI.js` `inMalaysia`; Auto or JAKIM, Shafi'i only) the times are JAKIM's own e-Solat year table for the zone
  (`api.waktusolat.app/zones/{lat}/{lng}` finds it, `takwimsolat&period=year` has the times, CORS open; saved in localStorage
  `prayer-jakim-v1`, so Malaysia is exact offline). The year table spells August "Ogos" and the month table "Ogo...": parse the
  first 3 letters. Table-less fallback = id 17 in `methods.js`: 18/18 plus JAKIM's ihtiyat minutes fitted to e-Solat (within ~1 min).
  `methods.js` also carries Aladhan's own per-method minutes (Diyanet, Dubai, Lisbon, Jordan) so offline equals online; Umm Al-Qura
  Isha is 120 min in Ramadan (`isRamadan`, `adhanLocal.js`). Auto asks Aladhan, which picks the NEAREST reference city (Sydney got
  Indonesia's 20°), so `autoPickIsLocal` (radius per method, default 1000 km) swaps a far pick for MWL. Cache key is `-v4`: bump
  it whenever a rule changes, or old times stay for 8 days. Benchmark when checking: e-Solat, not Google (Google differs 1-2 min).
- **Where a briefing opens** — from the Briefing tab (generate, saved list, cloud VIEW) it shows inside the tab
  (`briefing.inPanel`, ‹ BACK); from anywhere else (Duty Log) it is a window (`App.jsx`). A window over the tab's
  UNSAVED briefing parks it (`briefing.parked`) and `closeBriefing` brings it back.
- **Fresh start (`src/freshStart.js`)** — opening the app after it was closed (no `sessionStorage` flag) empties the
  METAR/TAF, NOTAM, SIGMET, Aerodromes, Briefing-form and Qiblat flight inputs; a reload keeps them. A new stored
  tool input must be added there.
- **Offline**: this is a PWA. Anything that fetches must degrade gracefully when
  offline and avoid triggering network calls that prompt the user. The service
  worker precaches the build output.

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

## Deploy

Push to `master` → Vercel builds and deploys automatically. Commit/push only
when asked. The service worker caches aggressively; users get an update prompt
(`UpdatePrompt.jsx`) when a new build is available.

## Notes

- **NOTAM (`api/notam.js`)** is live via the autorouter.aero API (OAuth, free).
  Requires `AUTOROUTER_EMAIL` / `AUTOROUTER_PASSWORD` in Vercel env vars — these
  are the account login email/password (autorouter uses them as the OAuth
  client_id/client_secret). Verified working against WMKK.
  autorouter allows only **20 valid tokens per account**; going over answers
  `toomanytokens`. Their docs say a token lasts an hour, but the live reply
  says `expires_in: 259200` (**3 days**), so every login holds a slot for days.
  Both autorouter functions log in through `api/_autorouterToken.js`: it keeps
  the token until a caller gets a 401 (no clock of its own), makes callers that
  arrive during a login wait for it, pauses 30 s after a refused login, and logs
  every login / failure (no secrets) so tokens taken can be counted in the Vercel
  logs (they only keep ~70 min). The token is also kept in a **durable shared
  store** (`api/_tokenStore.js`): Firestore doc `appSecrets/autorouter-<VERCEL_ENV>`
  (the same Firebase project as the Duty Log), AES-256-GCM encrypted with a key
  derived from `AUTOROUTER_PASSWORD`, so a cold start or the other function
  reuses it instead of taking another slot. Vercel's Runtime Cache was tried
  first and forgot the token within hours — do not go back to it. Every store
  call has a 5 s limit and any failure just falls back to logging in. Firestore
  rules deny all client access (`allow read, write: if false`); keep it that way.
  Their Terms say API use needs an "API usage agreement" (never asked about).
  `fetchNotams` sends ONE `/api/notam?icaos=A,B,C` request per briefing (max 12
  locations, paged 100 rows at a time) instead of one per airport, and only
  sends 4-character codes (autorouter rejects the whole batch for one typo).
- **Pasted route (`api/route.js`)** — the optional ROUTE box in the Briefing
  tab's manual form (`RouteInput.jsx`; METAR/TAF, NOTAM and SIGMET no longer
  carry a route, so an old one cannot draw for another flight on the same city
  pair). `utils/routeParse.js` keeps only the
  fixes (airways, SIDs/STARs, runways, DCT dropped: autorouter does not know
  the Asian airways and mixed up duplicate names when they were sent), the
  function asks autorouter's flight-plan parser for each fix's position (parse
  only, never files), and the Dark map draws the line. Fixes autorouter lacks
  go in `src/data/fixOverrides.js`. SIDs/STARs and airway bends are not drawn.
  The manual form has ONE paste box (`RouteInput.jsx`, grows with its text) for either that route or the OFP's
  `(FPL-…)` block with the Flight Remarks (`parseFplBlock` / `parseEnrouteAlts` in `utils/ofpParse.js`): it fills
  departure, arrival, destination alternates, FIRs and the enroute alternates (the `ENROUTE ALT` line minus
  dep/arr/dest alts) and sends the route as names only. The whole text is re-read at every change; what it finds
  replaces the form's values (`pasteFill`); a flight plan with no ENROUTE ALT line CLEARS the enroute alternates
  so an earlier flight's never stay (paste the remarks too, together or after). Several flight plans pasted: the
  last wins, with only the remarks under it. Enroute alternates have NO limit anywhere (the old
  cap of 5 is gone from Briefing, METAR/TAF, NOTAM and SIGMET; `padEnroute` keeps the state array at least 5 long).
- **OFP import (`BriefingModule.jsx` IMPORT OFP, `utils/ofpParse.js`,
  `utils/pdfText.js`, `services/ofpFile.js`)** — on the Briefing tab. Reads the
  company XmlOFP (ARINC 633 `.txt`/`.xml`) or the PFP
  PDF on the device (nothing is uploaded). Dep/arr, the two destination
  alternates (the filed `(FPL…)` line) and the enroute alternates (the
  `ENROUTE ALT` remark minus dep/arr/dest alts) come from text both formats
  share; route points come from the XML waypoints (arc-seconds, south/west
  negative) or the PFP navlog (two lines per row, stops at the arrival row).
  The loaded flight shows as a boarding-pass summary card (that is the "is this
  right?" check): flight (the filed callsign), tail with the aircraft type
  (XmlOFP's "B737 800WS CFM56-7B24" is rewritten to the PFP's
  "B737-800WS/CFM56-7B24"), OFP number, STD/STA in UTC and in local time with
  offset (zone from `airports.json`, `utils/ofpTimes.js`; each time carries its
  own date, flight date = the UTC date), BLOCK = STA − STD (NOT the XmlOFP's
  `BlockTime`, which is trip + a placeholder taxi time), trip, distance, then
  the alternates in the app's role colours (`ROLE_COLORS`) and the route as
  filed (from the FPL line, shown only while the imported points are present).
  A wrong-OFP warning shows when STD is more than 6 h from now: red "generated X
  ago" (counted from the computed time) once STD is more than 6 h gone, yellow
  "STD is X ahead" when it is more than 6 h away. GENERATE BRIEFING goes on, EDIT OFP
  opens the manual form already filled in. The FIRS line (amber, plain text like
  the route) lists the FIRs flown through, each once, in order: from the
  XmlOFP's per-waypoint airspaces, or for the PFP/PFB from the filed plan's
  `EET/` list (it can run onto a second line) with the departure FIR taken from
  the departure airport (`icaoToFir`, a country-prefix guess). The same list
  fills the manual form's FIR chips (which also has the NOTAM/SIGMET tabs' AUTO-DETECT FIRs
  button for a hand-typed flight; an empty list falls back to the same auto-detect when
  generating) and is passed as `route.firs`, which REPLACES
  the Briefing's own FIR auto-detect (so alternates' own FIRs, e.g. Lahore for
  OPMT/OPIS, are only included if they are on the route or added by hand). A
  long list means more than 12 NOTAM locations, which `fetchNotams` already
  splits into batches of 12.
  Opening a briefing also fills the METAR/TAF, NOTAM and SIGMET tabs
  (`briefingSync.js`). Points ride in the route text as `NAME:lat:lon`
  tokens, so saves and the setup cache carry them with no extra
  state; `parseRoute` returns them as `pts` and `lookupRoute` uses them with no
  autorouter call or fix limit (adding a plain fix to the text drops them).
  The floating Resume Briefing pill shows only for a briefing PAUSED by the
  NOTAM "view all" tab-jump (still live, maybe unsaved); saved briefings are
  reopened from the Briefing tab's Saved Briefings list. On the Briefing tab
  the pill rides above the Generate bar.
  pdfjs-dist is lazy-loaded; its 1.4 MB worker is precached. The pilot gets
  the OFP from cvr.batikair.com.my (flight → Flight Plan → XmlOFP/PFP →
  Download). That site is behind Cloudflare and a login, so the app cannot
  fetch it itself; whether the OFP is there before departure is unconfirmed
  (on 2026-10-25 it listed only flown flights).
- **OFP from CVR, no file (`public/cvr-send.js`, `api/dutylog-sync.js` `&kind=ofp`,
  `services/cvrInbox.js`, Briefing New page "From CVR" list, Settings → About → Cloud sync
  CVR bookmark COPY)** — gets an OFP into the Briefing tab with no file. Works after
  the flight only: before the report is submitted CVR gives no way to the OFP (see below).
  Settings makes a bookmarklet carrying this device's sync code + the app origin; run on
  cvr.batikair.com.my's Voyage Reports page (where the pilot is logged in) it loads
  `/cvr-send.js`, reads the flights off the page (`viewFlightPlan(reportId,'SECTOR','LABEL')`
  buttons) and, with no further tap, sends every flight dated in the CURRENT CALENDAR MONTH (device clock; the
  date is the row's dd-Mon-yyyy, `inMonth`), one after another. A flight whose inbox entry already has the same OFP
  number is skipped (`alreadySent`: the entry's label ends " · OFP n", the inbox list is fetched first; a revised OFP
  has a new number, so it is sent again and replaces the entry). Per flight it fetches the OFP via the CVR WEBSITE's own two endpoints —
  `GET /VoyageReports/FlightPlanFiles?reportId=&sector=` then
  `GET /VoyageReports/FlightPlanFile?reportId=&key=<objectKey>&entry=<...XmlOFP.txt>` — which
  return the XmlOFP **already decrypted as plain text** (the company app's
  `/api/eff/download-zip` gives a ZipCrypto-ENCRYPTED zip a browser can't open, so it is NOT
  used). Same-origin, so the login cookie rides along: no password, no token stored, no zip.
  It POSTs the XmlOFP to the OFP inbox (`dutylogs/<code>/ofps/<id>`), a new mode of
  `api/dutylog-sync.js` (no new function; CORS open to cvr.batikair.com.my for this mode only;
  the sync code alone authorises; the text is stored gzipped as base64, about a tenth of its
  size, and refused over 4 MB as sent; an entry's id is `cvr-<report number>-<sector>`, so a
  revised OFP sent again replaces it and shows as NEW). The Briefing tab's + NEW page shows a
  **From CVR** list below IMPORT OFP (`FromCvr.jsx`); a row is read with the same
  `readOfpFile` as a file and **stays until the pilot taps ×**. The list checks on open, on
  REFRESH and whenever the app comes back to the screen (`visibilitychange`: the pilot sends
  from Safari, then switches back). The list shows 5 rows a page with the saved briefings' PREV / NEXT
  footer (`paginate`, back to page 1 on each check). The list shows every step (spinner, dots, sliding bar,
  ✓/✗), holding each for ≥ 700 ms and a success for ~1.8 s on purpose. The CVR panel (a batch) has no hold: it is
  ClaudeBorne + the OxygenOS feel (square corners, brand grid and gradient stripe, Tourney wordmark, mono labels,
  frosted glass, spring motion), ALWAYS dark with the mint accent whatever Settings say (CVR's page cannot read the
  app's storage; following Settings would mean baking theme/accent into the bookmark text, not done). It starts as a
  dot, grows into a FIXED-size panel centred in the window (376 × 560 px, smaller on a small screen, `calc(100dvh - 40px)`),
  and – shrinks it to a pill at the top centre with the result (+ reopens it). There is no × in the header: CLOSE shrinks
  it back to the dot and removes it (`dismiss`). While sending the foot holds a CLOSE (it stops the flights not yet
  started: the one in flight finishes, what was sent stays in the inbox); when the run ends with no failure the summary's
  CLOSE drains over 5 s (the fill is the countdown, the number pops each second) and then closes, and a tap anywhere on
  the panel closes it at once; with failures the panel stays (RETRY FAILED + CLOSE, no countdown). The header, the month + progress bar (top)
  and the summary + buttons (foot) stay put; only the list of flights scrolls, to the newest row while sending. One row per flight (spinner,
  ✓ sent, – already there, ↻ a revised OFP, ✕ with the reason), a segmented progress bar, SENT / HAVE IT / FAILED
  tiles and RETRY FAILED (a re-run: sent ones are skipped). There is no "open SuperApp" button: a bookmarklet cannot
  launch an installed iPad home-screen PWA (a link opens Safari, whose storage has no sync code), so the note tells the
  pilot to open it from the home screen. An expired/refused CVR login (`fatal`) stops the run with a RELOAD PAGE card.
  Its CSS is scoped under `#cb-cvr` and fully written out so CVR's own styles don't leak in; Tourney / JetBrains Mono
  come from Google Fonts (system fallback). `splitLabel` (label → flight / route / date) is tested.
  The inbox mode allows 60 requests a minute (20 for other modes) so a month of flights fits.
  Only the XmlOFP is taken (not the PFP/PFB or the pictures).
  Its bits of logic are tested (`src/utils/cvrSend.test.js`): `inMonth` and `alreadySent` (above), `parseRow` (a roster row to a
  flight, or to a "cannot send" line with the reason and what the row's buttons call, listed in
  the panel so a flight-day row is never silently left out) and `pickOfp` (of this sector's
  packages the highest OFP number, i.e. the newest revision; never another sector's when there
  are several; each missing part has its own message, followed by the `message` field of CVR's
  own answer, `{ groupId, found, message, archives }`, when it has one). An expired CVR login (the sign-in page
  instead of data) and a refused request (status + the start of CVR's answer) are said in plain
  words. The inbox mode is tested in
  `api/_dutylog-sync.test.js`. Both endpoints need the row's numeric report number
  (none, 0, another flight's or the app's flight code = 400/404). The list reads it from each
  `.roster-item`'s Flight Plan button, or, when that is not shown yet, from its
  `viewReportDetails` / `sendReportEmail` / `ExportReportPdf?reportId=` buttons (flight from
  the row text, marked "not submitted"). Future dates list 0 flights. Before-flight is a DEAD END (tested on the
  flight day, OD670 KUL-KMG, 14 Nov 2026): a "Not Submitted" row has NO buttons at all (no
  Flight Plan, no report number anywhere on the page) and its ▾ details show only flight,
  aircraft, times and crew. The number on the row is the OFP number, not the report number.
  Before the flight the pilot imports the OFP file (IMPORT OFP). Do not chase this again unless
  CVR's page changes.
- **Actual data from CVR (`public/cvr-send.js` `sendActual`, `api/dutylog-sync.js` `&kind=actual`, `services/cvrInbox.js` / `actualLookup.js`,
  `utils/cvrActual.js`, `utils/actualCompare.js`, `components/ActualParts.jsx`, store `attachActual`, Flight Details tab's ACTUAL view)** — the same
  bookmark, after the OFPs, also asks CVR for the month's REPORTS EXPORT: `POST /VoyageReports/Export` with the page's anti-forgery token and `format=csv`, exactly
  what the page's own Export button posts (a download; the bookmark never calls the page's Update / Sync / Email). With yyyy-mm-dd date boxes the range is this
  month up to today, else the page's own range; the page's other filters ride along. The CSV (134 columns, one row per flight, full UTC date and time on every time;
  checked against 240 real flights) goes to the actual-data inbox, `dutylogs/<code>/actuals/export-YYYY-MM` (one entry a month, each run replaces it; same
  gzip/CORS/rate rules as the OFP inbox: it is the same handler, `handleInbox`, so no new function). The export goes up ONCE, from the start, while the first flight's OFP is fetched; every flight's panel row has two chips, OFP and ACTUAL, that spin together and settle on their own result (the ACTUAL chip says whether THAT flight is in the export, found by OFP number with `exportIndex`: ACTUAL ✓ / NO TIMES / NOT YET), the row icon waits for both, and there is no row of its own. The count and tiles are the flights; the summary note says how many flights the export held and how many were the pilot's, and an export failure counts as one FAILED. When the summary appears the list scrolls back to the last row.
  The CSV's OFP REF CODE equals the briefing's OFP number (`route.flightDetails.info.ofpNo`), so the flight is found exactly, no picking:
  `actualLookup.lookupActual` reads the newest exports and `cvrActual.findActual` takes the row (a flight listed twice, one row without times: the row with times
  wins). The figures live on the save as `actual` = `{ …figures, sentAt, attachedAt }` (IndexedDB; in the cloud entry; `row.actualAt` makes SYNC resend the
  entry, not the map). `attachOfp` keeps `actual` only for the same OFP number (`keepActual`). It is attached WITH the OFP when the OFP is added From CVR
  (`BriefingView` looks it up while the map is drawn, loader step ACTUAL DATA), and later by the ACTUAL view's ATTACH / REFRESH button.
  A briefing with no OFP has no Flight Details tab, so no ACTUAL view. Planned times are always the OFP's own STD / STA, never CVR's schedule.
  What is read: flight, reg, aircraft type code, flight types (the junk `|||` dropped), off block / take off / landing / on block, taxi out and in, block and
  flight time, PAX, ZFW, RTOW, actual TOW, fuel (off / on block, burn, uplift litres, extra above MBF, tankering / weather / traffic / tech / round up / over fill /
  in tanks, extra-burn notes), crew (PIC and SIC with who flew and who monitored, cabin ICC + CC, engineer / instructor / observers when listed).
  NOT read, by decision: CVR's own delay and delay codes, specific gravity, receipt, remarks (all empty or absent in the export), pictures, dispatcher, and the duty times as CVR prints them (see Duty times below). CVR's own mistakes are met, not hidden: times out of order (a wrong date on the on-block time) = `actualTimes` 'wrong':
  no profile, verdict or time differences, with a note. The ACTUAL view (PLANNED | ACTUAL, the Calculator's mode strip) leaves the plan as it is and folds in, in
  `--cp-actual` (green), a line under each plan figure, a flight profile drawn to scale under STD / STA (ground, climb, cruise, descent; the climb and descent shapes are
  for looks only), the verdict between STD and STA (against the OFP's STA), a strip per card for figures with no plan twin, and a crew card (cabin crew folded
  until tapped). Folds are `.fd-*` rules in index.css (grid 0fr / 1fr at `--cp-dur`). Chips: times, burn, ZFW, TOW green when less or early, red when more or late;
  block and arrival fuel green for plus. `TimeCol side` puts local beside UTC (Flight Details only; the Briefing tab's card keeps the stacked one).
  **Duty times (`public/cvr-send.js` `readDuty` / `crewDuty`, the `duty-YYYY-MM` inbox entry, `actualLookup.js`, `utils/dutyStamp.js`, `ActualCrew`'s REPORT / END line)** —
  the REPORT and END the pilot FILED on the flight's report, read off each flight's report page: `GET /VoyageReports/Details?reportId=` (the page's details button; a
  GET, run beside the OFP fetch), the crew table ("Crew Details … 5218 NAME CPT PIC - 25-Nov-2026 12:45 26-Nov-2026 00:02"), the PIC's row, UTC. They go up once, as
  `duty-YYYY-MM` (JSON `{ v: 1, flights: [{ ofpNo, flight, report, end }] }`, by OFP number, same inbox and handler as the export); the lookup puts the flight's own
  `{ report, end }` on `actual.duty`. Each flight shows ITS report's times (the first and second flight of a duty can show a different end). CVR sometimes prints the
  wrong DATE on the end (a day early, before the report): the end is the first time after the report with the printed hour and minute (`crewDuty`). A page that cannot be
  read only means no duty line for that flight; the summary says "Duty times read for N of M flights". WHY NOT WORKED OUT: the airline's rule (report = roster departure
  − 1 h 15, end = landing + 15 min) was tried first and checked against 12 real duties' printed times (13 report PDFs + the flight list): the end matched 9 of 12 exactly
  and the report 6 of 11, and it failed exactly on the disrupted or retimed days (the list's "D:" differs from the flight plan's STD), where what the crew filed follows what
  crewing said at the time. Do not go back to a rule without new evidence.
- **Backfill (done once on 28 Nov 2026; the tools are gone, the `since` option stays)** — CVR keeps flight PLANS (the XmlOFP packages) only about 4 months, sliding
  forward daily (28 Jul 2026 was gone on 28 Nov; "only packages uploaded from the app are stored"), while the voyage reports and the export go back much further (the
  export file ran from 1 Nov 2025). To bring the 33 briefings saved since 24 Sep up to date, `public/cvr-send.js` got `cfg.since` ('yyyy-mm-dd'): with it the bookmark reads
  every page of the flight list itself (`loadPages`: the page's own address with `pageNumber=1, 2, …` and its filters, stopping at the date, an empty page, a repeated page
  or 40 pages; worked on the real site), sends every flight from that date (OFPs, duty times; paced 350 ms apart) and the export for the whole range, cut by flight month
  (`splitExportByMonth`) into `export-YYYY-MM` entries (duty times one `duty-YYYY-MM` per month). It is no longer reachable from Settings: to run it again make a bookmark
  by hand like the normal one with `since:'2026-09-20'` added to `window.__cbCvr`. OFP inbox limit is 500, `LOOK_IN` 14 exports. A temporary UPDATE ALL button then went
  through the saved briefings (28 updated, 5 test briefings left alone): with an OFP number it attached the actual data and duty times; a manual briefing whose route AND
  date matched exactly one CVR flight in the OFP inbox got that OFP attached with the map redrawn (it opened each briefing and ran the usual OFP → From CVR job). It was
  removed afterwards (git history: commit 4c42940). What it showed: a manual briefing is dated by the day it was SAVED, which can differ from the flight's date (test
  briefings), and a briefing's OFP number can differ from the export's OFP REF CODE (one briefing found no actual data); neither was worth more code for one case.
- **Flight Details tab (`FlightDetailsTab.jsx`, `utils/ofpDetails.js`,
  `utils/flightDetailsCalc.js`)** — the briefing overlay's first tab, only for a
  briefing started from an imported OFP (`route.flightDetails`, built in
  `BriefingModule.jsx` and dropped if dep/arr were edited after the import;
  saved briefings keep it). `ofpDetails.js` reads the same figures from the
  XmlOFP and the PFP/PFB text into one shape: cost index, fuel, weights with
  their operational limits, each destination alternate's routing, remarks, the
  route as the OFP prints it, and FIR entry times (from the filed `EET/`, the
  departure FIR at 0:00). Each section fails soft to null, so an odd OFP still
  imports. Choices to keep: block fuel = T/O fuel + taxi (the PDFs leave it
  blank); arrival fuel = the PDF's "LDW FUEL", which the XmlOFP only gives as
  `ArrivalFuel` with the contingency still in it (so minus contingency);
  anything the named fuel lines don't cover shows as "Extra" so the bar adds up.
  Weight bars: share of the OPERATIONAL limit, one green-yellow-red gradient over
  the whole limit, its stops matching the legend's 70% / 80%. Only one format prints some items: MORA, pax/cargo, take-off
  alternate and EDTO status (PDF); commercial flight number (XmlOFP).
- **Briefing → "Go to duty log" (`BriefingView.jsx` `openLog`, `LogEditor.jsx` focus effect)** — the duty log tab is
  switched in FIRST and then the window closes (1x pop-out), so the tab's slide-in plays under the closing window
  (the overlay is mounted whatever the tab). After the close (+ the sector fold) the page glides to the linked sector
  and its row blinks twice (`.cp-link-flash` in index.css = kit `cb-blink`). With animations off: instant, no blink.
  Duty log → Open briefing is unchanged (the window's own pop-in).
- **Add OFP to a saved briefing (`BriefingView.jsx` OFP ▾ chip, `utils/ofpAttach.js`, store `attachOfp`)** — on the info
  row of the pilot's own saved briefings (not cloud copies), beside the DUTY LOG chip (a menu: Go to duty log / Change… /
  Unlink). The OFP chip follows the same rule as the DUTY LOG one (`LinkChips.jsx`): dashed "+ OFP ▾" while the save has no
  OFP (`MenuChip`'s `empty`), solid "OFP ▾" once it has. Its menu has a heading (Add OFP / Replace OFP once one is there) over
  the sources From file and From CVR; disabled offline, since the map picture is redrawn from CARTO. The file is read on the device
  (`readOfpFile`); a different dep/arr asks "Add anyway?". The From CVR picker passes `prefer` to `FromCvr`, which orders
  the rows with `utils/cvrRank.js`: same dep/arr and same date as the save first, then same dep/arr, each newest flight
  first. A CVR label names airports by IATA, so `data/iata.json` (IATA → ICAO, `node scripts/generate-iata.mjs`) maps
  them; the save's date is its OFP STD (else the day it was saved), matched as the UTC or the departure-local date.
  Only the Flight Details (`route.flightDetails`) and the route's waypoints (`route.routeText`, `data.routeFixes`)
  change: everything else in the save (name, airports, alternates, FIRs, weather/NOTAM/SIGMET, Satellite pictures) is
  left as saved, and the OFP's own alternates/FIRs are ignored. While it works a loader covers the whole map card (`SatLoader` `cover` + `OfpRouteArt`, chips `OFP_STEPS`, held for every
  step's turn like the other loaders), so the old picture, the live map under it and the swap are never seen; the window
  itself is NOT rebuilt (`App.jsx` keys a saved briefing by its id alone, not its route). The live map is photographed with
  the fix names on (SIGMET zones as of the save time, `sigmetsAt`) and the new picture REPLACES the old one
  (`mapSnapshot`/`mapView`); if the photo fails nothing changes. `ofpAt` on the save (also in `briefingRow`) makes the
  row show SYNC again, which resends the briefing and its map (`markBriefingUnsynced`, `pushOne`).
  **Remove OFP** (same menu, asks first, works offline; store `removeOfp`): drops `route.flightDetails` and `actual`, bumps `ofpAt`;
  the route line, map picture and everything else stay (the pre-OFP map no longer exists to go back to).
- **Duty Log editor layout (`modules/dutylog/pages/LogEditor.jsx`, `utils/sectorNav.js`, `.dutylog-*` rules in
  `index.css`)** — the Remarks window and DUTY NOTES use `AutoGrowTextarea`: it keeps its starting height, grows with
  the text up to 1.5x that, then scrolls (no drag-resize handle). Sectors are one-line rows. Aircraft are always-open cards on a wide screen (`useWide()`, the same test as the CSS: two side by side, a single one centered at half width, no fold arrow) and one-line rows on a phone (always start closed; a big ▾ / ▴ button opens and folds them, reg · type · config on the row); REMOVE AIRCRAFT sits at the card's foot, REMOVE SECTOR at the left of the sector footer (‹ SECTOR x of y › on the right), both asking CANCEL / REMOVE first, so delete is never beside the fold button; unselected sector rows show no icon, the selected one a ●; each aircraft card is framed in its aircraft colour;
  sector: flight, route, aircraft chip), ONE sector open at a time. Wide screens (landscape or ≥640px): the rows in a
  left panel (`.dutylog-sector-panel`), the open sector's editor in a right column that stays in view (`position: sticky`); phone: the
  editor opens in place under its row. The open row has a TOTALS BOX under it (`TotalsBox`, figures in `utils/dutyTotals.js`, tested):
  the whole duty's TOTAL BLOCK TIME big (off block → on block, added over the sectors that have both times; "2 of 3 sectors counted"
  when some are skipped), then this sector's block time, flight time (T/O → LDG) and burn (fuel off − fuel on block; not counted if on
  is more than off). With one sector the block time is only the big number. The box folds open under the picked row and the one
  that was open folds shut (`Collapse`, per row); on a phone the editor does the same (`data-slot-open` marks the open one, and the
  page scrolls to it once the fold is done). `FOLD` sets Collapse's duration to match the moment it drops the content (the
  app-wide `.cp-collapse` rule in oxygen.css used to run 1.8x longer than that timer and cut the tall editor off; it is 1x now). Figures roll via `RollDigits`. The editor ends with ‹ SECTOR x of y › (buttons only, no keyboard arrows); ENG OUT is
  always shown and + ADD REMARKS is a button. Each sector has its own colour (`sectorRowColors`, 8, ordered so look-alike
  colours are never neighbours) on its row's left bar; the open sector's frame uses that colour all round, 5px on the
  left; the aircraft shows as a solid chip with white text and frames its card (`aircraftStripeColors`: dark ochre-brown and deep ultramarine, chosen to look nothing like the 8 bright sector colours — measured with CIEDE2000, keep it that way if you change either list). The same colours colour each duty's strip in the Duty Log
  list and the read-only `ViewedSector` (`LogList.jsx`). Borders there use separate width/style/colour props (`frame()`):
  a `border` shorthand next to `borderLeft` loses the left edge when React re-renders. A new sector/aircraft opens by itself; arriving from a
  briefing (`focusSectorId`) opens that sector. Limits stay 2 aircraft, 8 sectors (the add buttons read MAX…). The saved
  log data, the briefing links and the cloud sync are unchanged.
- **Roster (`modules/roster/`, `utils/roster*.js`, `utils/pixelAvatar.js`, `utils/expiry.js`)** — Flight Operations tool (v4.1). The user imports
  their own roster PDF (the MASTER = "you", first import) and other people's (max 10 people, `MAX_PEOPLE`; 12 months each, `KEEP_MONTHS`); everything is read on the
  device with pdf.js (`pdfText.js` `pdfToItems`), never uploaded for parsing. Formats: Batik list (NCK/VPWS), Batik calendar grid (AR) and
  Firefly; `rosterParse.js` detects the layout and `PARSER_VERSION` (bump it with any parser fix: stored rosters are re-read from
  their saved PDF on load). Roster shape: `{format, airline, person, period, month, duties[], hotels[], printed, issues[]}`; duty kinds
  flight / standby / training / off / leave / ro / awol / other (RO = request off = free; AWOL and unknown codes are busy and flagged
  "to check"; every row the parser could not read is in `issues` and shown on the import sheet, never dropped). Batik times are local
  Rule for every parser: a duty it sees but cannot read goes in `unread` (its date, or null) and `rosterParse.keepUnread` turns
  it into a busy 'UNREAD' day; one bad duty is caught on its own, never the whole file (`rosterParse.test.js` damages the fixtures to hold this).
  Firefly print quirks (`rosterFirefly.js`): a page can end as low as y≈50 (only footer text is skipped there), the next page
  can put a flight number above its start time, and a crew list need not start with its captain (lists are split by where they
  sit, `splitCrewByCentre`).
  and turned to UTC through the airport's zone (`rosterTime.js`, airports.json + iata.json). Real roster PDFs are never committed:
  tests use anonymised pdf.js-item JSON in `utils/__fixtures__/`. Stored in IndexedDB `cb-rosters` (`rosters`: id `AIRLINE:staffNo:month`,
  `{roster, pdf, v, addedAt}`; `meta`: `order` = strip order + master, `expiry`, `sync`). Day logic is in the owner's base-local zone
  (`rosterCompare.js`: `dayCell`, `liveStatus`, `covers` — a date outside a roster's period is NOT counted free).
  Day rows stay base-local, but a duty's report / release TIMES are shown in local station time as the PDF prints them (`reportTz` / `releaseTz`).
  `liveStatus` 'layover' = off duty with the last landing away from base; the crew list's flight progress bar follows rostered times only.
  `rosterStats.js`,
  `rosterIcs.js` (master's flight / standby / training in UTC, leave all-day), `rosterWidget.js` (Home Next duty, loaded with dynamic
  import so the main bundle stays light). UI: header (no clock), then tabs ROSTER / STATISTICS / QUALIFICATIONS via `ModeStrip`. Add roster is an icon button: in the title bar on a phone,
  right of the month selector on an upright tablet, and a dashed ADD ROSTER button under the crew list in side mode
  (hide / show crew is a slim handle on the list's edge). The month selector sits on the tabs' row, right-aligned (short month names under 760px;
  a phone has no room and puts it on the faces' row). In side mode the faces head the crew list's column, so the table starts level with them
  (list hidden: they go back above the table). The ROSTER tab is
  the crew list (`CrewList.jsx`: the master's live card,
  then one slim row a person in `order`; ▶ opens the details with the ⋮ menu: make master / calendar file / remove; tap a row = move to front and compare) and the month table. "Side" mode (module ≥ 820px, landscape, over 500px high) puts the list left of
  the table with the hide / show crew handle (saved per device, `cp_roster_crew_hidden`); hidden, the table shows as many as all 10 and its column
  headings carry status and countdown. Otherwise the list sits above the table (first 4 + ALL n). A route shows whole where the cell has room, else `KUL-KBR-KUL… · 4` (`Long` in `MonthTable.jsx`, by CSS alone); live cards and the widget always shorten more than four airports (`routeShort`). A block reads route, then times and flight number
  (`blockText` in `rosterUi.js`); columns under 170px (`smallColumns`) leave the number out, under 130px (`narrowColumns`) they use short lines ("Off 06:00", "↓ SYD 08:00") and the number gets its own, except on a phone, which never shows it.
  **Hiding a column (`utils/rosterColumns.js`, not on an upright phone)** — tap an avatar in a heading: the column slides away and the avatar flies,
  faded, to the strip at the table's right (`dock`, 38px, only there while someone is hidden); tap it there = back as the last column. Either way the person goes
  to the bottom of the crew list (`sendToBack`, synced with `order`); hidden rows are dimmed under all others. With more people than columns, `kept` holds a
  place for those brought back; a tap on a crew row brings that person to the front and unhides them. The master is never hidden (their heading is not a
  button; change master with Make master in the crew menu). The last column cannot be hidden, and a month where
  only hidden people have a roster shows them. Saved per device and per sync code (`cp_roster_columns`), not synced.
  **Phone (module under 600px wide, not side mode)** — no crew list: ONE live card (`PhoneCard`; in flight the local departure and arrival times sit under the bar; its top line runs the full width so "SBY 11:00–19:00" fits) and two columns, you and one other person. The second heading (`SwapHead.jsx`)
  is that person's large face, its name beside it, then everyone else as small overlapped faces in two columns. Names there, on the live cards and in the crew list are `shortName` (the words before bin / binti / a/l …, three at most). Tap the large face = the next person and their live card, tap your
  own face = your live card (a coloured line marks whose card shows), tap the small faces = the crew menu (`CrewMenu`, dropped over the table: name, status, time to go). The small faces
  are EVERYONE else, also those without a roster in the months shown, so nobody is out of reach. The large face trades
  places with the small one (`spots` is read before React moves them, so a quick second tap carries on from there). Who is picked is local state only: not saved, not synced, and it does not change `order`. The page is at least screen-high so the table
  (and the side list) scroll inside (`.cp-roster-page` in index.css; a phone held sideways keeps a nearly full-screen table). `App.jsx` lets
  `<main>` grow to 1600px for this tool only, and only on the ROSTER tab: STATISTICS and QUALIFICATIONS shrink it to 960px (`data-roster` on the module root, `main:has(...)` in index.css, gliding both ways). Text uses the app's mono font at weight 500 and the 9px dim
  uppercase labels; avatars are 16x16 pixel busts in airline uniforms (`pixelAvatar.js`, palette is artwork, not theme): one picture and outline per crew
  rank (captain shield, FO octagon, senior cabin pentagon, cabin crew squircle), clothes in the person's colour; any other rank is a circle with one of ten ground roles picked from the staff number. Every avatar uses `Face`;
  A person's colour is a number stored on the record (the Duty Log's 8 sector colours, then grey and brown; `color`, `giveColors` in `rosterUi.js`: kept for good, one person's months share it,
  a new person takes the lowest free one; not synced, so another device may give another colour).
  **The table places a flight on the day it departs** (`dayView` in `rosterCompare.js`; local date as printed), so a night duty is not
  written on both days: a date with departures shows just those legs; a date with none, away from base with the next flight leaving
  from that station within 7 days, reads LAYOVER (busy, so never free); a flight that only lands that day reads "↓ … lands".
  **Quiet days, one frame a trip** — duty days are tiles in their duty colour, free days are plain dim text. A night stop (lands away, next leg leaves from
  there 5 h or more later: `stays`) joins its days in one teal frame (`--cp-away`) from the flight out to the flight back, with the city and nights
  written once (`tripRows` gives each row's `up` / `down` / `label`; a row edge that is `open` is dashed: the trip goes on outside the table). Today's date is a solid `--cp-today` block, with no band across the row.
  City names come from `cityOfIata`; its `CITY` list corrects airports the database files under a nearby town (KUL Sepang, DPS Kuta).
  Deadhead legs are named on their own `DH AAA-BBB` chip.
  **Two duties on one date** (`dayBars` in `rosterUi.js`): a night flight home and a new duty the same evening show as two thin bars
  in the one row, each with its route and report time (departure time for the duty that began the day before; no time in slim columns).
  **AirAsia** uses Batik's calendar report (airline `AK`, page says AIR ASIA; all in `rosterBatikGrid.js`): flight numbers printed
  without letters (shown as AK…), `A` / `E` before actual / estimated times, `Delay` lines, a second duty or a REST / SRST code
  under a duty in one column, crew listed by pairing (`A0188` = flight 188). SOFF = day off, ROFF = requested off, `KU..` = home
  standby. Printed REST / SRST go to `roster.restDates`, which `restDay` obeys before its own rule. Only the calendar layout has been seen.
  **Rest day (`restDay`)** — at base, no report that date, nothing printed for it, and one of its two local nights (8 h free
  between 22:00 and 08:00) is lost, so it is not a day off. An empty day gets a dashed REST DAY box, a day that also shows a
  departure has its tile cut by a slash, the duty on the left and REST on the right (rows never grow); Statistics counts it on its own and it never counts as a shared off day (not yet: the user wants that later). Down route stays LAYOVER.
  **Shared off days (`sharedOff` / `linkGroups` in `rosterCompare.js`, `LinkToggle` in `MonthTable.jsx`)** — a chain between every
  two neighbouring columns. Each unbroken run of closed chains is a group, the master's or not; a date everyone in a group has off (day
  off, annual leave or Request Off; rest days not yet) turns that group's cells into one green "Free from duties" bar, not tappable.
  On a change (link or column, never on opening or scrolling) a new bar slides in from the left and a dropped one slides back; a group
  that grows or shrinks stretches its bar, words centred (`Bars`; `nameGroups` keeps a group's identity).
  Hiding a column keeps a bar while two of its group stay. On a phone (`SwapHead`) a name with no room beside its face goes under it
  and the heading grows.
  Links belong to the column places, not the people (whoever moves in takes them over), start as master + column 2 only, and are saved
  per device (`cp_roster_links`). With two or more columns every heading is a soft card in the person's colour with the colour bar
  along the bottom (`cardBack` / `CardBar` in ui.jsx) instead of the left edge, and each chain (no button box, 36px, 30 in slim columns)
  sits half on each card. Columns under 170px put the face above the name, the chains level with the face. Linked: each ring in its
  person's colour. Unlinked: grey, the middle link hanging unhooked. A phone has two columns and so one chain (`SwapHead`; the card
  shown in the live card has the full bar, the other a dim one). It replaced the old "All free" bar.
  Live cards write a flight as its number in a chip (`Flt`, ui.jsx), then the route, and a standby with start and end (`dutyTimes`).
  Every live card (yours, the phone's, an opened crew row) shows the current month's block hours (`monthBlock`:
  whole month rostered, deadheads out; hidden with no flight that month), coloured green to yellow to red against 75 h
  (`blockColor`: 900 h a year over 12 months). At the top right with BLOCK HOURS under it; the wide card has it at the far
  right before ⋮; the phone card shows a larger bare figure at the top right, at the end of the name line. Beside the figure the name and
  status wrap, never cut (your card, an opened row).
  Live cards are `cp-card-bg3 cp-roster-live`: they follow Card style, but Glass leaves out the blur there, which would trap
  the ⋮ menu's tap-outside layer inside the card. Dim text on a card is `--cp-muted`, not `--cp-dim`.
  Table only: statistics, the crew list and the widget still go by duty.
  The table is continuous: it runs from the picked month through `settings.rosterMonths` months (1-6, default 2, Settings → Modules →
  Roster; `monthWindow` / `windowDates` in `rosterMonths.js`), one column a person (all their months merged, `has(date)` says which
  dates a roster speaks for: the rest read NO ROSTER and never count as free), a month heading before each month.
  The table runs past the month's last day to the last printed duty of anyone shown (`tableDates`, small JAN under those dates);
  statistics stay inside the roster's own period.
  The month table opens on today minus two in the current month, any other month at its first day. Today's view never starts in the middle
  of a trip (`topRow`: a later row up to today, else an earlier one that keeps today on screen; only the master's trips count, other people's may be cut), and `makeRoom` adds
  space under the last row so that row can reach the top. It is placed by a rect-measuring loop (`settle`, MonthTable) because iPad Safari scales `offsetTop` under the app's zoom; its sticky header is one open sheet with the rows (card colour, same column gap, soft fade);
  roster icons in all three sets (`public/icons/set-a|set-b/roster.svg`, emoji 👥). Reset All does NOT wipe rosters (user data).
  Opened crew rows close again when anyone is hidden or shown, the crew list is hidden or the tab changes.
  The master is marked by a bold name and a 6px gradient top bar (`--cp-plate-*` in index.css, one colour when a single accent is picked) on its live card (not a frame or a star). Every column heading has the same 4px left edge in its person's colour (`ColorEdge` in ui.jsx; no divider between columns; headings end level on the header's rule, the top tile starts 4px under it); your tiles are filled with the whole duty colour; other people's are tinted (`--cp-tile-soft`) behind a full-colour left edge.
  **Months (`utils/rosterMonths.js`)** — records stay one per person-month; the UI works in people (`personKey`). `MonthPicker` (‹, month and year
  lists, ›; go to this month is on the left, on STATISTICS only: on ROSTER the table's own today button scrolls to today and leaves the picked month alone; only when today is not in the table does it bring up the current month, from its first day, then scroll) on ROSTER picks a month ANYONE has (the master may have none: their column is left out
  and a line says so) and on STATISTICS a month the master has; it opens on the current one. The crew list and the Home
  widget use `mergeMonths`. REMOVE removes every month of a person.
  **STATISTICS (`StatsTab.jsx`, `monthStory` in `rosterStats.js`)** — the master only (the code avatars are hidden there): a month route map (`monthMap` in `rosterMap.js`, drawn by `CartoRouteMap`'s `lines`: one 1px line an airport pair, solid once a leg
  has landed, else dashed, grey only if never operated; offline = outline map; no calendar, duties open from the ROSTER tab; flight duties only), then PROGRESS (`Progress`: month totals of hours, sectors, flight duties | dial with the percentage done | the same left to go, dial on top on a
  phone; the next flight under them) across the whole width, four titled panels, always open (DUTIES = ring, unknown days read Others; SUMMARY = duty hours, sectors, longest duty, longest work run, off days;
  Layovers = a flag card a country, nights counted by `layovers`; Places visited = airports by country, the base's first, `placesVisited`); from 640px the panels
  sit two by two. RECORDS under them (`records`: longest sector, most flown route, straight-line km; deadheads left out). App mono font only. Every panel is framed and tinted in
  its own colour like a Qualifications month block (`HUE`, the map too; cards that touch never look alike), inner cards on `--cp-bg2`; a
  panel has a title and at most one summary figure, never a sentence repeating its numbers. Opening the tab counts the figures
  up and fills the dial and ring (`useGrow`, off with animations off).
  Duty colours are fixed per duty type (`KIND_COLOR` + `colorKind`): non-duty days (off, RO, leave) share grey, green is only for
  shared off days, and flights do not follow the accent. Nobody's tiles or name are dimmed (dim reads as inactive).
  **FTL (`rosterFtl.js`)** — per duty only, through `computeFTL`: acclimatised to base, two-pilot crew (cabin rank = cabin crew), report
  time in base-local, preceding rest from the previous busy duty's release, planned FDP = report to last arrival; no weekly / monthly /
  yearly limits. The detail sheet says so. 'tight' = within 30 minutes of the maximum.
  **View by sync code (`utils/rosterView.js`, `services/rosterViewCloud.js`, `components/RosterCodes.jsx`)** — one code window for Roster, Briefing and Duty Log (`components/CodeWindow.jsx`: TYPE by default | SCAN with the camera inside the window, running only there; recent codes as rows with the middle hidden; `CodeEntry` = the "Have a code?" row that opens it; each module keeps its own remembered codes). A row above the roster, its first face in line with the tabs,
  switches between MY ROSTER and up to 5 remembered codes (`cp_roster_view_codes`, named after the owner); The row is your pixel face, then the other buttons: each code is its owner's pixel face (`seed`, kept with the code; letters until known) in their colour (`colorCodes`) with an eye badge (the faces not in view are grey and dim) for view only, and a QR one that adds a code; tapping the
  open code closes it. The module always opens on your own roster; a device with none opens on the code viewed last (`viewCodes.js`:
  `cp_roster_view_last`, `App.jsx` fetches it at app start with `preloadView`), its row starting with a square add roster button, and only with no code remembered on the add roster screen, which has the
  code box (no switching row there). A code being fetched shows the Duty Log's `ScanViewfinderLoader`; a refresh of one already open shows a spinner. The state is a chip at the title's top right (`ViewChip`): green VIEW ONLY · code, orange OFFLINE / NOT UPDATED with the saved time, red FAILED which a tap turns into the reason. Viewing only GETs the `kind=roster` backup. Each remembered code keeps a copy on the device
  (`cb-rosters` meta `view:<code>`: the read rosters, no PDFs, no qualifications; never backed up), shown at once and offline (`OFFLINE · …`); a refresh downloads only new or changed rosters, 5 side by side.
  Removing the code, or a cloud that has nothing under it any more, deletes the copy (`forgetView`). No tabs, no add,
  no menu, own rosters untouched. The owner is whoever backs up under the code; anyone holding the code can also see its duty logs.
  **Duty window (`DutyDetail.jsx`, `utils/rosterMap.js`)** — titled with the destination city (`destOf`). A flight duty starts with its route on the Briefing's `CartoRouteMap`
  (`legs` = sector numbers, `lineColor`, `still` = no gestures, so a finger scrolls the window); offline it offers the outline map. Under it the
  tabs FLIGHT / CREW / LIMITS (the window grows to a taller tab and never shrinks back; on a phone held sideways the map stands beside them). Local station time is large and white; UTC is always a small gold outlined tag that says UTC.
  Leg cards show each city's country flag (`CountryFlag` in ui.jsx). Each leg's line is the same length with a side-view plane pointing to the arrival. A night stop or layover (also for a flight that lands past midnight) is one line at the foot of the window: a bed-and-zzz icon and "City, Country"
  (`placeOfIata`; NRT reads Narita there, Tokyo everywhere else).
  The roster does not create or open duty logs. **Qualifications** (`ExpiryTab.jsx`, `utils/expiry.js`, stored as `expiry`): added in
  a window (16 full-name items in `utils/expiryItems.js`, or your own); an empty date = no expiry, listed last. The two most urgent dated ones sit on
  top, large (`NextUp`), then a year calendar
  (12 month boxes in one row from 640px, else two rows of 6; the items' own coloured `ExpiryIcon`s in a box of the urgency colour; opens on the year of the
  earliest expiry), and the list under it: EXPIRED, one block a month, LATER, NO EXPIRY, each block in its urgency
  colour. The top two are in the list as well. Date logic: `timeline` in `utils/expiry.js`. From 640px the list is two columns
  (date order: cut where half the cards are, `halves`; A–Z: half each). **Lines** run from each calendar month to
  its block (or to each card where there is no month block: expired, later, A–Z), down lanes between the two columns (one column:
  in the right margin) (`Wires`, geometry in `utils/expiryWires.js`; measured off the screen and followed while cards glide).
  A tap on a month box or heading fades everything else.
  Sort: Earliest expiry (default) or A–Z (one flat list, `cp_roster_quals_sort`); sort, + and the year (‹ year ›, which drives the
  calendar) sit in the title bar on a phone, else in the tab row. Every card has a pencil, and a paperclip when it has a file (opens the file straight away). Cards are not pressable: only the pencil opens the window (what / when it expires / its file; Delete is in there too and asks
  first, `ConfirmDeleteModal`). ATTACH FILE in that window keeps ONE file (PDF up to 10 MB, or a picture redrawn as a JPEG of at most 2000 px) per qualification
  (`services/qualFile.js`, `FileViewer.jsx`; the window shows its first page as a thumbnail, a tap opens the file). It is stored on this device only, in the `meta` store as
  `file:<id>` (`store.files` = which ids have one), and is NEVER part of the backup: whoever holds the sync code can read that. Replacing or
  removing asks first and takes effect on SAVE. Deleting the qualification, here or on another device, deletes its file. The input has no
  `capture` on purpose: iPhone and iPad then offer camera, library and files.
  **Backup (`services/rosterCloud.js`, `utils/rosterSync.js`, `api/dutylog-sync.js` `&kind=roster`)** — under the Duty Log's sync code, in
  the same inbox handler (no new function; closed to the CVR site): each PDF as base64 (id = `syncId(rosterId)`, label name · month),
  plus one `roster-settings` JSON entry (master, order, expiry, `removed` = { cloud id: time }). One pass (module open, every change,
  app back on screen): merge settings (newer copy wins, deletions add up), drop what another device deleted, DELETE what this one
  deleted, pull what is missing or newer in the cloud, push what the cloud lacks or has older (a pulled or sent roster keeps the cloud's sent time as `addedAt`, so
  it is never sent back). A pass reads deletions afresh at every step (a delete made mid-pass once came
  back) and runs once more if asked for meanwhile (`rosterCloud.test.js`). Importing a month already stored asks "Replace?" first. No sync code = device only. Anyone holding the code can read the rosters. Not tested against a live
  Firestore, only the fake one (`api/_dutylog-sync.test.js`) and the pure `rosterSync` logic.
- **Row SYNC buttons (Saved Briefings list, Duty Log list)** — each sends ONLY its own row. Taps join ONE app-wide
  line (`services/syncQueue.js`, read with `useSyncQueue()`; keys `b:<id>` / `l:<id>` / `all`), shared by both lists
  and Settings' CREATE QR (a job `all`), and the uploads go one at a time in the order tapped: the running row shows
  SYNCING, the others "◷ QUEUED" (tap = take it out of the line); Settings' button shows QUEUED and waits too. The line
  lives outside React (keeps going across tab switches) and is not saved. A failure is shown per list
  (`error.briefing` / `error.log`) and the next row still goes; a 403 drops everything waiting. NOT in parallel on
  purpose: the per-log PUT reads the whole stored log array, changes one log and writes it all back (no transaction),
  so two logs sent together can lose one while the app shows SYNCED. Duty-log `put()` waits and retries once on a 429
  (20 requests a minute), like the briefing `call()`. `syncOneBriefing(id)` (`pushSaves` with
  one save, deletes nothing) and `syncOneLog(id)` (`pushLog` → `PUT /api/dutylog-sync?code=…&logId=…` body `{ log,
  deviceId }`: the server replaces or adds that one log in the stored array, same owner check and size limit).
  Linked items are NOT synced along (a briefing's cloud copy may lack its duty-log link until that log is synced).
  A log counts as synced when `updatedAt` <= the later of the global `lastSyncedAt` (set when the code is made or
  imported) and its own `logSyncedAt[id]` (`isLogSynced`).
- **Deleting removes the cloud copy (`services/cloudDelete.js`)** — there is no whole-device SYNC button any more.
  `deleteLog` and `deleteSavedBriefing` queue `{ kind, id, code }` in the duty log store's `pendingDeletes` (only with a
  sync code); each goes up through the sync line (DELETE `?logId=` for a log, `&kind=briefing&id=` for a briefing) and is
  kept until the server answers: retried on the next delete, app start or `online`. A 403 (another device owns the
  code) drops it. An item back on the device (import) is not deleted. Nothing is ever removed just because it is
  missing here.
- **Saved Briefings cloud backup (`services/briefingCloud.js`,
  `components/SavedBriefingsCloud.jsx`, `api/dutylog-sync.js` `&kind=briefing`)** —
  works like the Duty Log's backup and shares its sync code, owner device and
  function (Vercel is at the 12-function cap). Settings → About → Cloud sync has `CREATE QR` (makes the code and
  pushes the duty logs, then the saves) and, once there is a code, `QR CODE` (QR, code, COPY) and the CVR bookmark;
  the bookmark row is for Batik Air Malaysia only, and its COPY also unfolds the setup steps and the bookmark text (the ▶ by the row name opens and closes them); after that each row's SYNC sends changes and deleting removes the cloud copy. Each briefing is its own Firestore
  doc `dutylogs/<code>/briefings/<id>` (entry stored as a JSON string: Firestore
  refuses nested arrays) sent in its own request, since Vercel rejects bodies over
  ~4.5 MB. The map picture is never left off: it is cut into
  700 000-character pieces (`parts` subcollection, `mapParts` count on the briefing
  doc) sent BEFORE the briefing, so a briefing in the cloud always has its whole
  map; a rename does not resend it. The Satellite tab's cloud and winds pictures (`satSnapshot.image`,
  `windSnapshot.image`) go the same way, each in its own pieces (`parts/sat-<n>`, `parts/wind-<n>`, counts
  `satParts` / `windParts`, `?what=sat|wind`), because the text (NOTAMs, weather) plus pictures can pass the
  900 000-byte document limit (a real WMKK→OPKC briefing was 1.05 MB); the entry is sent with `image: null`.
  The row summary carries `satAt` / `windAt` (the pictures' `takenAt`): a different time re-sends only that
  picture. Pieces of a replaced picture are left behind until the briefing is deleted. `call` waits once and
  retries on a 429 (150 briefing requests a minute).
  "Synced" per row = `briefing.cloud.synced[id] ===
  name` (localStorage `cb-briefing-cloud`). The "Have a code?" box on the Saved
  Briefings list VIEWs read-only, as rows in the Saved Briefings style
  (`BriefingRowText`, drawn from a small `row` summary — `briefingRow()` — stored
  beside each cloud briefing so the list needs no download; a briefing uploaded
  without one is re-sent by its row SYNC, map not resent; tapping shows
  `Dots`/`.cp-row-bar` loading; looking a code up shows the Duty Log's
  `ScanViewfinderLoader`; `components/SyncStatus.jsx` is the per-row sync
  status shared with the Duty Log list: spinner + SYNCING, then a SYNCED pop;
  the Settings card shows progress via `syncSaves`' `onProgress`) (tap a row: `openViewedBriefing` opens that one
  briefing as a "Cloud copy · read-only" overlay, `briefing.viewed`, nothing stored
  or claimed, and the METAR/TAF, NOTAM and SIGMET tabs are left alone until its
  "view all NOTAMs" link pauses it), IMPORT replaces the device's saves and makes the
  code this device's code. Tested against a fake Firestore only.
- **Offline briefings** — all four briefing buttons (Briefing, METAR/TAF,
  NOTAM, SIGMET tabs) are disabled offline; there is no offline reuse of a saved
  briefing in `openBriefing` (reopen saves from the Saved Briefings list).
- **AeroDataBox (`api/aerodatabox.js`)** only does one thing now — airport
  runway data (`/airports/{icao}/runways`), used by METAR/TAF's wind-component
  calc. Requires `AERODATABOX_API_KEY` in Vercel env vars (X-RapidAPI-Key from
  rapidapi.com/aedbx-aedbx/api/aerodatabox). There is no flight-status/gate
  lookup here or anywhere else in the app — Malaysia Airports' gate finder
  (`api/gatefinder.js`) uses Malaysia Airports' own public API directly, not
  AeroDataBox or SkyLink.
- **Melbourne and Sydney in the Aerodromes tab** (`api/_airports.js`,
  answered by the same `api/gatefinder.js`, because the project is at Vercel's
  12-function cap) — read from the airports' own website endpoints, keyless and
  undocumented, so they can change or block us: Melbourne
  `/api/data/search` (gate in the list), Sydney `/_a/flights` (list only; the gate
  is in one `/_a/flights/<no>/<id>/departing|picking-up` call per flight, made
  only for the up-to-25 flights returned and skipped for finished ones). Both are
  translated into the Malaysia flight shape. Codeshare names: from that day's
  flights, then the Malaysia airline list in `Aerodromes.jsx`, else the
  bare flight number. Times are airport-local; today starts an hour ago.
  `vercel dev` cannot serve the Vite app here; verify the UI with `npm run dev`
  plus the handler run directly in node.
- **Perth and Brisbane (aviationstack)** — their own sites sit behind bot checks
  (Cloudflare / "Client Challenge") that block server requests, and getting past
  those is not on, so they use aviationstack's FREE plan (`/v1/flights`, needs
  `AVIATIONSTACK_API_KEY` in Vercel env vars; without it the tab says "not set
  up"). The plan is ~100 requests a month and non-commercial, today only (any
  other date is `function_access_restricted`), so the UI limits these two to
  flight-number search, today, and `fetchAviationstack` does one
  `flight_iata` + `dep_iata`/`arr_iata` request per search (identical searches
  within 10 min reuse the answer, in memory only). Limit errors come back as 429
  `usage_limit_reached` / `daily_usage_limit_reached` / `fair_use_limit_reached`
  (allowance used up) or `rate_limit_reached` (short throttle); the quota's reset
  date is not documented anywhere reachable, so read it off the dashboard. Each codeshare partner comes
  back as its own record beside the operating flight; `fromAviationstack` folds
  them. Times are airport-local labelled "+00:00". Gates matched the airports'
  own sites on 9 of 10 checked flights (small regional flights can lack one, e.g.
  WO342); there is no gate-open/boarding status, so the gate box stays grey.
- **CARTO basemaps (`CartoRouteMap.jsx`)** — the briefing's Dark/Vector map
  tabs load vector styles directly from `basemaps.cartocdn.com` (client-side,
  no proxy). CARTO now requires an API key on every basemap request (this
  used to be optional); get a free one at carto.com/basemaps/apikey and set
  it as `VITE_CARTO_API_KEY` in Vercel env vars. Their query param is `key`,
  not `api_key`. Without a key, the map tab shows "Map unavailable".
- **SkyLink (`api/skylink.js`)** is fallback-only for METAR/TAF and NOTAM —
  aviationweather.gov and autorouter.aero are always primary (see
  `weatherAPI.js` / `notamAPI.js`), SkyLink only gets called if those fail.
  Its `aircraft` / `aircraft-performance` resources exist in the proxy but
  have no frontend caller currently.
- **Satellite tab, CLOUD view (`SatelliteViewer.jsx` is the shell: tabs CLOUD | WINDS | STORMS (`ModeStrip.jsx`, the Calculator-style strip; `BriefingTabBar.jsx` stays for the saved
  briefing window) over one box of choices: BRIEFING (the Duty Log's `LinkPicker` + `LinkChips`), REGION (a `Seg`, only
  with no briefing picked) and the WINDS flight LEVEL (a `Seg`); `CloudPane.jsx`, `SatPicture.jsx`, `services/satelliteSnapshot.js`,
  `utils/satSnapshot.js` + `satFrames.js`)** — in Flight Data. A still infrared cloud picture, no
  loop. Nothing downloads when the tab opens or a choice changes: the box's button (FETCH SATELLITE IMAGE, then
  RETAKE; the shell counts presses per view + briefing/region(/level) and passes `n` to each pane, which reports
  `{ hasPic, busy }` back) starts the build, with the loader (retakes too); a stored picture or one fetched earlier this
  visit just shows. The STORMS region dots still load the small storm list on their own. Pick a saved briefing: its fetched picture is
  attached to the save as `satSnapshot` ({ image JPEG data URL, takenAt, sats, credits }, IndexedDB,
  `attachSatSnapshot` in the store); RETAKE replaces it; offline it shows the stored one. A saved
  briefing that has a cloud or a winds picture gets a SATELLITE tab in its window (`BriefingView.jsx`, `SavedSatellite.jsx`: CLOUD and WINDS sub-tabs, the one not made yet says so). With no briefing
  picked it shows a region still (not kept). In the cloud sync as pieces, like the map (see Saved Briefings
  cloud backup).
  How the picture is made: ONE finished image per satellite for the route's area (not map tiles):
  NASA GIBS WMS (`gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi`: Himawari-9, GOES-East/West) and
  EUMETSAT EUMETView WMS (`view.eumetsat.int/geoserver/wms`: Meteosat IODC and MTG 0°). Both are
  keyless and browser-readable. A satellite returns transparent pixels outside its view, so each is
  drawn only in the band of longitudes it is nearest to (halfway between neighbours, `satBands`), with a
  dashed seam line. Under them is GIBS `BlueMarble_ShadedRelief_Bathymetry` (dimmed) with the cloud at 55% opacity,
  so land and sea still show (the plain cloud picture hid them); on top, `Coastlines_15m` as a white line with a
  dark edge, then the route and airport codes drawn with Canvas 2D. Things learned the hard way:
  GIBS publishes a frame in pieces, so the newest frame can exist under the satellite but be empty
  where the route is: a 32 px probe under the satellite (a missing frame is an 83-byte blank PNG,
  status 200), then the band's own picture must be >= 50% filled, else step back 10 min.
  GIBS WMS has a ~3° gap just east of the date line when asked for one wide picture, so every
  request is cut in two at ±180° (`bandPieces`) and the halves are put together.
  EUMETSAT returns the NEAREST image for a time that does not exist, so the newest time comes from
  the layer's own small capabilities file; it is slow (seconds to tens of seconds, more pixels is
  slower), so Meteosat is asked for at most 200 000 pixels, its requests run one after another, and
  the timeout is 60 s. Meteosat is plain grayscale, so it looks darker than NASA's colour-enhanced
  images. EUMETSAT's data policy wording was NOT read: check it before relying on this, and keep
  "© EUMETSAT" on the picture. NASA is never given a key. Tile layers stop at zoom 6 (not used here).
- **Satellite tab, WINDS view (`WindPane.jsx`, `WindPicture.jsx`, `services/windSnapshot.js`, `utils/grib2.js`,
  `gfsIndex.js`, `windPicture.js`; map drawing shared with the CLOUD picture in `services/mapPicture.js`)** —
  the second view of the Satellite tab in Flight Data (there is no separate Winds tile). A still winds-aloft
  picture at FL100/180/240/300/340/390 (default FL340): speed shading (the jet stream), wind barbs, the route and
  airport codes over the same relief map. Same flow as CLOUD: pick a saved briefing and it is built once, valid for
  the OFP's departure time (else now), kept in the save as `windSnapshot` (`attachWindSnapshot`), shown offline,
  shown in the saved briefing's SATELLITE tab (`SavedSatellite.jsx`: CLOUD and WINDS sub-tabs); none picked = region still, not kept. RETAKE or another
  level rebuilds it. Both views stay mounted once opened (the shell hides the other one) and only the visible one
  downloads. In the cloud sync as pieces. While a first picture is built (no old picture to keep showing) the picture
  area shows `SatLoader.jsx`: a satellite circling a globe plus step chips (`utils/loaderSteps.js`, different words for
  CLOUD and WINDS), for show only like the METAR/TAF loader; the picture is held back until every chip has had its
  700 ms turn.
  Data: NOAA GFS 1° forecast on AWS (`noaa-gfs-bdp-pds`, public domain, keyless, open to browsers incl. Range
  requests). Each run has a text index (`.idx`) listing every message's byte offset, so only the east-west and
  north-south wind at one pressure level are fetched (~52 KB each, instead of a ~43 MB file). The 1° files have a
  forecast every 3 hours (f001 does not exist). A run appears ~3.5 h after its nominal hour, so the newest of the
  last four runs that has the wanted forecast hour is used. Flight level to pressure: FL100=700, FL180=500,
  FL240=400, FL300=300, FL340=250, FL390=200 hPa. The GRIB2 messages are packed with template 5.3 (complex packing
  + spatial differencing); `grib2.js` is a ~90-line decoder for just that (the repo "gods-eye-view" decodes with a
  40 MB ecCodes WASM build on its server, far too heavy for a PWA). Checked against NOAA's own winds aloft
  forecast (aviationweather.gov FD text, 12 station/level pairs): mean difference 3.6 kt and 3°. It is a MODEL
  FORECAST, not the WAFC charts airlines use (those need a registered account): the picture says so.
- **Satellite tab, STORMS view (`StormPane.jsx`, `StormPicture.jsx`, `services/stormSnapshot.js`, `cycloneData.js`,
  `utils/cyclones.js`; drawing in `mapPicture.js` `drawStorms`)** — the third view of the Satellite tab. Current tropical
  cyclones on the relief map with the route (no cloud, no wind), plus a list under the picture (wind, position,
  advisory time, distance to the route). Unlike CLOUD/WINDS it is NEVER saved into a briefing (storms change within
  hours): it is built from the picked briefing's route (or the region) each visit, held in memory while you switch
  views, needs internet, and the saved briefing window has no STORMS tab.
  Data: GDACS (UN/EC; storm data from JTWC, NHC and others), keyless, but it now answers BROWSER requests with a bot-check
  page / redirect and no CORS header (found 8 Nov 2026: the view said "unavailable"), while plain server requests get the JSON. So
  `services/cycloneData.js` asks `/api/isigmet?gdacs=list|<geometry URL>` (the SIGMET function, which only fetches those two kinds of
  GDACS URL; the project is at the function cap). Only storms GDACS has NAMED are listed (an invest like Windy's "94L" is not).
  `gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP?eventlist=TC` lists current storms (filter `iscurrent`), and
  each storm's `url.geometry` file (~460 KB) has the track (32 two-point LineStrings that chain into ONE line from
  genesis to the end of the forecast; the `forecast` flag is a boolean, not the string 'True'), the cone
  (`Poly_Cones`), the 60/90/120 km/h wind swath along the WHOLE track (`Poly_Green/Orange/Red` labelled "NN km/h"; the
  forecast-time ones are not used) and one wind area per track point named by its time (`Point_Polygon_*`, label
  "01/11 06:00 UTC": its centroid snaps to the track point and names the forecast dates). The storm's list position is
  "now": the track point nearest to it splits past from forecast. Only storms whose track or cone reaches the picture
  (plus 3° margin) are fetched. Terms of GDACS NOT read: check before relying on it. Positions are advisory-grade.
  GIBS quirk found on the way: BlueMarble relief at an EXACT request size (e.g. 658x560) can come back with a strip
  at one edge empty, while the same box at another width is complete; `loadBaseLayers` checks the relief for
  see-through pixels and retries at 1.3x, 0.8x, 1.7x the width (the map is stretched to fit anyway). A single request
  crossing the date line has its own ~3° gap, hence the cut at ±180° (`bandPieces`).
  Tap for details: a storm's marker on the picture (a transparent button over the image, placed from `at` = the storm's
  pixel as fractions) opens a small card with a CLOSE button and FULL DETAILS; a storm's line opens and closes to show
  strength wording, movement (heading/speed from the timed track points around now, `stormMovement`), countries, start,
  the forecast centres with their times (`forecastRows`; every track point has its time in `trackMs`, from the wind-area
  labels, year taken from the advisory), the distance of each from the route and where the centre comes nearest, the
  briefing's airports it reaches (`airportsAtRisk`: inside a wind swath or the cone, or within 150 NM of the centre or
  forecast track; only with a briefing picked) and a link to GDACS's report. No trend: GDACS labels every track segment
  with the storm's one current category, so a forecast intensity cannot be read from it; no pressure or gusts either.
  Region buttons in the STORMS view get a dot (alert colour, count if several) when a storm's CENTRE is in or within 5° of
  the region (`stormsInRegion`, from the same storm list, kept 10 min by `fetchStormList`; not shown with a briefing picked).
- **Dev-only `npm audit` findings** (esbuild/vite/vitest) — not shipped to
  production; do not `npm audit fix --force` (it pulls a breaking Vite major).
  See SECURITY.md.

# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

