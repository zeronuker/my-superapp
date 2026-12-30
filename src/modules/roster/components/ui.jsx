import { useRef } from 'react'
import * as Flags from 'country-flag-icons/react/3x2'
import { usePresence } from '../../../useTransitionAnim'
import { codeOf } from '../../../utils/countryFlag'

// Small building blocks shared by the Roster tabs, in the app's own look (mono, dim 9px labels, 4px corners).
const mono = 'var(--cb-font-mono)'

export const Card = ({ children, style, accent, className }) => (
  <div className={className} style={{ border: `1px solid ${accent ?? 'var(--cp-border)'}`, background: 'var(--cp-bg2)', borderRadius: 4, padding: 12, marginBottom: 12, ...style }}>{children}</div>
)

// A line or bar that fades in, and fades out with what it last showed.
export function Fade({ show, style, children, ...rest }) {
  const presence = usePresence(!!show)
  const last = useRef({})
  if (show) last.current = { style, children }
  if (!presence.mounted) return null
  const shown = show ? { style, children } : last.current
  return <div {...rest} className={`cp-roster-fade${presence.closing ? ' is-closing' : ''}`} style={shown.style}>{shown.children}</div>
}

// A name that wraps between its words; one too long for its line ends in …
export const WrapName = ({ name }) => name.split(' ').flatMap((w, i) => [i > 0 && ' ', <span key={i} style={{ display: 'inline-block', maxWidth: '100%', verticalAlign: 'bottom', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{w}</span>])

// The same flag drawings as the currency tool; an empty box for a country with none.
export function CountryFlag({ country, width }) {
  const Flag = Flags[codeOf(country)]
  const style = { width, height: width * 2 / 3, flexShrink: 0, borderRadius: 2, outline: '1px solid var(--cp-border)' }
  return Flag ? <Flag aria-hidden="true" style={style} /> : <span aria-hidden="true" style={{ ...style, display: 'inline-block' }} />
}

export const Dot = ({ color }) => <span aria-hidden="true" style={{ display: 'inline-block', verticalAlign: 'middle', width: 7, height: 7, borderRadius: '50%', background: color, marginRight: 6, marginTop: -2, flexShrink: 0 }} />

// A flight number in a chip, then its route, which goes to the next line whole when there is no room.
export const Flt = ({ flt, route }) => <><span style={{ display: 'inline-block', verticalAlign: 'middle', marginTop: -2, padding: '0 5px', fontSize: 10, lineHeight: '15px', fontWeight: 500, letterSpacing: 0, whiteSpace: 'nowrap', color: 'var(--cp-txt)', borderRadius: 4, border: '1px solid color-mix(in srgb, var(--cb-blue) 60%, transparent)', background: 'color-mix(in srgb, var(--cb-blue) 18%, transparent)' }}>{flt}</span> <span style={{ display: 'inline-block' }}>{route}</span></>

export const Label = ({ children, style }) => (
  <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--cp-dim)', marginBottom: 6, ...style }}>{children}</div>
)

export const Tile = ({ label, value, sub }) => (
  <div style={{ border: '1px solid var(--cp-border)', background: 'var(--cp-bg2)', borderRadius: 4, padding: '8px 6px', minWidth: 0, textAlign: 'center' }}>
    <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 8.5, letterSpacing: '0.08em', color: 'var(--cp-dim)' }}>{label}</div>
    <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 18, fontWeight: 500, color: 'var(--cp-txt)', marginTop: 2 }}>{value}</div>
    {sub && <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 9, color: 'var(--cp-dim)', marginTop: 1 }}>{sub}</div>}
  </div>
)

// The gradient heading over the master's column, one shape with the divider below it. It reaches `ext` px sideways onto a line
// (`left` / `right`: there is one on that side), ends level with the other headings, on the header's rule (1px under its cell), and
// The two linked rosters' headings instead: a soft card in the person's colour, its colour bar along the bottom (`dim`: not the one shown).
export const cardBack = color => ({ background: `color-mix(in srgb, ${color} 14%, transparent)`, borderRadius: 4, transition: 'background-color var(--cp-dur) var(--cb-ease)' })
export const CardBar = ({ color, dim }) => <span aria-hidden="true" style={{ position: 'absolute', left: 8, right: 8, bottom: 0, height: 3, borderRadius: 2, pointerEvents: 'none', background: color, opacity: dim ? 0.35 : 1, transition: 'opacity var(--cp-dur) var(--cb-ease), background-color var(--cp-dur) var(--cb-ease)' }} />

// A column heading's edge in its person's colour, down to the header's rule.
export const ColorEdge = ({ top, color }) => <span aria-hidden="true" style={{ position: 'absolute', top, bottom: -1, left: 0, right: 0, borderRadius: 4, pointerEvents: 'none', boxShadow: `inset 4px 0 0 ${color}`, transition: 'box-shadow var(--cp-dur) var(--cb-ease)' }} />
