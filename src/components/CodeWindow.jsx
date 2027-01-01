// The one window that views another sync code (Roster, Briefing, Duty Log): type it or scan it, with the recent ones below.
import { useCallback, useRef, useState } from 'react'
import Sheet from '../modules/roster/components/Sheet'
import { Face } from '../modules/roster/components/PixelAvatar'
import { Fade } from '../modules/roster/components/ui'
import QrScanner from '../modules/dutylog/components/QrScanner'
import ScanViewfinderLoader from '../modules/dutylog/components/ScanViewfinderLoader'
import { CODE_RE } from '../modules/dutylog/services/sync'
import { typeCode, maskCode } from '../utils/codeText'
import { Dots } from './SyncStatus'
import ModeStrip from './ModeStrip'
import PageSwitch from './PageSwitch'

const TABS = [{ id: 'type', label: 'TYPE' }, { id: 'scan', label: 'SCAN' }]
const QR = 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 20h1M17 20v1M20 14v3'

/** The row on a page that opens the window. */
export function CodeEntry({ onClick }) {
  return (
    <button type="button" className="cp-btn cp-code-entry" onClick={onClick}>
      <span className="cp-code-qr">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={QR} /></svg>
      </span>
      <span>Have a code?<small>View another device</small></span>
    </button>
  )
}

// rows: [{ code, label?, seed?, tone?, leaving? }], the Roster's chips as they are. `reading`: the code being fetched. `onView(code)` and `onForget(code)` are the caller's.
export default function CodeWindow({ open, onClose, ...body }) {
  const openRef = useRef(open)
  openRef.current = open
  return (
    <Sheet corner open={open} onClose={onClose} title="ADD A CODE" subtitle="VIEW ONLY" maxWidth={380}>
      <Body {...body} openRef={openRef} />
    </Sheet>
  )
}

// Inside the window, so it opens on TYPE every time and the camera stops when the window goes.
function Body({ rows, value, onChange, onView, onForget, busy, reading, error, openRef }) {
  const [tab, setTab] = useState('type')
  const [notCode, setNotCode] = useState(false)
  const latest = useRef(null)
  latest.current = (data) => {
    if (!openRef.current) return // the camera is still on while the window leaves
    const code = (data || '').trim().toUpperCase()
    const ok = CODE_RE.test(code)
    setTab('type')
    setNotCode(!ok)
    if (ok) { onChange(code); onView(code) }
  }
  const scanned = useCallback(data => latest.current(data), []) // the camera restarts if this changes
  const chars = value.replace(/-/g, '')
  const at = Math.min(2, Math.floor(chars.length / 4))
  const note = notCode ? 'That QR code is not a sync code.' : error

  return (
    <div className="cp-codewin">
      <ModeStrip options={TABS} value={tab} onChange={t => { setTab(t); setNotCode(false) }} marginBottom={12} />
      <PageSwitch inner easeHeight pageKey={reading ? 'reading' : tab} order={['type', 'scan', 'reading']}>
      {reading ? <ScanViewfinderLoader code={reading} /> : tab === 'scan'
        ? <div key="scan"><QrScanner onResult={scanned} /></div>
        : (
          <form key="type" onSubmit={e => { e.preventDefault(); onView(value) }}>
            <div className="cp-codeboxes">
              {[0, 1, 2].map(i => <span key={i} aria-hidden="true" className={i === at ? 'is-next' : undefined}>{chars.slice(i * 4, i * 4 + 4).padEnd(4, '_')}</span>)}
              <input value={value} onChange={e => { setNotCode(false); onChange(typeCode(e.target.value)) }} aria-label="Sync code"
                autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} />
            </div>
            <button type="submit" className="cp-btn cp-primary" disabled={busy || !value} style={{ width: '100%', marginTop: 8, padding: '10px' }}>{busy ? <Dots>VIEW</Dots> : 'VIEW'}</button>
          </form>
        )}
      </PageSwitch>
      <Fade show={!!note} style={{ fontSize: 11, color: 'var(--cp-red)', lineHeight: 1.5, marginTop: 8 }}>{note}</Fade>
      {rows.length > 0 && (
        <>
          <div style={{ fontSize: 9, letterSpacing: '0.16em', color: 'var(--cp-dim)', margin: '16px 0 6px' }}>RECENT</div>
          {rows.map(r => (
            <div key={r.code} className={`cp-code-row cp-roster-fade${r.leaving ? ' is-closing' : ''}`}>
              <button type="button" onClick={() => onView(r.code)} disabled={busy}>
                <span className="cp-code-face" style={r.seed ? { background: 'none', borderRadius: 0 } : r.tone && { background: `color-mix(in srgb, ${r.tone} 30%, var(--cp-bg2))` }}>
                  {r.seed ? <Face person={{ staffNo: r.seed, rank: r.rank }} color={r.tone} size={28} /> : r.code.slice(0, 2)}
                </span>
                <span style={{ minWidth: 0 }}>
                  {r.label}
                  <small style={r.label ? undefined : { fontSize: 12, color: 'var(--cp-txt)' }}>{maskCode(r.code)}</small>
                </span>
              </button>
              <button type="button" onClick={() => onForget(r.code)} aria-label={`Forget ${r.code}`}>×</button>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
