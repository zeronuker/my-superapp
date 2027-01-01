import { create } from 'zustand'
import { makeBriefingId, autoBriefingName, sortByNewest, pickNextAfterDelete } from '../utils/savedBriefings'
import { loadSavesChecked, idbBackend, isQuotaError, loadCloudState, saveCloudState } from '../services/briefingStorage'
import { syncSnapshotCaches } from '../services/briefingSync'
import { keepActual } from '../utils/ofpAttach'
import useDutyLogStore from '../modules/dutylog/store/dutylogStore'
import { showAlert } from '../alertBus'

// Named, manually-managed saves (unlike every cb-*-cache key, which is a
// single slot with a 12h auto-expiry) — never expires, capped, only changed
// by an explicit save/rename/delete. Stored in IndexedDB (briefingStorage.js).
export const BRIEFING_SAVES_CAP = 100
// Pre-Saved-Briefings single-slot cache (open:false pause/resume) — actively
// discarded, not migrated, the first time this loads post-update.
const LEGACY_BRIEFING_CACHE_KEY = 'cb-briefing-cache'
try { localStorage.removeItem(LEGACY_BRIEFING_CACHE_KEY) } catch (_) {}

const OLD_FONT_SCALES = { compact: 0.88, normal: 1, large: 1.13, cockpit: 1.26 }

export const DEFAULT_SETTINGS = {
  fontScale:      1,          // text zoom 0.85-1.30 (old saves 'compact'|'normal'|'large'|'cockpit' convert on load)
  fontType:       'jetbrains',// UI font id from @brand/FontPicker FONTS
  haptic:         true,
  hapticIntensity:'medium',   // 'light' | 'medium' | 'heavy' — global strength
  numberFormat:   'en',       // 'en' (1,000.00) | 'eu' (1.000,00)
  defaultHistory: 3,
  favourites:     [],         // tool ids pinned on Home, in the order pinned (max 6)
  notamSort:      'relevance',// 'relevance' | 'category'  (NOTAM sort within a location)
  themeMode:      'dark',     // 'dark' | 'light' | 'auto'  (auto follows system)
  accentColor:    'teal',     // 'gradient' | 'emerald' | 'gold' | 'rose' | 'violet' (old ids resolve via appConstants)
  highContrast:   false,      // cockpit / bright-light readability mode
  cardStyle:      'elevated', // 'flat' | 'elevated' | 'glass'
  iconSet:        'classic',  // 'classic' (emoji) | image set id from ICON_SETS
  clockFormat:    '24hr',     // '24hr' | '12hr' — global, applies to all clocks
  dashboardWidgets: { utc: true, prayer: true, metar: true, roster: true },
  rosterMonths:   2,          // 1-6: months the Roster table runs through, from the month picked
  pageEnabled:    true,       // page transitions: moving from one page to another (DESIGN.md 7.1)
  pageStyle:      'slide',    // 'slide' | 'rise' | 'fade'
  pageSpeed:      'normal',   // 'normal' | 'slow' | 'slower'
  animEnabled:    true,       // animations: things inside a page, and tabs inside windows
  animStyle:      'slide',    // 'slide' | 'rise' | 'cascade'
  animSpeed:      'normal',   // 'normal' | 'slow' | 'slower'
}

export const DEFAULT_CURRENCY_BASE = 'MYR'
export const DEFAULT_CURRENCY_LIST = ['AUD', 'JPY', 'IDR', 'SGD', 'CNY', 'AED', 'USD', 'INR', 'KRW']
export const DEFAULT_QUICK_BASE_CURRENCIES = ['MYR', 'IDR', 'AUD', 'CNY', 'JPY']
export const QUICK_BASE_MAX = 5

function loadCurrencyPrefs() {
  try {
    const raw = localStorage.getItem('cb-currency-prefs-v2')
    if (!raw) return { base: DEFAULT_CURRENCY_BASE, list: DEFAULT_CURRENCY_LIST, quickBase: DEFAULT_QUICK_BASE_CURRENCIES }
    const parsed = JSON.parse(raw)
    return {
      base: parsed.base || DEFAULT_CURRENCY_BASE,
      list: Array.isArray(parsed.list) && parsed.list.length ? parsed.list : DEFAULT_CURRENCY_LIST,
      quickBase: Array.isArray(parsed.quickBase) && parsed.quickBase.length ? parsed.quickBase : DEFAULT_QUICK_BASE_CURRENCIES,
    }
  } catch (_) { return { base: DEFAULT_CURRENCY_BASE, list: DEFAULT_CURRENCY_LIST, quickBase: DEFAULT_QUICK_BASE_CURRENCIES } }
}
function saveCurrencyPrefs(base, list, quickBase) {
  try { localStorage.setItem('cb-currency-prefs-v2', JSON.stringify({ base, list, quickBase })) } catch (_) {}
}

