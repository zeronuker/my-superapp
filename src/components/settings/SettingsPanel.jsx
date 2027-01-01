import React, { Fragment, lazy, Suspense } from 'react'
import PageSwitch from '../PageSwitch'
import { ICON_SETS } from '../TabIcon'
import TabLoading from '../TabLoading'
import { CHANGELOG } from '../../changelog'
import Changelog from '@brand/Changelog'
import { APP_VERSION, resolveAccentId } from '../../appConstants'
import { ANIM_SPEED_MS } from '../../useTransitionAnim'
import SettingsWindow, { SettingsSection, SettingsRow, Seg, Switch, Reveal } from '@brand/SettingsWindow'
import Select from '@brand/Select'
import AccentSwatches from '@brand/AccentSwatches'
import FontPicker from '@brand/FontPicker'
import SizeSlider from '@brand/SizeSlider'

// Named export → adapt to the default shape React.lazy expects (same chunk as PrayerModule)
const PrayerSettings = lazy(() =>
  import('../../modules/prayer').then(m => ({ default: m.PrayerSettings })))
const DutyLogBackupSync = lazy(() =>
  import('../../modules/dutylog').then(m => ({ default: m.DutyLogBackupSync })))

// ── Settings tabs ───────────────────────────────────────────────────────────
// The standard ClaudeBorne Settings window (brand-kit SettingsWindow): tabs on the left, the chosen tab
// on the right; full screen with a slim icon column on a phone. Prayer lives in TOOLS as its own group.
const SETTINGS_TABS = [
  { id: 'appearance', label: 'Appearance', hint: 'theme · text · motion',             icon: 'palette' },
  { id: 'navigation', label: 'Widgets',    hint: 'clock · prayer · METAR · duty',     icon: 'nav' },
  { id: 'tools',      label: 'Modules',    hint: 'roster · weather · NOTAM · prayer', icon: 'tools' },
  { id: 'about',      label: 'About',      hint: 'update · sync · changelog',         icon: 'about' },
]

const SHORT_SELECT = { width: 116, fontSize: 12 } // same small text on a phone (the 16px there is for real inputs)

