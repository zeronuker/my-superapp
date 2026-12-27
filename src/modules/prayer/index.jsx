/**
 * Prayer module entry point — drop this into any tab in the parent app.
 * Self-contained: own store, own GPS, own prayer time fetching, own compass.
 * No parent store dependencies.
 */
import { useState, useEffect } from 'react'
import usePrayerStore          from './store/prayerStore'
import { resolveMethodId }     from './services/methods'
import { useGeolocation }      from './hooks/useGeolocation'
import { usePrayerTimes }      from './hooks/usePrayerTimes'
import { useQibla }            from './hooks/useQibla'
import PrayerTimesPage         from './pages/PrayerTimes'
import QiblaPage               from './pages/Qibla'
import FlightPage              from './pages/Flight'
import ModeStrip               from '../../components/ModeStrip'
import { useTransitionAnim }   from '../../useTransitionAnim'
import { SettingsRow, SettingsNote, Seg } from '@brand/SettingsWindow'
import Select from '@brand/Select'

// ── Sub-nav ──────────────────────────────────────────────────────────────────
const TABS = [
  { id: 'times',  label: 'SOLAT',  icon: '🕐' },
  { id: 'qiblat', label: 'QIBLAT', icon: '🧭' },
  { id: 'flight', label: 'FLIGHT', icon: '✈️' },
]

// ── Module root ───────────────────────────────────────────────────────────────
export default function PrayerModule({ clockFormat = '24hr', animStyle }) {
  const [tab, setTab] = useState('times')
  const tabAnim = useTransitionAnim(tab, ['times', 'qiblat', 'flight'], animStyle)

  const { settings: prayerSettings, updatePrayerSettings } = usePrayerStore()
  // Clock format comes from the global app setting (passed as a prop), so the
  // module stays self-contained but honours the one global 12/24h preference.
  const settings = { ...prayerSettings, timeFormat: clockFormat }

  // Geolocation
  const { location, status: gpsStatus, error: gpsError, permissionState, locate, setManualLocation } = useGeolocation()

  // Prayer times (source is embedded in times.source from the service)
  const { times, loading, error } = usePrayerTimes(location, settings)

  // Qibla compass
  const { bearing, heading, needleAngle, live, permissionNeeded, requestPermission } = useQibla(location)

  return (
    <div className="prayer-shell">
      <ModeStrip options={TABS} value={tab} onChange={setTab} />

      <div key={tab} className={tabAnim.className} style={tabAnim.style}>
      {tab === 'times' && (
        <PrayerTimesPage
          location={location}
          gpsStatus={gpsStatus}
          gpsError={gpsError}
          permissionState={permissionState}
          onGpsLocate={locate}
          onManualSelect={setManualLocation}
          times={times}
          loading={loading}
          source={times?.source}
          settings={settings}
        />
      )}

      {tab === 'qiblat' && (
        <QiblaPage
          bearing={bearing}
          needleAngle={needleAngle}
          heading={heading}
          live={live}
          permissionNeeded={permissionNeeded}
          onRequestPermission={requestPermission}
          location={location}
        />
      )}

      {tab === 'flight' && (
        // A flight crosses regions, so it uses one rule throughout: the one Auto
        // picked for the saved location (or the one chosen in Settings).
        <FlightPage settings={{ ...settings, calculationMethod: resolveMethodId(settings.calculationMethod, times?.methodId) }} />
      )}
      </div>
    </div>
  )
}

/**
 * Settings section — imported by App.jsx's SettingsPanel.
 * Renders the QIBLAT & SOLAT settings block only (no wrapper).
 */
export function PrayerSettings() {
  const { settings, updatePrayerSettings } = usePrayerStore()

  const METHODS = [
    { value: 'auto',         label: 'Auto (by location)' },
    { value: 'jakim',       label: 'JAKIM (Malaysia)' },
    { value: 'moonsighting', label: 'Moonsighting Committee' },
    { value: 'mwl',          label: 'Muslim World League' },
    { value: 'isna',         label: 'ISNA (North America)' },
    { value: 'egyptian',     label: 'Egyptian General Authority' },
    { value: 'uaq',          label: 'Umm Al-Qura (Makkah)' },
  ]

  return (
    <>
      <SettingsRow label="Calculation method" hint="How prayer times are calculated" wide>
        <Select
          className="cbs-select"
          style={{ width: 'auto', fontSize: 12 }} // so the longest name fits on a phone
          aria-label="Calculation method"
          value={settings.calculationMethod}
          onChange={v => updatePrayerSettings({ calculationMethod: v })}
          options={METHODS}
        />
      </SettingsRow>
      <SettingsRow label="Madhab (Asr)">
        <Seg
          label="Madhab"
          options={[{ value: 'shafi', label: "Shafi'i" }, { value: 'hanafi', label: 'Hanafi' }]}
          value={settings.madhab}
          onChange={v => updatePrayerSettings({ madhab: v })}
        />
      </SettingsRow>
      <SettingsNote>
        Clock format is set in Appearance. In Malaysia (Auto or JAKIM, Shafi'i) times are JAKIM's own e-Solat tables, saved for the year;
        elsewhere they come from Aladhan when online and are calculated on your device when offline. Other prayer data is kept for 7 days.
      </SettingsNote>
    </>
  )
}