const GATEFINDER_KEY = 'cb-gatefinder-state'
export const DEFAULT_GATEFINDER = {
  direction: 'D', terminal: 'KLIA', dayKey: 0, criteria: 'flight', query: '',
  results: null,
}
function loadGatefinderState() {
  try {
    const raw = localStorage.getItem(GATEFINDER_KEY)
    if (!raw) return DEFAULT_GATEFINDER
    return { ...DEFAULT_GATEFINDER, ...JSON.parse(raw) }
  } catch (_) { return DEFAULT_GATEFINDER }
}
function saveGatefinderState(state) {
  try { localStorage.setItem(GATEFINDER_KEY, JSON.stringify(state)) } catch (_) {}
}

function loadSettings() {
  try {
    const s = localStorage.getItem('cb-settings')
    if (!s) return DEFAULT_SETTINGS
    const parsed = JSON.parse(s)
    const merged = { ...DEFAULT_SETTINGS, ...parsed }
    // Deep-merge nested objects so partial saved values don't drop new keys
    merged.dashboardWidgets = { ...DEFAULT_SETTINGS.dashboardWidgets, ...(parsed.dashboardWidgets || {}) }
    // Migrate: derive themeMode from the old cb-theme flag on first run
    if (!parsed.themeMode) {
      try {
        const t = localStorage.getItem('cb-theme')
        merged.themeMode = t === 'light' ? 'light' : 'dark'
      } catch (_) { merged.themeMode = 'dark' }
    }
    // Migrate: before Page transitions existed, the one Animations setting covered pages too
    if (parsed.pageEnabled === undefined) merged.pageEnabled = merged.animEnabled !== false
    if (parsed.pageStyle === undefined) merged.pageStyle = merged.animStyle === 'slide' ? 'slide' : 'rise' // pages have no Cascade
    if (parsed.pageSpeed === undefined) merged.pageSpeed = merged.animSpeed
    // Migrate: the old 4-step font size becomes the same zoom on the fine slider
    if (typeof merged.fontScale === 'string') merged.fontScale = OLD_FONT_SCALES[merged.fontScale] || 1
    // Strip removed settings (auto-refresh; the tabs / grouped navigation styles and their tab order and
    // default tab) rather than leaving them orphaned in storage forever.
    const REMOVED = ['autoRefresh', 'navStyle', 'tabPosition', 'tabOrder', 'defaultTab']
    if (REMOVED.some(k => k in merged)) {
      REMOVED.forEach(k => delete merged[k])
      try { localStorage.setItem('cb-settings', JSON.stringify(merged)) } catch (_) {}
    }
    if (!Array.isArray(merged.favourites)) merged.favourites = []
    return merged
  } catch (_) { return DEFAULT_SETTINGS }
}

