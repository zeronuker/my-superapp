// Viewing other sync codes: the row that switches between your roster and theirs.
import { useState } from 'react'
import { Face } from './PixelAvatar'
import { PIXEL_EYE, pixelRuns } from '../../../utils/pixelAvatar'

// `tone`: the person's colour, for the ring (inside the button, so the row lines up with the tabs), the tint and the letters. The one open has the full ring.
const keycap = (on, square, tone) => ({
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 40, height: 40, minWidth: 0, flexShrink: 0, padding: 0, borderRadius: square ? 4 : '50%', boxShadow: 'var(--cp-key)',
  ...(tone && {
    border: `2px solid color-mix(in srgb, ${tone} ${on ? 100 : 40}%, var(--cp-bg2))`, background: `color-mix(in srgb, ${tone} ${on ? 30 : 16}%, var(--cp-bg2))`, color: `color-mix(in srgb, ${tone} 50%, var(--cp-txt))`,
  }),
})
// a face is its own button: no keycap around its shape
const bare = { border: 'none', background: 'none', boxShadow: 'none', borderRadius: 0 }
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
  // with a roster in view, every other face goes grey and dim
  const dimmed = !!(current || own)
  // the eye sits outside the button, which clips what sticks out
  const button = (key, on, label, click, inside, { square, leaving, tone, eye, isFace, shaped } = {}) => (
    <span key={key} className={`cp-roster-fade${leaving ? ' is-closing' : ''}`} style={{ position: 'relative', display: 'flex', ...(isFace && { filter: dimmed && !on ? 'grayscale(1) opacity(0.5)' : 'grayscale(0) opacity(1)', transition: 'filter var(--cp-dur) var(--cb-ease)' }) }}>
      <button type="button" className="cp-btn" aria-pressed={on} aria-label={label} title={label} onClick={click} style={{ ...keycap(on, square, tone), ...(shaped && bare) }}>{inside}</button>
      {eye && <EyeBadge tone={tone} />}
    </span>
  )
  const face = (person, tone, on) => <Face person={person} color={`color-mix(in srgb, ${tone} ${on ? 100 : 40}%, var(--cp-bg2))`} size={40} />
  // until the owner's face is known: the code's first four characters, two over two
  const codeFace = code => <span style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 11, fontWeight: 700, lineHeight: 1.1, letterSpacing: '0.08em', marginRight: '-0.08em' }}>{code.slice(0, 2)}<br />{code.slice(2, 4)}</span>
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, minWidth: 0 }}>
      {/* no roster of your own yet: the way to the add roster page */}
      {own ? button('own', !current, 'My roster', () => onPick(null), face(own, ownTone, !current), { square: true, tone: ownTone, isFace: true, shaped: true })
        : button('first', false, 'Add your roster', () => onPick(null), addIcon, { square: true, tone: 'var(--cp-acc)' })}
      {/* tapping the open one closes it */}
      {chips.map(c => button(c.code, current === c.code, c.label, () => onPick(current === c.code ? null : c.code), c.seed ? face({ staffNo: c.seed, rank: c.rank }, c.tone, current === c.code) : codeFace(c.code), { tone: c.tone, leaving: c.leaving, eye: true, isFace: true, shaped: !!c.seed }))}
      {button('add', false, 'Add a sync code', onAdd,
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={QR} /></svg>)}
    </div>
  )
}
