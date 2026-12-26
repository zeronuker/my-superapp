// Viewing other sync codes: the row that switches between your roster and theirs, and the box to add a code.
import { useState } from 'react'
import PixelAvatar from './PixelAvatar'
import { PIXEL_EYE, pixelRuns } from '../../../utils/pixelAvatar'
import { Fade } from './ui'
import Collapse from '../../../components/Collapse'
import { Dots } from '../../../components/SyncStatus'
import ScanViewfinderLoader from '../../dutylog/components/ScanViewfinderLoader'

// `tone`: the person's colour, for the ring (inside the button, so the row lines up with the tabs), the tint and the letters. The one open has the full ring.
const keycap = (on, square, tone) => ({
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 40, height: 40, minWidth: 0, flexShrink: 0, padding: 0, borderRadius: square ? 4 : '50%', boxShadow: 'var(--cp-key)',
  ...(tone && {
    border: `2px solid color-mix(in srgb, ${tone} ${on ? 100 : 40}%, var(--cp-bg2))`, background: `color-mix(in srgb, ${tone} ${on ? 30 : 16}%, var(--cp-bg2))`, color: `color-mix(in srgb, ${tone} 50%, var(--cp-txt))`,
  }),
})
const QR = 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 20h1M17 20v1M20 14v3'

// Which code is being viewed, at the top right of the title. Green: up to date (spinner while loading). Orange: the saved
// copy. Red: nothing to show, and a tap turns the chip into the reason.
export function ViewChip({ code, busy, offline, stale, error }) {
  const [why, setWhy] = useState(false)
  const failed = !!error && !stale
  const text = failed ? (why ? error : 'FAILED') : offline ? `OFFLINE · ${offline}` : stale ? `NOT UPDATED · ${stale}` : `VIEW ONLY · ${code}`
  const tone = failed ? 'var(--cp-red)' : offline || stale ? 'var(--cp-orange)' : 'var(--cp-green)'
  const Chip = failed ? 'button' : 'div'
  return (
    <Chip {...(failed ? { type: 'button', onClick: () => setWhy(w => !w), 'aria-expanded': why } : {})} aria-live="polite" style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: 240, padding: '5px 8px', border: `1px solid ${tone}`, borderRadius: 4, background: 'transparent', color: tone,
      fontFamily: 'var(--cb-font-mono)', fontSize: 10, lineHeight: '14px', letterSpacing: '0.1em', textAlign: 'right', cursor: failed ? 'pointer' : undefined,
    }}>
      <span key={text} className="cp-roster-fade">{text}</span>
      {busy && <span className="cp-spinner" role="img" aria-label="Loading" style={{ borderColor: `color-mix(in srgb, ${tone} 25%, transparent)`, borderTopColor: tone }} />}
      {failed && !why && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8v.01" /></svg>}
    </Chip>
  )
}

const eyeRuns = pixelRuns(PIXEL_EYE)
const EyeBadge = ({ tone }) => (
  <span aria-hidden="true" style={{ position: 'absolute', right: -4, bottom: -4, width: 18, height: 18, boxSizing: 'border-box', borderRadius: '50%', background: tone, border: '1px solid var(--cp-bg2)', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
    <svg viewBox="0 0 9 9" width="13" height="13" shapeRendering="crispEdges">{eyeRuns.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height="1" fill={r.c} />)}</svg>
  </span>
)

export function CodeRow({ chips, current, own, ownTone, addIcon, onPick, onAdd }) {
  // the eye sits outside the button, which clips what sticks out
  const button = (key, on, label, click, inside, { square, leaving, tone, eye } = {}) => (
    <span key={key} className={`cp-roster-fade${leaving ? ' is-closing' : ''}`} style={{ position: 'relative', display: 'flex' }}>
      <button type="button" className="cp-btn" aria-pressed={on} aria-label={label} title={label} onClick={click} style={keycap(on, square, tone)}>{inside}</button>
      {eye && <EyeBadge tone={tone} />}
    </span>
  )
  const face = (person, square) => <span style={{ display: 'flex', width: '100%', height: '100%', borderRadius: square ? 2 : '50%', overflow: 'hidden' }}><PixelAvatar person={person} square={square} /></span>
  // until the owner's face is known: the code's first four characters, two over two
  const codeFace = code => <span style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 11, fontWeight: 700, lineHeight: 1.1, letterSpacing: '0.08em', marginRight: '-0.08em' }}>{code.slice(0, 2)}<br />{code.slice(2, 4)}</span>
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, minWidth: 0 }}>
      {/* no roster of your own yet: the way to the add roster page */}
      {own ? button('own', !current, 'My roster', () => onPick(null), face(own, true), { square: true, tone: ownTone })
        : button('first', false, 'Add your roster', () => onPick(null), addIcon, { square: true, tone: 'var(--cp-acc)' })}
      {/* tapping the open one closes it */}
      {chips.map(c => button(c.code, current === c.code, c.label, () => onPick(current === c.code ? null : c.code), c.seed ? face({ staffNo: c.seed }) : codeFace(c.code), { tone: c.tone, leaving: c.leaving, eye: true }))}
      {button('add', false, 'Add a sync code', onAdd,
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={QR} /></svg>)}
    </div>
  )
}

export function CodeBox({ chips, value, onChange, onView, onScan, onForget, busy, reading, error }) {
  return (
    <div style={{ fontFamily: 'var(--cb-font-mono)', textAlign: 'left' }}>
      <div style={{ fontSize: 9, letterSpacing: '0.16em', color: 'var(--cp-dim)', marginBottom: 6 }}>VIEW A ROSTER BY SYNC CODE</div>
      <form style={{ display: 'flex', gap: 8 }} onSubmit={e => { e.preventDefault(); onView(value) }}>
        <input className="cp-input" value={value} onChange={e => onChange(e.target.value)} placeholder="XXXX-XXXX-XXXX" aria-label="Sync code"
          autoCapitalize="characters" autoCorrect="off" style={{ flex: 1, minWidth: 0 }} />
        <button type="submit" className="cp-btn" disabled={busy || !value.trim()} style={{ flexShrink: 0, minWidth: 64, padding: '8px 10px' }}>{busy ? <Dots>VIEW</Dots> : 'VIEW'}</button>
      </form>
      <button type="button" className="cp-btn" onClick={onScan} style={{ width: '100%', marginTop: 8, padding: '8px 10px' }}>SCAN QR</button>
      <Collapse open={reading.on}>
        <div style={{ marginTop: 14, border: '1px solid var(--cp-border)', borderRadius: 4, padding: 12 }}><ScanViewfinderLoader code={reading.code} /></div>
      </Collapse>
      <Fade show={error} style={{ fontSize: 11, color: 'var(--cp-red)', marginTop: 8 }}>{error}</Fade>
      {chips.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
          {chips.map(c => (
            <span key={c.code} className={`cp-roster-fade${c.leaving ? ' is-closing' : ''}`} style={{ display: 'inline-flex', alignItems: 'center', fontSize: 10, border: '1px solid var(--cp-border2)', background: 'var(--cp-bg3)', borderRadius: 4 }}>
              <button type="button" onClick={() => onView(c.code)} disabled={busy} style={{ background: 'none', border: 'none', color: 'var(--cp-txt)', font: 'inherit', padding: '7px 4px 7px 9px', cursor: 'pointer' }}>{c.label} · {c.code}</button>
              <button type="button" onClick={() => onForget(c.code)} aria-label={`Forget ${c.code}`} style={{ background: 'none', border: 'none', color: 'var(--cp-dim)', font: 'inherit', fontSize: 13, padding: '5px 9px', cursor: 'pointer' }}>×</button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