export const useCalculatorStore = create((set, get) => ({
  // ── Calculator state ────────────────────────────────────────────────────
  edto: {
    aircraft: 'b737-8', variant: 'leap-1b25', weight: '',
    isaDeviation: '', antiIce: 'none',
    longRangeCruiseAlt: null, kias310Alt: null,
  },
  goAround: {
    aircraft: 'b737-8', variant: 'leap-1b25', weight: '',
    oat: '', pressureAltitude: '', speedOffset: '',
    bleedConfig: 'packsOn', antiIce: 'none', icingConditions: false,
    results: null,
  },
  quickTurnaround: {
    aircraft: 'b737-8', brakeType: 'steel',
    oat: '', pressureAltitude: '', slopePercent: '', windComponent: '', landingWeight: '',
    results: null,
  },
  brakeCooling: {
    aircraft: 'b737-8', brakeType: 'steel', mode: 'single',
    weight: '', oat: '', pressureAltitude: '', speed: '', windComponent: '',
    event: 'maxMan', reverseThrust: false,
    residualEnergy: '', taxiDistance: '',
    results: null,
  },
  normal:     { display: '0', previousValue: 0, operation: null, expression: '', clearNext: false },
  scientific: { display: '0', expression: '' },
  time: {
    digits: '', multiplier: '', prevMinutes: null, operation: null,
    isMultiplierMode: false, expression: '', result: null, justCalculated: false,
  },
  currency:      { amount: '', ...loadCurrencyPrefs() },
  interpolation: {
    zValues: ['', '', ''],
    rows: [{ x: '', ys: ['', '', ''] }, { x: '', ys: ['', '', ''] }, { x: '', ys: ['', '', ''] }],
    lookupX: '', lookupZ: '', result: '',
  },
  gatefinder: loadGatefinderState(),
  ftl: {
    aircraft: 'aeroplane', crewCat: 'flight', crewType: '2crew', acclimatised: true,
    reportTime: '', diffCabinTime: false, cabinReportTime: '',
    sectors: 1, precedingRest: '',
    longRange: false, longestSector: '',
    delayedReporting: false, actualReportTime: '', delayUndisturbed: false,
    positioning: false, positioningReportTime: '',
    standby: false, standbyStart: '', standbyLocation: 'home', homeShortNotice: false,
    ifr: false, ifrType: 'bunk', ifrRest: '',
    reducedRest: false,
    splitDuty: false, splitRest: '', splitPosSector: true,
    picDisc: false, picActualEnd: '', picLastSector: true,
    tzConvert: false, stationOffset: '', hereOffset: '',
  },

  // ── UI state ────────────────────────────────────────────────────────────
  darkMode: (() => {
    try { const s = localStorage.getItem('cb-theme'); if (s === 'light') return false } catch (_) {}
    return true
  })(),
  activeCalculator: null, // null = the Home launcher
  // ICAO/FIR the NOTAM tab should open + scroll to on arrival (set by Briefing's
  // "view all in NOTAM tab"); NotamViewer clears it once handled.
  notamFocus: null,

  // ── Settings ────────────────────────────────────────────────────────────
  settings: loadSettings(),

  // ── Briefing (cross-module overlay) ────────────────────────────────────
  // Lives here (not local component state) so it survives a tab switch —
  // jumping from the overlay to the standalone NOTAM tab must not lose the
  // already-fetched briefing. `route` is the input the 3 modules hand in
  // (dep/arr/destAlts/enrouteCount/enrouteAlts/firs); `data` is the fetched
  // result for the CURRENT session (unsaved unless `savedId` is set).
  // `saves` is the persistent, capped, named list (sorted newest-first) — the
  // only part of this that survives a reload; `open`/`route`/`data`/`savedId`
  // always start closed/empty, same as before. IndexedDB loads asynchronously,
  // so `saves` starts empty and is filled by initSavedBriefings() right after
  // the store is created (bottom of this file).
  briefing: {
    open: false, route: null, data: null, savedId: null,
    viewed: null,   // a cloud briefing open read-only (openViewedBriefing), not one of `saves`
    inPanel: false, // shown inside the Briefing tab (opened there), else as a window over the current tool
    parked: null,   // the Briefing tab's unsaved briefing while a window covers it; closeBriefing brings it back
    saves: [],
    savesReadFailed: false,   // IndexedDB could not be read at start: `saves` is then not the whole truth (SYNC refuses)
    // Cloud backup state { at, synced: { [id]: name } } — see briefingCloud.js.
    cloud: loadCloudState(),
  },

  // ── Actions ─────────────────────────────────────────────────────────────
  setEDTOAircraft:   (aircraft)  => set(s => ({ edto: { ...s.edto, aircraft, variant: null } })),
  setEDTOVariant:    (variant)   => set(s => ({ edto: { ...s.edto, variant } })),
  setEDTOWeight:     (weight)    => set(s => ({ edto: { ...s.edto, weight } })),
  setEDTOIsaDeviation: (v)       => set(s => ({ edto: { ...s.edto, isaDeviation: v } })),
  setEDTOAntiIce:    (antiIce)   => set(s => ({ edto: { ...s.edto, antiIce } })),
  setEDTOResults:    (l, k)      => set(s => ({ edto: { ...s.edto, longRangeCruiseAlt: l, kias310Alt: k } })),
  setGoAroundAircraft: (aircraft) => set(s => ({ goAround: { ...s.goAround, aircraft, variant: null } })),
  setGoAroundVariant:  (variant)  => set(s => ({ goAround: { ...s.goAround, variant } })),
  setGoAroundField:    (partial)  => set(s => ({ goAround: { ...s.goAround, ...partial } })),
  setGoAroundResults:  (results)  => set(s => ({ goAround: { ...s.goAround, results } })),
  setQuickTurnaroundAircraft: (aircraft) => set(s => ({ quickTurnaround: { ...s.quickTurnaround, aircraft } })),
  setQuickTurnaroundField:    (partial)  => set(s => ({ quickTurnaround: { ...s.quickTurnaround, ...partial } })),
  setQuickTurnaroundResults:  (results)  => set(s => ({ quickTurnaround: { ...s.quickTurnaround, results } })),
  setBrakeCoolingAircraft: (aircraft) => set(s => ({ brakeCooling: { ...s.brakeCooling, aircraft } })),
  setBrakeCoolingField:    (partial)  => set(s => ({ brakeCooling: { ...s.brakeCooling, ...partial } })),
  setBrakeCoolingResults:  (results)  => set(s => ({ brakeCooling: { ...s.brakeCooling, results } })),
  setNormal:         (partial)   => set(s => ({ normal: { ...s.normal, ...partial } })),
  setScientificDisplay: (d)      => set(s => ({ scientific: { ...s.scientific, display: d } })),
  setScientific:     (partial)   => set(s => ({ scientific: { ...s.scientific, ...partial } })),
  setTime:           (partial)   => set(s => ({ time: { ...s.time, ...partial } })),
  setCurrencyAmount: (amount)    => set(s => ({ currency: { ...s.currency, amount } })),
  setCurrencyBase:   (base)      => set(s => {
    const list = s.currency.list.filter(c => c !== base) // base can't also appear in the output list
    saveCurrencyPrefs(base, list, s.currency.quickBase)
    return { currency: { ...s.currency, base, list } }
  }),
  setCurrencyList:   (list)      => set(s => {
    saveCurrencyPrefs(s.currency.base, list, s.currency.quickBase)
    return { currency: { ...s.currency, list } }
  }),
  setQuickBaseCurrencies: (quickBase) => set(s => {
    saveCurrencyPrefs(s.currency.base, s.currency.list, quickBase)
    return { currency: { ...s.currency, quickBase } }
  }),
  resetCurrency:     ()          => set(() => {
    saveCurrencyPrefs(DEFAULT_CURRENCY_BASE, DEFAULT_CURRENCY_LIST, DEFAULT_QUICK_BASE_CURRENCIES)
    return { currency: { amount: '', base: DEFAULT_CURRENCY_BASE, list: DEFAULT_CURRENCY_LIST, quickBase: DEFAULT_QUICK_BASE_CURRENCIES } }
  }),
  setInterpolation:  (partial)   => set(s => ({ interpolation: { ...s.interpolation, ...partial } })),
  setGatefinderField: (partial)  => set(s => {
    const next = { ...s.gatefinder, ...partial }
    saveGatefinderState(next)
    return { gatefinder: next }
  }),
  // scope: 'fields' clears search inputs but keeps the last results on
  // screen; 'all' also clears the results.
  resetGatefinder: (scope) => set(s => {
    const next = scope === 'fields'
      ? { ...DEFAULT_GATEFINDER, results: s.gatefinder.results }
      : { ...DEFAULT_GATEFINDER }
    saveGatefinderState(next)
    return { gatefinder: next }
  }),
  setFTLField:       (partial)   => set(s => ({ ftl: { ...s.ftl, ...partial } })),
  toggleDarkMode:    ()          => set(s => ({ darkMode: !s.darkMode })),
  setDarkMode:       (v)         => set({ darkMode: v }),
  setActiveCalculator: (id)      => set({ activeCalculator: id }),
  setNotamFocus:     (icao)      => set({ notamFocus: icao }),

  // route: { dep, arr, routeText, destAlts, enrouteCount, enrouteAlts, firs, flightDetails? }. Starts a
  // fresh, unsaved session — data:null tells BriefingView to fetch. The buttons that call this are
  // disabled offline; a saved briefing is reopened from the Saved Briefings list (openSavedBriefing).
  openBriefing:     (route)      => set(s => ({ briefing: { ...s.briefing, open: true, inPanel: true, route, data: null, savedId: null } })),
  setBriefingData:  (data)       => set(s => ({ briefing: { ...s.briefing, data } })),
  // Opens an existing save, read-only (Option A — never auto-refreshed). `inPanel`: from the Briefing tab's own list.
  openSavedBriefing: (id, inPanel = false) => set(s => {
    const entry = s.briefing.saves.find(b => b.id === id)
    if (!entry) return {}
    // Fill METAR/TAF, NOTAM and SIGMET with this save (flagged as a snapshot).
    syncSnapshotCaches(entry.route, entry.data)
    const { open, route, data, savedId } = s.briefing
    const parked = !inPanel && open && s.briefing.inPanel && !savedId ? { open, inPanel: true, route, data, savedId } : s.briefing.parked
    return { briefing: { ...s.briefing, open: true, inPanel, parked, route: entry.route, data: entry.data, savedId: id } }
  }),
  // A briefing read from the cloud's VIEW list: shown like a save (snapshot, never refreshed) but
  // not in `saves`, so it is read-only — nothing is stored on this device, and the METAR/TAF, NOTAM
  // and SIGMET tabs are left alone (pauseBriefing fills them only if its NOTAM link is used).
  // `viewed` holds it.
  openViewedBriefing: (entry)    => set(s => (
    { briefing: { ...s.briefing, open: true, inPanel: true, route: entry.route, data: entry.data, savedId: entry.id, viewed: entry } }
  )),
  // Loads the saved list from IndexedDB (migrating the old localStorage list
  // on first run). Merges rather than replaces, so a save made before the
  // load finished is never dropped.
  initSavedBriefings: async () => {
    const { saves: loaded, failed } = await loadSavesChecked()
    set(s => {
      const have = new Set(loaded.map(b => b.id))
      const extra = s.briefing.saves.filter(b => !have.has(b.id))
      return { briefing: { ...s.briefing, savesReadFailed: failed, saves: sortByNewest([...loaded, ...extra]) } }
    })
  },
  // Instant save, no dialog — `name` optional (defaults to route + date +
  // time). Caller is responsible for the at-cap "delete oldest?" prompt
  // (see deleteSavedBriefing) before calling this past BRIEFING_SAVES_CAP.
  // `mapSnapshot` is a data URL of the Static map at save time (null if the
  // Static tab was never opened this session) — the saved offline fallback
  // when the live map can't reload later (see CartoRouteMap.jsx).
  // Writes to storage FIRST and only adds the entry to the list once that
  // succeeded. Resolves { ok: true } or { ok: false, reason } where reason is
  // 'full' (device storage full — caller offers delete-oldest), 'nodata', or
  // 'error' (anything else).
  // `mapView` is where that map was looking (see utils/snapshotHit.js) so the
  // picture's SIGMET zones can be tapped.
  saveBriefing:     async (name, mapSnapshot = null, mapView = null) => {
    const { route, data } = get().briefing
    if (!data) return { ok: false, reason: 'nodata' }
    const savedAt = Date.now()
    const entry = { id: makeBriefingId(), name: (name || '').trim() || autoBriefingName(route, savedAt), route, data, savedAt, mapSnapshot, mapView }
    try { await idbBackend.put(entry) } catch (err) {
      return { ok: false, reason: isQuotaError(err) ? 'full' : 'error' }
    }
    set(s => ({
      briefing: {
        ...s.briefing,
        saves: sortByNewest([...s.briefing.saves, entry]),
        // Only mark the open session as saved if it is still the one we saved.
        savedId: s.briefing.data === data ? entry.id : s.briefing.savedId,
      },
    }))
    showAlert('Briefing saved')
    return { ok: true }
  },
  setBriefingCloud: (cloud) => {
    saveCloudState(cloud)
    set(s => ({ briefing: { ...s.briefing, cloud } }))
  },
  // Cloud import: the saved list becomes exactly `entries` (same replace-all as the Duty Log's
  // import). Resolves { ok: true } or { ok: false, reason: 'full' | 'error' }.
  replaceSavedBriefings: async (entries) => {
    const keep = new Set(entries.map(e => e.id))
    try {
      for (const e of entries) await idbBackend.put(e)
      for (const old of get().briefing.saves) if (!keep.has(old.id)) await idbBackend.remove(old.id)
    } catch (err) { return { ok: false, reason: isQuotaError(err) ? 'full' : 'error' } }
    set(s => ({ briefing: { ...s.briefing, saves: sortByNewest(entries) } }))
    return { ok: true }
  },
  // A new picture makes the cloud copy out of date: its row shows SYNC again until the next sync.
  markBriefingUnsynced: (id) => {
    const { cloud } = get().briefing
    if (!(id in cloud.synced)) return
    const { [id]: _gone, ...synced } = cloud.synced
    get().setBriefingCloud({ ...cloud, synced })
  },
  renameSavedBriefing: async (id, name) => {
    const trimmed = (name || '').trim()
    const current = get().briefing.saves.find(b => b.id === id)
    if (!trimmed || !current) return { ok: false }
    const renamed = { ...current, name: trimmed }
    try { await idbBackend.put(renamed) } catch (_) { return { ok: false } }
    set(s => ({ briefing: { ...s.briefing, saves: s.briefing.saves.map(b => (b.id === id ? renamed : b)) } }))
    return { ok: true }
  },
  // The satellite picture of this save's route (see services/satelliteSnapshot.js), replacing any earlier one.
  attachSatSnapshot: async (id, satSnapshot) => {
    const current = get().briefing.saves.find(b => b.id === id)
    if (!current) return { ok: false }
    const next = { ...current, satSnapshot }
    try { await idbBackend.put(next) } catch (err) { return { ok: false, reason: isQuotaError(err) ? 'full' : 'error' } }
    set(s => ({ briefing: { ...s.briefing, saves: s.briefing.saves.map(b => (b.id === id ? next : b)) } }))
    get().markBriefingUnsynced(id)
    return { ok: true }
  },
  // The winds-aloft picture of this save's route (see services/windSnapshot.js), replacing any earlier one.
  attachWindSnapshot: async (id, windSnapshot) => {
    const current = get().briefing.saves.find(b => b.id === id)
    if (!current) return { ok: false }
    const next = { ...current, windSnapshot }
    try { await idbBackend.put(next) } catch (err) { return { ok: false, reason: isQuotaError(err) ? 'full' : 'error' } }
    set(s => ({ briefing: { ...s.briefing, saves: s.briefing.saves.map(b => (b.id === id ? next : b)) } }))
    get().markBriefingUnsynced(id)
    return { ok: true }
  },
  // An OFP added to a save after it was saved (see utils/ofpAttach.js): its flight details and waypoints, and the
  // map picture redrawn with them — `map` is { image, view }, or null when the OFP had no waypoints to draw (the
  // old picture stays). Replaces the old picture; the rest of the save stays
  // as it was. If this save is the open briefing, the open view gets the same route and data.
  attachOfp: async (id, { route, data, ofpAt }, map) => {
    const current = get().briefing.saves.find(b => b.id === id)
    if (!current) return { ok: false }
    const { actual: _old, ...rest } = current
    const kept = keepActual(current, route.flightDetails)   // actual data belongs to one OFP number: another OFP drops it
    const next = { ...rest, route, data, ofpAt, ...(kept ? { actual: kept } : {}), ...(map ? { mapSnapshot: map.image, mapView: map.view } : {}) }
    try { await idbBackend.put(next) } catch (err) { return { ok: false, reason: isQuotaError(err) ? 'full' : 'error' } }
    set(s => ({
      briefing: {
        ...s.briefing,
        saves: s.briefing.saves.map(b => (b.id === id ? next : b)),
        ...(s.briefing.savedId === id ? { route, data } : {}),
      },
    }))
    get().markBriefingUnsynced(id)
    return { ok: true }
  },
  // Takes the OFP off a save: its Flight Details and actual data go. The route line, map picture and everything else
  // stay (adding the OFP overwrote the earlier map, so there is none to go back to). `ofpAt` moves so SYNC resends it.
  removeOfp: async (id) => {
    const current = get().briefing.saves.find(b => b.id === id)
    if (!current) return { ok: false }
    const { actual: _old, ...rest } = current
    const { flightDetails: _fd, ...route } = current.route
    const next = { ...rest, route, ofpAt: Date.now() }
    try { await idbBackend.put(next) } catch (err) { return { ok: false, reason: isQuotaError(err) ? 'full' : 'error' } }
    set(s => ({
      briefing: {
        ...s.briefing,
        saves: s.briefing.saves.map(b => (b.id === id ? next : b)),
        ...(s.briefing.savedId === id ? { route } : {}),
      },
    }))
    get().markBriefingUnsynced(id)
    return { ok: true }
  },
  // CVR's recorded figures for this save's flight (see utils/cvrActual.js), shown by the Flight Details tab's ACTUAL view:
  // { ...figures, sentAt (when the bookmark sent them), attachedAt }. null removes them. The open view reads them from the save.
  attachActual: async (id, actual) => {
    const current = get().briefing.saves.find(b => b.id === id)
    if (!current) return { ok: false }
    const { actual: _old, ...rest } = current
    const next = actual ? { ...rest, actual } : rest
    try { await idbBackend.put(next) } catch (err) { return { ok: false, reason: isQuotaError(err) ? 'full' : 'error' } }
    set(s => ({ briefing: { ...s.briefing, saves: s.briefing.saves.map(b => (b.id === id ? next : b)) } }))
    get().markBriefingUnsynced(id)
    return { ok: true }
  },
  // The save's own copy of a hand-made duty log link: { logId, sectorId }, or null to drop it. The
  // sector keeps the other copy (`briefingLink`), written by the same handler.
  setSavedBriefingLink: async (id, dutyLink) => {
    const current = get().briefing.saves.find(b => b.id === id)
    if (!current) return { ok: false }
    const { dutyLink: _old, ...rest } = current
    const next = dutyLink ? { ...rest, dutyLink } : rest
    try { await idbBackend.put(next) } catch (_) { return { ok: false } }
    set(s => ({ briefing: { ...s.briefing, saves: s.briefing.saves.map(b => (b.id === id ? next : b)) } }))
    return { ok: true }
  },
  // Manual delete only — saves never auto-expire. Deleting the entry
  // currently open switches the view to the next one in the list, or
  // closes the overlay if none are left. The list only changes once the
  // storage delete succeeded.
  deleteSavedBriefing: async (id) => {
    try { await idbBackend.remove(id) } catch (_) { return { ok: false } }
    set(s => {
      const sorted = sortByNewest(s.briefing.saves)
      const saves = sorted.filter(b => b.id !== id)
      if (s.briefing.savedId !== id) return { briefing: { ...s.briefing, saves } }
      const nextId = pickNextAfterDelete(sorted, id)
      if (!nextId) return { briefing: { ...s.briefing, saves, open: false, route: null, data: null, savedId: null } }
      const next = saves.find(b => b.id === nextId)
      return { briefing: { ...s.briefing, saves, route: next.route, data: next.data, savedId: nextId } }
    })
    useDutyLogStore.getState().queueCloudDelete('briefing', id)
    return { ok: true }
  },
  // Hide without discarding anything — the NOTAM tab-jump link's only
  // caller (useViewAllNotams in BriefingView.jsx). Distinct from
  // closeBriefing: route/data/savedId are left exactly as they were, so
  // resumeBriefing brings back the same in-progress session (saved or not).
  // A cloud copy (`viewed`) did not fill the tabs when it opened, so the jump fills them now.
  pauseBriefing:    ()           => set(s => {
    const { viewed } = s.briefing
    if (viewed) syncSnapshotCaches(viewed.route, viewed.data)
    return { briefing: { ...s.briefing, open: false } }
  }),
  resumeBriefing:   ()           => set(s => ({ briefing: { ...s.briefing, open: true } })),
  // Real close — ✕/Escape/tap-outside. BriefingView shows a "save first?"
  // prompt before calling this when the session is a fresh, unsaved fetch;
  // a currently-open saved entry is simply closed, never altered.
  closeBriefing:    ()           => set(s => ({ briefing: { ...s.briefing, open: false, inPanel: false, parked: null, route: null, data: null, savedId: null, viewed: null, ...s.briefing.parked } })),
  // Reset button path (all 3 modules) — discards an open, unsaved briefing
  // immediately, no prompt. No-ops if the open briefing is already a saved
  // entry, or if nothing has been fetched yet.
  discardUnsavedBriefing: ()     => set(s => {
    if (s.briefing.savedId || !s.briefing.data) return {}
    return { briefing: { ...s.briefing, open: false, route: null, data: null, savedId: null } }
  }),

  updateSettings: (partial) => set(s => {
    const next = { ...s.settings, ...partial }
    try { localStorage.setItem('cb-settings', JSON.stringify(next)) } catch (_) {}
    return { settings: next }
  }),
}))

useCalculatorStore.getState().initSavedBriefings()
