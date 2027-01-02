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
- After all screen changes are done, ask before running `npm run check:brand` (about a second). This overrides
  DESIGN.md section 10. Say plainly if the brand check or the full test was not run.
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
- **Offline**: this is a PWA. Anything that fetches must degrade gracefully when
  offline and avoid triggering network calls that prompt the user. The service
  worker precaches the build output.

## Deploy

Push to `master` → Vercel builds and deploys automatically. Commit/push only
when asked. The service worker caches aggressively; users get an update prompt
(`UpdatePrompt.jsx`) when a new build is available.

## Notes

- **Dev-only `npm audit` findings** (esbuild/vite/vitest) — not shipped to
  production; do not `npm audit fix --force` (it pulls a breaking Vite major).
  See SECURITY.md.

## Feature notes

Detailed notes live in `.claude/rules/`. They load by themselves when a matching file is read. Before planning
work on an area, read its file in full:

- `ui-shell.md`: App.jsx, components, fixed header
- `prayer.md`: the prayer module
- `data-sources.md`: `api/`, weather, NOTAM, route, Aerodromes
- `ofp-import.md`: OFP import and the CVR OFP send
- `cvr-actual-flight.md`: CVR actuals, Flight Details, briefing to duty log
- `dutylog-cloud.md`: Duty Log, cloud sync and delete, saved briefings
- `roster.md`: the Roster tool
- `satellite.md`: the Satellite tab and `api/isigmet.js`

When you change how a feature works, update its note there. Keep every rules file and this file under 200 lines.

## Project habits

- Autorouter: do not change the token code (`api/_autorouterToken.js`, `api/_tokenStore.js`, `api/notam.js`,
  `api/route.js`), the stored token, or the `AUTOROUTER_*` / `FIREBASE_*` variables.
- FTL serves every operation type. CAD 1901 is the only authority: quote it, and confirm the reading first.
- Fill screens with CSS flex or grid, never with JavaScript measuring.
- Asked what is pending: talk only about the current task.
- Stage files by name. Defender wrongly deletes `rosterSync.js`: never commit that deletion.
- Vercel function limit: non-underscore files in `api/` count, so name tests `_x.test.js`.
- CVR site: never automate its login or bot check, and do not call `CreateSync` without IT's OK.