// ── Settings Panel ──────────────────────────────────────────────────────────
export default function SettingsPanel({ onThemeChange, settings, onUpdate, onClose, closing = false, initialTab = 'appearance', update }) {
  const [activeTab, setActiveTab] = React.useState(
    SETTINGS_TABS.some(t => t.id === initialTab) ? initialTab : 'appearance')
  const dash = settings.dashboardWidgets || {}
  const setDash = (k, v) => onUpdate({ dashboardWidgets: { ...dash, [k]: v } })
  const animOn = settings.animEnabled !== false
  const anim = { ms: animOn ? ANIM_SPEED_MS[settings.animSpeed] || ANIM_SPEED_MS.normal : 0 }
  const pageOn = settings.pageEnabled !== false
  const speeds = [{ value: 'normal', label: 'Normal' }, { value: 'slow', label: 'Slow' }, { value: 'slower', label: 'Slower' }]
  // A tab is inside the window, so it follows Animations like the rest of it: old out, then new in.
  const wrapPane = (id, pane) => (
    <PageSwitch inner pageKey={id} order={SETTINGS_TABS.map(t => t.id)} className="cbs-pane-in"
      onSwap={el => { el.parentElement.scrollTop = 0 }}><Fragment key={id}>{pane}</Fragment></PageSwitch>
  )

  return (
    <SettingsWindow appName="SuperApp" version={APP_VERSION} tabs={SETTINGS_TABS} active={activeTab}
      onTab={setActiveTab} onClose={onClose} closing={closing} anim={anim} wrapPane={wrapPane} zIndex={199}>

      {activeTab === 'appearance' && (
        <>
          <SettingsSection title="Theme">
            <SettingsRow label="Mode" wide>
              <Seg label="Theme"
                options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }, { value: 'auto', label: 'Auto' }]}
                value={settings.themeMode || 'dark'}
                onChange={v => onThemeChange(v)}
              />
            </SettingsRow>
            <SettingsRow label="Accent" wide>
              <AccentSwatches value={resolveAccentId(settings.accentColor)} onChange={v => onUpdate({ accentColor: v })} />
            </SettingsRow>
            <SettingsRow label="Card style" wide>
              <Seg label="Card style"
                options={[{ value: 'flat', label: 'Flat' }, { value: 'elevated', label: 'Raised' }, { value: 'glass', label: 'Glass' }]}
                value={settings.cardStyle || 'elevated'}
                onChange={v => onUpdate({ cardStyle: v })}
              />
            </SettingsRow>
            <SettingsRow label="Icons" wide={ICON_SETS.length > 2}>
              <Seg label="Icons"
                options={ICON_SETS.map(s => ({ value: s.id, label: s.label }))}
                value={settings.iconSet || 'classic'}
                onChange={v => onUpdate({ iconSet: v })}
              />
            </SettingsRow>
          </SettingsSection>

          <SettingsSection title="Readability">
            <SettingsRow label="Font" wide>
              <FontPicker value={settings.fontType || 'jetbrains'} onChange={v => onUpdate({ fontType: v })} />
            </SettingsRow>
            <SettingsRow label="Text size" wide>
              <SizeSlider value={Number(settings.fontScale) || 1} onChange={v => onUpdate({ fontScale: v })} />
            </SettingsRow>
            <SettingsRow label="High contrast">
              <Switch label="High contrast" on={settings.highContrast || false} onChange={v => onUpdate({ highContrast: v })} />
            </SettingsRow>
            <SettingsRow label="Clock format">
              <Seg label="Clock format"
                options={[{ value: '24hr', label: '24 hr' }, { value: '12hr', label: '12 hr' }]}
                value={settings.clockFormat || '24hr'}
                onChange={v => onUpdate({ clockFormat: v })}
              />
            </SettingsRow>
          </SettingsSection>

          <SettingsSection title="Page transitions">
            <SettingsRow label="Page transitions" hint="Moving from one page to another">
              <Switch label="Page transitions" on={pageOn} onChange={v => onUpdate({ pageEnabled: v })} />
            </SettingsRow>
            <Reveal open={pageOn}>
              <SettingsRow label="Style" wide>
                <Seg label="Page transition style"
                  options={[{ value: 'slide', label: 'Slide' }, { value: 'rise', label: 'Rise' }, { value: 'fade', label: 'Fade' }]}
                  value={['rise', 'fade'].includes(settings.pageStyle) ? settings.pageStyle : 'slide'}
                  onChange={v => onUpdate({ pageStyle: v })}
                />
              </SettingsRow>
              <SettingsRow label="Speed" wide>
                <Seg label="Page transition speed" options={speeds}
                  value={settings.pageSpeed || 'normal'}
                  onChange={v => onUpdate({ pageSpeed: v })}
                />
              </SettingsRow>
            </Reveal>
          </SettingsSection>

          <SettingsSection title="Animation">
            <SettingsRow label="Animations" hint="Inside a page and its windows. Reduced motion on your device turns both off">
              <Switch label="Animations" on={animOn} onChange={v => onUpdate({ animEnabled: v })} />
            </SettingsRow>
            <Reveal open={animOn}>
              <SettingsRow label="Style" wide>
                <Seg label="Animation style"
                  options={[{ value: 'slide', label: 'Slide' }, { value: 'rise', label: 'Rise' }, { value: 'cascade', label: 'Cascade' }]}
                  value={['rise', 'cascade'].includes(settings.animStyle) ? settings.animStyle : 'slide'}
                  onChange={v => onUpdate({ animStyle: v })}
                />
              </SettingsRow>
              <SettingsRow label="Speed" wide>
                <Seg label="Animation speed" options={speeds}
                  value={settings.animSpeed || 'normal'}
                  onChange={v => onUpdate({ animSpeed: v })}
                />
              </SettingsRow>
            </Reveal>
          </SettingsSection>

          <SettingsSection title="Feedback">
            <SettingsRow label="Haptic" hint="A small buzz when you tap">
              <Switch label="Haptic" on={!!settings.haptic} onChange={v => onUpdate({ haptic: v })} />
            </SettingsRow>
            <Reveal open={!!settings.haptic}>
              <SettingsRow label="Haptic strength" wide>
                <Seg label="Haptic strength"
                  options={[{ value: 'light', label: 'Low' }, { value: 'medium', label: 'Med' }, { value: 'heavy', label: 'High' }]}
                  value={settings.hapticIntensity || 'medium'}
                  onChange={v => onUpdate({ hapticIntensity: v })}
                />
              </SettingsRow>
            </Reveal>
          </SettingsSection>
        </>
      )}

      {activeTab === 'navigation' && (
        <>
          <SettingsSection title="Dashboard widgets">
            <SettingsRow label="UTC clock">
              <Switch label="UTC clock" on={dash.utc !== false} onChange={v => setDash('utc', v)} />
            </SettingsRow>
            <SettingsRow label="Next prayer">
              <Switch label="Next prayer" on={dash.prayer !== false} onChange={v => setDash('prayer', v)} />
            </SettingsRow>
            <SettingsRow label="METAR status">
              <Switch label="METAR status" on={dash.metar !== false} onChange={v => setDash('metar', v)} />
            </SettingsRow>
            <SettingsRow label="Next duty (Roster)">
              <Switch label="Next duty" on={dash.roster !== false} onChange={v => setDash('roster', v)} />
            </SettingsRow>
          </SettingsSection>

        </>
      )}

      {activeTab === 'tools' && (
        <>
          <SettingsSection title="Roster">
            <SettingsRow label="Months shown in a row">
              <Select className="cbs-select" style={SHORT_SELECT} aria-label="Roster months shown" value={settings.rosterMonths}
                onChange={v => onUpdate({ rosterMonths: v })}
                options={[1, 2, 3, 4, 5, 6].map(n => ({ value: n, label: `${n} ${n === 1 ? 'Month' : 'Months'}` }))} />
            </SettingsRow>
          </SettingsSection>

          <SettingsSection title="METAR / TAF">
            <SettingsRow label="Default history">
              <Select className="cbs-select" style={SHORT_SELECT} aria-label="Default history" value={Number(settings.defaultHistory)}
                onChange={v => onUpdate({ defaultHistory: v })}
                options={[1, 2, 3, 6, 12, 24].map(h => ({ value: h, label: `${h} ${h === 1 ? 'Hour' : 'Hours'}` }))} />
            </SettingsRow>
          </SettingsSection>

          <SettingsSection title="NOTAM">
            <SettingsRow label="Sort within location" wide>
              <Seg label="NOTAM sort"
                options={[{ value: 'relevance', label: 'Relevance' }, { value: 'category', label: 'Category' }]}
                value={settings.notamSort}
                onChange={v => onUpdate({ notamSort: v })}
              />
            </SettingsRow>
          </SettingsSection>

          <SettingsSection title="Currency">
            <SettingsRow label="Number format">
              <Seg label="Number format"
                options={[{ value: 'en', label: '1,000' }, { value: 'eu', label: '1.000' }]}
                value={settings.numberFormat}
                onChange={v => onUpdate({ numberFormat: v })}
              />
            </SettingsRow>
          </SettingsSection>

          <SettingsSection title="Qiblat & Solat">
            <Suspense fallback={<TabLoading compact />}>
              <PrayerSettings />
            </Suspense>
          </SettingsSection>
        </>
      )}

      {activeTab === 'about' && (
        <>
          <SettingsSection title="App update">
            <UpdateChecker update={update} />
          </SettingsSection>

          <SettingsSection title="Cloud sync">
            <Suspense fallback={<TabLoading compact />}>
              <DutyLogBackupSync />
            </Suspense>
          </SettingsSection>

          <SettingsSection title="Changelog">
            <SettingsRow full>
              <Changelog changelog={CHANGELOG} />
            </SettingsRow>
          </SettingsSection>
        </>
      )}
    </SettingsWindow>
  )
}

// ── Update checker ──────────────────────────────────────────────────────────
function UpdateChecker({ update }) {
  const { current, needRefresh, updateServiceWorker, checkForUpdate, checkingUpdate, updateChecked, autoUpdateDisabled, setAutoUpdateDisabled } = update

  return (
    <>
      <SettingsRow label="Version"
        hint={needRefresh ? 'A new version is ready' : updateChecked && !checkingUpdate ? "You're on the latest version" : null}>
        <span className={'cbs-value' + (needRefresh ? '' : ' on')}>{APP_VERSION} · build {current.version}</span>
      </SettingsRow>
      <SettingsRow full>
        {needRefresh ? (
          <button type="button" className="cbs-btn primary" onClick={() => updateServiceWorker(true)}>Update now</button>
        ) : (
          <button type="button" className="cbs-btn" onClick={checkForUpdate} disabled={checkingUpdate}>
            {checkingUpdate ? 'Checking…' : 'Check for updates'}
          </button>
        )}
      </SettingsRow>
      <SettingsRow label="Disable auto-update">
        <Switch label="Disable auto-update" on={autoUpdateDisabled} onChange={setAutoUpdateDisabled} />
      </SettingsRow>
    </>
  )
}
