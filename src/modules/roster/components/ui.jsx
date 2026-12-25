import { useRef } from 'react'
import { usePresence } from '../../../useTransitionAnim'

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

export const Dot = ({ color }) => <span aria-hidden="true" style={{ display: 'inline-block', verticalAlign: 'middle', width: 7, height: 7, borderRadius: '50%', background: color, marginRight: 6, marginTop: -2, flexShrink: 0 }} />

export const Label = ({ children, style }) => (
  <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--cp-dim)', marginBottom: 6, ...style }}>{children}</div>
)

export const Tile = ({ label, value, sub }) => (
  <div style={{ border: '1px solid var(--cp-border)', background: 'var(--cp-bg3)', borderRadius: 4, padding: '8px 6px', minWidth: 0, textAlign: 'center' }}>
    <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 8.5, letterSpacing: '0.08em', color: 'var(--cp-dim)' }}>{label}</div>
    <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 18, fontWeight: 500, color: 'var(--cp-txt)', marginTop: 2 }}>{value}</div>
    {sub && <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 9, color: 'var(--cp-dim)', marginTop: 1 }}>{sub}</div>}
  </div>
)
