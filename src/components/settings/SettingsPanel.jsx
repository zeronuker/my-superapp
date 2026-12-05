import React, { lazy, Suspense } from 'react'
import { TabIcon, ICON_SETS } from '../TabIcon'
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
  { id: 'navigation', label: 'Navigation', hint: 'layout · widgets · order',          icon: 'nav' },
  { id: 'tools',      label: 'Modules',    hint: 'weather · NOTAM · currency · prayer', icon: 'tools' },
  { id: 'about',      label: 'About',      hint: 'update · sync · changelog',         icon: 'about' },
]

// ── Settings Panel ──────────────────────────────────────────────────────────
export default function SettingsPanel({ onThemeChange, settings, onUpdate, onClose, closing = false, orderedCalcs, initialTab = 'appearance', update }) {
  const [activeTab, setActiveTab] = React.useState(
    SETTINGS_TABS.some(t => t.id === initialTab) ? initialTab : 'appearance')
  const [orderOpen, setOrderOpen] = React.useState(false)
  const dash = settings.dashboardWidgets || {}
  const setDash = (k, v) => onUpdate({ dashboardWidgets: { ...dash, [k]: v } })
  const animOn = settings.animEnabled !== false
  const anim = { style: settings.animStyle, ms: animOn ? ANIM_SPEED_MS[settings.animSpeed] || ANIM_SPEED_MS.normal : 0 }

  return (
    <SettingsWindow appName="SuperApp" version={APP_VERSION} tabs={SETTINGS_TABS} active={activeTab}
      onTab={setActiveTab} onClose={onClose} closing={closing} anim={anim} zIndex={199}>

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

          <SettingsSection title="Animation">
            <SettingsRow label="Animations" hint="Also off when your device has reduced motion turned on">
              <Switch label="Animations" on={animOn} onChange={v => onUpdate({ animEnabled: v })} />
            </SettingsRow>
            <Reveal open={animOn}>
              <SettingsRow label="Style" wide>
                <Seg label="Animation style"
                  options={[{ value: 'slide', label: 'Slide' }, { value: 'rise', label: 'Fade rise' }, { value: 'cascade', label: 'Cascade' }]}
                  value={['rise', 'cascade'].includes(settings.animStyle) ? settings.animStyle : 'slide'}
                  onChange={v => onUpdate({ animStyle: v })}
                />
              </SettingsRow>
              <SettingsRow label="Speed" wide>
                <Seg label="Animation speed"
                  options={[{ value: 'normal', label: 'Normal' }, { value: 'slow', label: 'Slow' }, { value: 'slower', label: 'Slower' }]}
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
          <SettingsSection title="Layout">
            <SettingsRow label="Style" hint="How you move between tools" wide>
              <Select className="cbs-select" value={settings.navStyle} onChange={v => onUpdate({ navStyle: v })}
                options={[{ value: 'launcher', label: 'LAUNCHER' }, { value: 'tabs', label: 'TABS' }, { value: 'grouped', label: 'GROUPED' }]} />
            </SettingsRow>
            <Reveal open={settings.navStyle === 'tabs'}>
              <SettingsRow label="Tab position">
                <Seg label="Tab position"
                  options={[{ value: 'top', label: 'Top' }, { value: 'bottom', label: 'Bottom' }]}
                  value={settings.tabPosition}
                  onChange={v => onUpdate({ tabPosition: v })}
                />
              </SettingsRow>
              <SettingsRow label="Tab order" hint="Move a tool up or down">
                <button type="button" className="cbs-btn" aria-expanded={orderOpen} onClick={() => setOrderOpen(o => !o)}>
                  {orderOpen ? 'Done ▴' : 'Customise ▾'}
                </button>
              </SettingsRow>
              <Reveal open={orderOpen}>
                <div className="cbs-list">
                  {orderedCalcs.map((calc, idx) => {
                    const move = d => {
                      const next = orderedCalcs.map(c => c.id)
                      ;[next[idx], next[idx + d]] = [next[idx + d], next[idx]]
                      onUpdate({ tabOrder: next })
                    }
                    return (
                      <div key={calc.id}>
                        <span>
                          <TabIcon id={calc.id} emoji={calc.icon} size={13} style={{ marginRight: 8, opacity: 0.6 }} />
                          {calc.name.toUpperCase()}
                        </span>
                        <button type="button" disabled={idx === 0} onClick={() => move(-1)} aria-label={`Move ${calc.name} up`}>▲</button>
                        <button type="button" disabled={idx === orderedCalcs.length - 1} onClick={() => move(1)} aria-label={`Move ${calc.name} down`}>▼</button>
                      </div>
                    )
                  })}
                </div>
              </Reveal>
            </Reveal>
            <SettingsRow label="Default tab" hint="Opens when the app starts" wide>
              <Select className="cbs-select" value={settings.defaultTab} onChange={v => onUpdate({ defaultTab: v })}
                options={orderedCalcs.map(c => ({ value: c.id, label: c.name.toUpperCase() }))} />
            </SettingsRow>
          </SettingsSection>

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
          </SettingsSection>

        </>
      )}

      {activeTab === 'tools' && (
        <>
          <SettingsSection title="METAR / TAF">
            <SettingsRow label="Default history" wide>
              <Select className="cbs-select" value={Number(settings.defaultHistory)}
                onChange={v => onUpdate({ defaultHistory: v })}
                options={[1, 2, 3, 6, 12, 24].map(h => ({ value: h, label: `${h}H` }))} />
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

          <SettingsSection title="Qiblat & solat">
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
            <SettingsRow full>
              <Suspense fallback={<TabLoading compact />}>
                <DutyLogBackupSync />
              </Suspense>
            </SettingsRow>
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
          <button type="button" className="cbs-btn primary" onClick={() => updateServiceWorker(true)}>⬆ Update now</button>
        ) : (
          <button type="button" className="cbs-btn" onClick={checkingUpdate ? undefined : checkForUpdate} disabled={checkingUpdate}>
            {checkingUpdate ? '⊙ Checking…' : '⬆ Check for updates'}
          </button>
        )}
      </SettingsRow>
      <SettingsRow label="Disable auto-update">
        <Switch label="Disable auto-update" on={autoUpdateDisabled} onChange={setAutoUpdateDisabled} />
      </SettingsRow>
    </>
  )
}
