import React, { useState, lazy, Suspense } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useCalculatorStore } from './store/calculatorStore'
import { loadLastPosition } from './modules/prayer/services/geolocation'
import ErrorBoundary from './components/ErrorBoundary'
import { guardLeave } from './utils/leaveGuard'
import { LauncherGrid, LauncherBar } from './components/Navigation'
import BrandBanner from '@brand/BrandBanner'
import SettingsIcon from '@brand/SettingsIcon'
import SplashScreen from '@brand/SplashScreen'
import UpdatePrompt from '@brand/UpdatePrompt'
import { useUpdate } from '@brand/useUpdate'
import { fontCss } from '@brand/FontPicker'
import { METAR_CACHE_KEY } from './utils/moduleCacheKeys'
import { useOnlineStatus } from './utils/useOnlineStatus'
import TabLoading from './components/TabLoading'
import DashboardHome from './components/DashboardHome'
import { preloadView } from './modules/roster/services/viewCodes'
import SettingsPanel from './components/settings/SettingsPanel'
import LiveAlertHost from './LiveAlert'
import { showAlert } from './alertBus'
import { APP_VERSION, resolveAccentId } from './appConstants'
import { usePresence, ANIM_SPEED_MS, pageMs } from './useTransitionAnim'
import PageSwitch from './components/PageSwitch'
import { useScrollLock } from './useScrollLock'

// Each tab is code-split into its own chunk, loaded on demand when first opened.
// vite-plugin-pwa precaches every emitted chunk, so offline still works.
const CombinedCalculator      = lazy(() => import('./components/CombinedCalculator'))
// One component, two tabs: it shows only the modes it is given.
const CalculatorTab = (p) => <CombinedCalculator {...p} modes={['basic', 'scientific', 'time']} />
const ConvertTab    = (p) => <CombinedCalculator {...p} modes={['convert']} />
const InterpolationCalculator = lazy(() => import('./components/InterpolationCalculator'))
const B737Performance         = lazy(() => import('./components/B737Performance'))
const CurrencyCalculator      = lazy(() => import('./components/CurrencyCalculator'))
const BriefingModule          = lazy(() => import('./components/BriefingModule'))
const METARTAFCalculator      = lazy(() => import('./components/METARTAFCalculator'))
const NotamViewer             = lazy(() => import('./components/NotamViewer'))
const SigmetViewer            = lazy(() => import('./components/SigmetViewer'))
const Aerodromes              = lazy(() => import('./components/Aerodromes'))
const SatelliteViewer         = lazy(() => import('./components/SatelliteViewer'))
const FTLCalculator           = lazy(() => import('./components/FTLCalculator'))
const WorldTimeCalculator     = lazy(() => import('./components/WorldTimeCalculator'))
const PrayerModule            = lazy(() => import('./modules/prayer'))
// Not a CALCULATORS tab, but still worth code-splitting — it pulls in the
// airports database, and eagerly importing it here would drag that into
// the main bundle instead of only loading it when Briefing actually opens.
const BriefingView            = lazy(() => import('./components/BriefingView'))
const DutyLogModule           = lazy(() => import('./modules/dutylog'))
const RosterModule            = lazy(() => import('./modules/roster'))
const PrayerBackgroundSync = lazy(() => import('./modules/prayer/PrayerBackgroundSync'))

export const CALCULATORS = [
  { id: 'calculator',    icon: '🧮',  name: 'Calculator',     component: CalculatorTab },
  { id: 'convert',       icon: '🔄',  name: 'Convert',        component: ConvertTab },
  { id: 'interpolation', icon: '📐',  name: 'Interpolation',  component: InterpolationCalculator },
  { id: 'b737perf',      icon: '✈️', name: 'B737 Performance', component: B737Performance },
  { id: 'currency',      icon: '💱',  name: 'Currency',       component: CurrencyCalculator },
  { id: 'briefing',      icon: '🗺️', name: 'Briefing',       component: BriefingModule },
  { id: 'metartaf',      icon: '🌤️', name: 'METAR/TAF',      component: METARTAFCalculator },
  { id: 'notam',         icon: '📋',  name: 'NOTAM',          component: NotamViewer },
  { id: 'sigmet',        icon: '⛈️',  name: 'SIGMET',         component: SigmetViewer },
  { id: 'gatefinder',    icon: '🛬',  name: 'Aerodromes', component: Aerodromes },
  { id: 'satellite',     icon: '🛰️', name: 'Satellite',      component: SatelliteViewer },
  { id: 'ftl',           icon: '⏳',  name: 'Flight Time Limitations', component: FTLCalculator },
  { id: 'dutylog',       icon: '🛫',  name: 'Duty Log',       component: DutyLogModule },
  { id: 'roster',        icon: '👥', name: 'Roster',         component: RosterModule },
  { id: 'worldtime',     icon: '🌐',  name: 'World Time',     component: WorldTimeCalculator },
  { id: 'prayer',        icon: '🕌',  name: 'Qiblat & Solat', component: PrayerModule },
]

