import React, { useRef, useState } from 'react'
import { TabIcon } from './TabIcon'
import { useGlide } from './useGlide'
import EDTOCalculator from './EDTOCalculator'
import GoAroundClimbGradient from './GoAroundClimbGradient'
import QuickTurnaroundLimitWeight from './QuickTurnaroundLimitWeight'
import BrakeCoolingSchedule from './BrakeCoolingSchedule'
import ResetButton from './ResetButton'
import PageSwitch from './PageSwitch'

const MODES = [
  { id: 'edto',     label: 'EDTO',                   icon: '🛬' },
  { id: 'goaround', label: 'GO-AROUND (ENG INOP)',    icon: '⤴️' },
  { id: 'quickturnaround', label: 'QUICK TURNAROUND', icon: '🔁' },
  { id: 'brakecooling', label: 'BRAKE COOLING',       icon: '🌡️' },
]

export default function B737Performance() {
  const [mode, setMode] = useState('edto')

  const modeRefs = {
    edto: useRef(null),
    goaround: useRef(null),
    quickturnaround: useRef(null),
    brakecooling: useRef(null),
  }

  const { rowRef, indicator } = useGlide(mode, { box: true })
  const handleReset = () => modeRefs[mode].current?.reset()

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div className="cp-mode-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12, flexShrink: 0 }}>
        <div ref={rowRef} role="tablist" className="cp-mode-strip" style={{
          '--mode-tone': 'var(--cp-acc)',
          '--mode-fill': 'var(--cp-accdim)',
          position: 'relative',
          display: 'inline-flex',
          background: 'var(--cp-bg3)',
          border: '1px solid var(--cp-border)',
          borderRadius: 4,
          padding: 3,
          gap: 3,
          maxWidth: '100%',
          flexWrap: 'wrap', // four long names: a second line rather than a cut-off tab
        }}>
          {indicator}
          {MODES.map(({ id, label, icon }) => (
            <button
              key={id}
              role="tab"
              aria-selected={mode === id}
              className="cp-mode-btn"
              onClick={() => setMode(id)}
              style={{
                fontFamily: 'var(--cb-font-mono)',
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.04em',
                padding: '7px 10px',
                borderRadius: 4,
                border: '1px solid transparent',
                cursor: 'pointer',
                background: 'transparent',
                color: mode === id ? 'var(--cp-acc)' : 'var(--cp-dim)',
                transition: 'all 0.12s',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                whiteSpace: 'nowrap',
                flexShrink: 0,
                position: 'relative',
                zIndex: 1,
              }}
            >
              <TabIcon id={id} emoji={icon} size={12} />
              {label}
            </button>
          ))}
        </div>

        <ResetButton onReset={handleReset} />
      </div>

      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <PageSwitch inner pageKey={mode} order={MODES.map(m => m.id)} style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <div key={mode} style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          {mode === 'edto'     && <EDTOCalculator ref={modeRefs.edto} />}
          {mode === 'goaround' && <GoAroundClimbGradient ref={modeRefs.goaround} />}
          {mode === 'quickturnaround' && <QuickTurnaroundLimitWeight ref={modeRefs.quickturnaround} />}
          {mode === 'brakecooling' && <BrakeCoolingSchedule ref={modeRefs.brakecooling} />}
        </div>
        </PageSwitch>
      </div>
    </div>
  )
}