// Sets the PWA home-screen badge when METAR data is stale (>30 min).
// Clears it when fresh. No-ops silently on browsers without the Badge API.
function useMETARBadge() {
  React.useEffect(() => {
    if (!('setAppBadge' in navigator)) return
    const update = () => {
      try {
        const c = JSON.parse(localStorage.getItem(METAR_CACHE_KEY))
        if (!c?.fetchedAt || !c?.results) { navigator.clearAppBadge?.(); return }
        const ageMin = (Date.now() - c.fetchedAt) / 60000
        if (ageMin > 30) navigator.setAppBadge(1)
        else navigator.clearAppBadge?.()
      } catch { navigator.clearAppBadge?.() }
    }
    update()
    const t = setInterval(update, 60_000)
    return () => { clearInterval(t); navigator.clearAppBadge?.() }
  }, [])
}

export default function App() {
  const {
    activeCalculator, setActiveCalculator,
    darkMode, setDarkMode,
    settings, updateSettings,
    briefing, resumeBriefing,
  } = useCalculatorStore(useShallow(s => ({
    activeCalculator: s.activeCalculator, setActiveCalculator: s.setActiveCalculator,
    darkMode: s.darkMode, setDarkMode: s.setDarkMode,
    settings: s.settings, updateSettings: s.updateSettings,
    briefing: s.briefing, resumeBriefing: s.resumeBriefing,
  })))

  const isOnline = useOnlineStatus()
  // "Back online" pill when the connection returns (not on first load)
  const wasOnline = React.useRef(isOnline)
  React.useEffect(() => {
    if (isOnline && !wasOnline.current) showAlert('Back online')
    wasOnline.current = isOnline
  }, [isOnline])
  useMETARBadge()
  const update = useUpdate('superapp')

  // Leaving a screen that has a guard (the Duty Log's edit page) asks it first; the same tab never does.
  const handleSelectCalculator = React.useCallback((id) => {
    const go = () => setActiveCalculator(id)
    if (id === activeCalculator) go(); else guardLeave(go)
  }, [setActiveCalculator, activeCalculator])

  const [showSplash, setShowSplash] = useState(true)
  const onSplashFinish = React.useCallback(() => setShowSplash(false), [])
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsInitialTab, setSettingsInitialTab] = useState('appearance')
  const openSettingsAbout = React.useCallback(() => {
    setSettingsInitialTab('about')
    setSettingsOpen(true)
  }, [])
  // Title bar: tap the logo and it hides; the logo and Settings move into the top row. Device-local, not synced.
  // barAnim is set only while the bar folds: 'tap' (the logo, one page speed) or 'move' (Home to a tool or back,
  // from the tap, as long as the whole page move: old page out and new page in).
  const [barHidden, setBarHidden] = useState(() => { try { return localStorage.getItem('cp_titlebar_hidden') === '1' } catch { return false } })
  const [barAnim, setBarAnim] = useState(false)
  const toggleBar = React.useCallback(() => {
    const next = !barHidden
    setBarAnim('tap')
    setBarHidden(next)
    try { next ? localStorage.setItem('cp_titlebar_hidden', '1') : localStorage.removeItem('cp_titlebar_hidden') } catch { /* storage blocked */ }
  }, [barHidden])
  const openSettingsAppearance = React.useCallback(() => { setSettingsInitialTab('appearance'); setSettingsOpen(true) }, [])
  const [fading, setFading] = React.useState(false)
  // Keeps Settings on screen for its exit animation (all close paths — ✕,
  // backdrop, Escape — just set settingsOpen false).
  const settingsPresence = usePresence(settingsOpen)
  useScrollLock(settingsPresence.mounted)

  // The tool on screen: a page move keeps the old page, and its layout, until it has left.
  const [shownTool, setShownTool] = useState(activeCalculator)
  const isLauncherHome = !activeCalculator // the bar goes by where you are heading, not by the page still on screen
  const [barHome, setBarHome] = useState(isLauncherHome)
  if (barHome !== isLauncherHome) { setBarHome(isLauncherHome); setBarAnim('move') } // in the same render as the fold
  React.useEffect(() => {
    if (!barAnim) return undefined
    const t = setTimeout(() => setBarAnim(false), pageMs() * (barAnim === 'move' ? 2 : 1) + 80)
    return () => clearTimeout(t)
  }, [barAnim, barHidden, isLauncherHome])
  // The Roster panel is wider than the rest: how wide the leaving page's panel is, read while it is still there.
  const mainRef = React.useRef(null)
  const fromWidth = React.useRef(0)
  React.useLayoutEffect(() => { fromWidth.current = mainRef.current?.offsetWidth || 0 }, [activeCalculator])
  // The arriving panel starts at that width and widens or shrinks to its own, at the page's speed.
  const resizePanel = page => {
    const main = page?.querySelector('main')
    const from = fromWidth.current, to = main?.offsetWidth
    if (!from || !to || Math.abs(from - to) < 2 || !pageMs()) return
    const easing = getComputedStyle(document.documentElement).getPropertyValue('--cb-ease').trim() || 'ease'
    main.animate?.([{ maxWidth: `${from}px` }, { maxWidth: `${to}px` }], { duration: pageMs(), easing })
  }
  // The title bar only hides inside a tool: Home has no row to hold the logo, so it always shows the full bar.
  // The saved choice (barHidden) is untouched and applies again when a tool opens.
  const titleBarHidden = barHidden && !isLauncherHome

  // Same bottom offset the Resume Briefing pill uses below — shared so the
  // page can reserve equivalent space at the end of scrollable content,
  // otherwise the pill ends up sitting on top of the last tile or button
  // once you've scrolled all the way down (only matters on narrow viewports
  // where content spans edge-to-edge instead of leaving margin beside it).
  // Only for a PAUSED briefing (the NOTAM "view all" tab-jump hides it but keeps it alive, unsaved):
  // saved briefings are reopened from the Briefing tab's list, so they do not get a pill.
  const showResumePill = !briefing.open && !!briefing.data
  // On the Briefing tab the Generate bar sits at the bottom, so the pill rides above it.
  const resumePillBottomOffset = 16 + (activeCalculator === 'briefing' ? 64 : 0)
  // The pill and the offline banner slide in and out instead of popping.
  const pillPresence = usePresence(!!showResumePill)
  const offlinePresence = usePresence(!isOnline)

  const currentCalc      = activeCalculator ? CALCULATORS.find(c => c.id === activeCalculator) : undefined
  const shownCalc        = shownTool ? CALCULATORS.find(c => c.id === shownTool) : undefined
  const rowCalc          = React.useRef(shownCalc) // the tool row keeps its last tool while it folds away
  if (shownCalc || currentCalc) rowCalc.current = shownCalc || currentCalc // from Home it opens before the page is there
  const CurrentComponent = currentCalc?.component
  // The calculator tab fills the exact remaining screen space (see
  // CombinedCalculator.jsx) instead of being sized by its content, so its
  // button grid can flex-fill both width and height with no empty margins
  // and no scroll — every other tab keeps today's normal scrolling page.
  const isFull = id => ['calculator', 'convert'].includes(id)
  const isCalcFullScreen = isFull(activeCalculator) // the page being built
  const isShownFullScreen = isFull(shownTool)       // the frame around the page on screen

  // ── Theme mode → effective darkMode (auto follows system, live) ────────
  React.useEffect(() => {
    const mode = settings.themeMode || 'dark'
    if (mode === 'auto') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)')
      const apply = () => setDarkMode(mq.matches)
      apply()
      mq.addEventListener('change', apply)
      return () => mq.removeEventListener('change', apply)
    }
    setDarkMode(mode === 'dark')
  }, [settings.themeMode, setDarkMode])

  // ── Accent colour ──────────────────────────────────────────────────────
  React.useEffect(() => {
    document.documentElement.setAttribute('data-accent', resolveAccentId(settings.accentColor))
  }, [settings.accentColor])

  // ── UI font ────────────────────────────────────────────────────────────
  React.useEffect(() => {
    document.documentElement.style.setProperty('--cb-font-mono', fontCss(settings.fontType))
  }, [settings.fontType])

  // ── Card style ─────────────────────────────────────────────────────────
  React.useEffect(() => {
    document.documentElement.setAttribute('data-card', settings.cardStyle || 'elevated')
  }, [settings.cardStyle])

  // ── High contrast ──────────────────────────────────────────────────────
  React.useEffect(() => {
    document.documentElement.setAttribute('data-hico', settings.highContrast ? 'true' : 'false')
  }, [settings.highContrast])

  // A device with no roster of its own shows the sync code viewed last: fetched now, so the Roster tool opens on it.
  React.useEffect(() => { preloadView().catch(() => {}) }, []) // the Roster tool tries again and says what went wrong

  // ── Animation speed + reduced motion ───────────────────────────────────
  // --cp-page-dur is Page transitions (PageSwitch.jsx); --cp-dur drives everything else (0ms when animations are off).
  // data-reduce-motion switches off the leftover animation/transition rules
  // in index.css — when animations are off or the device asks for it.
  React.useEffect(() => {
    const off = settings.animEnabled === false
    const ms = off ? 0 : ANIM_SPEED_MS[settings.animSpeed] || ANIM_SPEED_MS.normal
    document.documentElement.style.setProperty('--cp-dur', `${ms}ms`)
    document.documentElement.style.setProperty('--cb-dur', `${ms}ms`) // the brand kit's speed (motion.css)
    document.documentElement.dataset.inner = settings.animStyle // how unfolding blocks and window tabs move (@brand/motion)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => document.documentElement.setAttribute('data-reduce-motion', off || reduce.matches ? 'true' : 'false')
    apply()
    reduce.addEventListener('change', apply)
    return () => reduce.removeEventListener('change', apply)
  }, [settings.animEnabled, settings.animStyle, settings.animSpeed])

  React.useEffect(() => {
    const ms = settings.pageEnabled === false ? 0 : ANIM_SPEED_MS[settings.pageSpeed] || ANIM_SPEED_MS.normal
    document.documentElement.style.setProperty('--cp-page-dur', `${ms}ms`)
  }, [settings.pageEnabled, settings.pageSpeed])

  // ── Sync darkMode → data-theme + persist ──────────────────────────────
  React.useEffect(() => {
    const theme = darkMode ? 'dark' : 'light'
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('cb-theme', theme)
    // Keep the status-bar band the same colour as the header/top-edge strip.
    // The tag is replaced, not edited: iOS tends to ignore a changed attribute.
    const c = getComputedStyle(document.documentElement).getPropertyValue('--cb-surface-0').trim()
    if (c) {
      document.querySelectorAll('meta[name="theme-color"]').forEach(old => old.remove())
      const m = document.createElement('meta')
      m.name = 'theme-color'
      m.content = c
      document.head.append(m)
    }
  }, [darkMode])

  // Theme change with a brief cross-fade
  const handleThemeChange = (mode) => {
    if (mode === settings.themeMode) return
    setFading(true)
    setTimeout(() => {
      updateSettings({ themeMode: mode })
      setTimeout(() => setFading(false), 80)
    }, 140)
  }

  const zoom = Number(settings.fontScale) || 1

  // ── Escape key closes settings ─────────────────────────────────────────
  React.useEffect(() => {
    if (!settingsOpen) return
    const onKey = (e) => { if (e.key === 'Escape') setSettingsOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [settingsOpen])

  // ── Zoom: use CSS zoom where supported, transform: scale fallback for old Firefox
  const [zoomSupported] = React.useState(() => {
    try { return window.CSS?.supports?.('zoom', '1.1') ?? true } catch { return true }
  })
  // The header and the nav bar under it stay fixed at the top (see the wrapper below). Their height is
  // published as CSS variables so what else sticks to the top (the FTL result panel, the Duty Log editor) and
  // what scrolls into view (html's scroll-padding-top) stops below them instead of sliding underneath.
  // --cb-chrome-h is in the app's own (zoomed) pixels; --cb-chrome-px is on-screen pixels.
  const chromeRef = React.useRef(null)
  React.useLayoutEffect(() => {
    const el = chromeRef.current
    if (!el) return undefined
    const publish = () => {
      const root = document.documentElement.style
      root.setProperty('--cb-chrome-h', `${el.offsetHeight}px`)
      root.setProperty('--cb-chrome-px', `${Math.round(el.getBoundingClientRect().height)}px`)
    }
    publish()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(publish)
    ro?.observe(el)
    window.addEventListener('resize', publish)
    return () => { ro?.disconnect(); window.removeEventListener('resize', publish) }
  }, [])
  const zoomStyle = zoom === 1 ? {} : zoomSupported
    ? { zoom }
    : { transform: `scale(${zoom})`, transformOrigin: 'top left',
        width: `${(1 / zoom) * 100}vw`, minHeight: `${(1 / zoom) * 100}vh` }

  // ── Auto-compact in landscape on short screens (iPad/phone landscape) ──
  const [landscapeCompact, setLandscapeCompact] = React.useState(false)
  React.useEffect(() => {
    const check = () => {
      setLandscapeCompact(
        window.innerWidth > window.innerHeight && window.innerHeight < 850
      )
    }
    check()
    window.addEventListener('resize', check)
    window.addEventListener('orientationchange', check)
    return () => {
      window.removeEventListener('resize', check)
      window.removeEventListener('orientationchange', check)
    }
  }, [])

  // Page moves between tools. The launcher home counts as "before" every tool,
  // so opening a tool from it always slides in from the right; tool-to-tool
  // follows the CALCULATORS order.
  const toolOrder = React.useMemo(() => ['__home', ...CALCULATORS.map(c => c.id)], [])

  return (
    <>
      {showSplash && <SplashScreen onFinish={onSplashFinish} />}
      {/* Keeps prayer times fresh app-wide so the dashboard widget works without
          opening the Qiblat & Solat tab. Gated on an already-known location so
          users who've never set one don't pay for the adhan.js chunk. */}
      {loadLastPosition() && (
        <Suspense fallback={null}>
          <PrayerBackgroundSync />
        </Suspense>
      )}
      <div style={{
        ...(isShownFullScreen
          ? { height: `calc(100dvh / ${zoom})`, display: 'flex', flexDirection: 'column', overflow: 'hidden' }
          : { minHeight: '100vh' }),
        background: 'var(--cp-bg)',
        fontFamily: 'var(--cb-font-body)',
        opacity: fading ? 0 : 1,
        transition: 'opacity 0.14s ease',
        '--cb-zoom': zoom, // the tool switcher menu divides its max height by it
        ...zoomStyle,
      }}>

        {/* Header + top navigation: one block that stays fixed at the top while the page scrolls (index.css
            .cb-top-chrome; not on a phone held sideways). Both have opaque backgrounds, so nothing shows
            through. z-index 30: above the page's own menus (10), below every pop-up window (400+). */}
        <div ref={chromeRef} className="cb-top-chrome" data-bar-hidden={titleBarHidden} data-bar-anim={!!barAnim} data-bar-move={barAnim === 'move'}>
        {/* Status-bar band (notch / clock area): stays when the title bar hides, so the row below never slides under it. */}
        <div style={{ height: 'calc(env(safe-area-inset-top) + var(--ios-edge, 0px))', background: 'var(--cb-surface-0)' }} />
        {/* ── Header: collapses to nothing when hidden (tap the logo) ──── */}
        <div className="cp-collapse" data-open={!titleBarHidden}>
        <div className="cp-collapse-in" {...(titleBarHidden ? { inert: '' } : {})}>
        <header style={{
          // Top 11px matches the status-bar band + top-edge strip (surface-0), then
          // fades into the gradient so no border shows where they meet.
          background: 'linear-gradient(180deg, var(--cb-surface-0) 0, var(--cb-surface-0) 11px, transparent 44px), linear-gradient(135deg, var(--cb-surface-0) 0%, var(--cb-surface-1) 60%, var(--cb-surface-0) 100%)',
          borderBottom: '1px solid var(--cp-border)',
        }}>
          <div className="cp-header-row" style={{ maxWidth: 960, margin: '0 auto', display: 'flex',
            alignItems: 'center', justifyContent: 'space-between', paddingRight: 24 }}>

            {/* minWidth:0 lets this shrink instead of pushing the settings
                button off-screen at large font-scale on a narrow phone. */}
            <div style={{ minWidth: 0, overflow: 'hidden', position: 'relative' }}>
              <BrandBanner subtitle="PILOT UTILITY SUITE" />
              {/* Transparent tap target over the logo mark (the kit's banner stays untouched) */}
              {!isLauncherHome && <button type="button" className="cp-logotap" onClick={toggleBar} aria-label="Hide title bar" title="Hide title bar" />}
            </div>

            <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
              <button
                onClick={() => { setSettingsInitialTab('appearance'); setSettingsOpen(true) }}
                className="cp-btn cp-settings-btn"
                style={{ position: 'relative' }}
                title={update.needRefresh ? 'Settings · update available' : 'Settings'}
                aria-label="Open settings"
              >
                <SettingsIcon size={16} />
                {update.needRefresh && (
                  <span style={{
                    position: 'absolute', top: -2, right: -2,
                    width: 9, height: 9, borderRadius: '50%',
                    background: 'var(--cp-acc)',
                    border: '1px solid var(--cp-bg2)',
                  }} />
                )}
              </button>
            </div>
          </div>
        </header>
        </div>
        </div>

        {/* ── Top row: inside a tool only. With the title bar hidden it also holds the logo and Settings ── */}
        <div className="cp-collapse" data-open={!isLauncherHome}>
          <div className="cp-collapse-in" {...(isLauncherHome ? { inert: '' } : {})}>
            <LauncherBar calc={rowCalc.current} calcs={CALCULATORS}
              onHome={rowCalc.current ? () => guardLeave(() => setActiveCalculator(null)) : undefined}
              onSelect={handleSelectCalculator} onShowBar={toggleBar} onSettings={openSettingsAppearance}
              updateAvailable={update.needRefresh} />
          </div>
        </div>
        </div>

        {/* ── Main content ─────────────────────────────────────────────── */}
        {/* the page: a tool change moves all of it; the header and tool bar stay put */}
        <PageSwitch pageKey={activeCalculator || '__home'} order={toolOrder} appear
          onSwap={page => { setShownTool(activeCalculator); window.scrollTo(0, 0); resizePanel(page) }} // a page opens at its top
          style={isShownFullScreen ? { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } : undefined}>
        <main key={activeCalculator || '__home'} ref={mainRef}
          className={`${isCalcFullScreen ? '' : 'cp-main'}${activeCalculator ? '' : ' cb-grid-bg'}`}
          style={{
            maxWidth: activeCalculator === 'roster' ? 'var(--cp-roster-max, 1600px)' : 960, margin: '0 auto', width: '100%', // the month table has a column per person
            ...(isCalcFullScreen
              ? { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: '8px 12px 12px', overflowY: 'auto' } // scrolls when too short for the keys
              : {
                  padding: landscapeCompact ? '12px 24px 24px' : '24px 24px 48px',
                  ...(showResumePill ? {
                    paddingBottom: `max(${landscapeCompact ? 24 : 48}px, calc(${resumePillBottomOffset + 56}px + env(safe-area-inset-bottom)))`,
                  } : {}),
                }),
          }}
        >
          {!activeCalculator ? (
            <>
              <DashboardHome onSelect={handleSelectCalculator} widgets={settings.dashboardWidgets} />
              <LauncherGrid calcs={CALCULATORS} favourites={settings.favourites || []}
                onFavourites={favourites => updateSettings({ favourites })} onSelect={handleSelectCalculator} />
            </>
          ) : (
            <div className={isCalcFullScreen ? 'cp-card-bg2 cp-pane' : 'cp-card-bg2 cp-tool-card cp-pane'} style={{
              border: '1px solid var(--cp-border)',
              borderRadius: 4,
              // Clip (not scroll) sideways overflow so the slide-in can never
              // widen the page for a moment.
              overflowX: 'clip',
              ...(isCalcFullScreen
                ? { flex: '1 0 auto', display: 'flex', flexDirection: 'column', padding: '10px' } // fills the space, never shrinks under the keys
                : { padding: landscapeCompact ? '16px' : '24px', zoom: landscapeCompact ? 0.82 : undefined,
                    // the last three: what .cp-roster-page needs to fit the screen
                    ...(landscapeCompact ? { '--cb-top-chrome': 'calc(var(--cb-top-chrome-base, 0px) / 0.82)', '--cb-card-zoom': 0.82, '--cb-card-pad': '16px', '--cb-main-top': '12px' } : {}) }),
            }}>
              <div key={activeCalculator}
                style={isCalcFullScreen ? { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } : undefined}>
                <ErrorBoundary name={currentCalc?.name} resetKey={activeCalculator}>
                  <Suspense fallback={<TabLoading />}>
                    {CurrentComponent && (
                      <CurrentComponent
                        clockFormat={settings.clockFormat || '24hr'}
                        {...(currentCalc.id === 'dutylog' ? { onOpenSettings: openSettingsAbout } : {})}
                      />
                    )}
                  </Suspense>
                </ErrorBoundary>
              </div>
            </div>
          )}
        </main>
        </PageSwitch>

        {/* ── Footer ──────────────────────────────────────────────────── */}
        <footer style={{
          borderTop: '1px solid var(--cp-border3)',
          padding: '12px 24px',
          textAlign: 'center',
          fontFamily: 'var(--cb-font-mono)',
          fontSize: 11,
          color: 'var(--cp-dim)',
          letterSpacing: '0.12em',
          lineHeight: 1.8,
        }}>
          <div>CLAUDEBORNE PILOT UTILITY SUITE · {APP_VERSION}</div>
        </footer>
      </div>

      {/* ── Offline banner ───────────────────────────────────────────── */}
      {offlinePresence.mounted && (
        <div className={`cp-offline-banner cp-pill-in${offlinePresence.closing ? ' is-closing' : ''}`}>
          ⊘ OFFLINE · SHOWING LAST FETCHED DATA
        </div>
      )}

      <LiveAlertHost />

      {/* ── Update prompt ────────────────────────────────────────────── */}
      <UpdatePrompt ready={!showSplash} update={update} />

      {/* ── Settings overlay ─────────────────────────────────────────── */}
      {settingsPresence.mounted && (
        <>
          {/* the brand SettingsWindow brings its own dimmed backdrop */}
          <SettingsPanel
            onThemeChange={handleThemeChange}
            settings={settings}
            onUpdate={updateSettings}
            onClose={() => setSettingsOpen(false)}
            closing={settingsPresence.closing}
            initialTab={settingsInitialTab}
            update={update}
          />
        </>
      )}

      {/* ── Briefing window — for a briefing opened from outside the Briefing tab
           (which shows its own inside the page). Rendered here (not inside a tab)
           so switching tabs doesn't unmount it. Wrapped in the same
           ErrorBoundary every tab gets — without it, a render error here
           (e.g. an unexpected shape in cached/fetched data) white-screens
           the whole app instead of failing gracefully. `key` on BriefingView
           forces a real remount whenever the session changes — its fetch
           effect only runs once per mount, so without this, two openBriefing
           calls close enough together to land in the same React batch (no
           observable unmount in between) leave it silently showing stale
           loading/error state for the new route instead of refetching. Keyed
           on savedId too (not just route) — two saved entries for the same
           route (e.g. a turnaround) must still force a remount when switching
           between them, or the old one's title/tab state would linger. ── */}
      {briefing.open && !briefing.inPanel && (
        <ErrorBoundary name="Briefing" resetKey={`${briefing.route?.dep}-${briefing.route?.arr}-${briefing.savedId || ''}-${briefing.open}`}>
          <Suspense fallback={null}>
            <BriefingView key={briefing.savedId || `${JSON.stringify(briefing.route)}-new`} />
          </Suspense>
        </ErrorBoundary>
      )}

      {/* ── Resume Briefing pill — shown only while a briefing is paused (the
           NOTAM "view all" tab-jump hid it but it is still live, possibly unsaved). ── */}
      {pillPresence.mounted && (
        <button
          className={`cp-pill-in${pillPresence.closing ? ' is-closing' : ''}`}
          onClick={resumeBriefing}
          style={{
            position: 'fixed', right: 16, zIndex: 95,
            bottom: `calc(${resumePillBottomOffset}px + env(safe-area-inset-bottom))`,
            display: 'flex', alignItems: 'center', gap: 7,
            padding: '10px 16px', borderRadius: 999, cursor: 'pointer',
            background: 'var(--cp-bg2)', border: '1px solid var(--cp-acc)',
            boxShadow: '0 6px 20px rgba(0,0,0,0.35)',
            fontFamily: 'var(--cb-font-mono)', fontSize: 11, fontWeight: 700,
            letterSpacing: '0.1em', color: 'var(--cp-acc)',
          }}
        >
          ✈ RESUME BRIEFING
        </button>
      )}
    </>
  )
}
