import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { usePresence } from '../../../useTransitionAnim'
import { useScrollLock } from '../../../useScrollLock'
import ChamferFrame from '@brand/ChamferFrame'

const mono = 'var(--cb-font-mono)'

// A centred window over a dimmed backdrop (same enter/exit as ConfirmDeleteModal). Closes on a tap outside or on CLOSE.
// `footer` = the window's own buttons, in place of CLOSE.
// `large`: the kit's Window kind for long content: full screen on a phone, Tourney title, ✕ top right.
// `corner`: ✕ top right in place of CLOSE, on the ordinary window.
export default function Sheet({ open, title, subtitle, onClose, children, footer, maxWidth = 460, large, corner }) {
  const presence = usePresence(open)
  useScrollLock(presence.mounted)
  // the caller has usually cleared its data by the time the window closes: it leaves with what it last showed
  const last = useRef({})
  if (open) last.current = { title, subtitle, children, footer }
  const shown = open ? { title, subtitle, children, footer } : last.current
  if (!presence.mounted) return null
  return createPortal(
    <div className={`cp-backdrop-in${large ? ' cp-win-back' : ''}${presence.closing ? ' is-closing' : ''}`} onClick={onClose} style={{
      position: 'fixed', inset: 0, zIndex: 1000, background: 'var(--cb-scrim)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
    }}>
      <ChamferFrame className={`cp-pop-in${large ? ' cp-win' : ''}${presence.closing ? ' is-closing' : ''}`} onClick={e => e.stopPropagation()}
        pad="16px" style={{ width: '100%', maxWidth, maxHeight: 'calc(100dvh - 32px)', display: 'flex', flexDirection: 'column' }}>
        <div style={large ? { display: 'flex', alignItems: 'center', gap: 12, paddingBottom: 12, marginBottom: 12, borderBottom: '1px solid var(--cp-border)' } : { marginBottom: 10, ...(corner && { display: 'flex', alignItems: 'center', gap: 12 }) }}>
          <div style={{ flex: 1, minWidth: 0 }}>
          <div style={large ? { fontFamily: 'var(--cb-font-display)', fontSize: 22, fontWeight: 700, letterSpacing: '0.06em', color: 'var(--cp-txt)' } : { fontFamily: 'var(--cb-font-mono)', fontSize: 13, fontWeight: 500, letterSpacing: '0.08em', color: 'var(--cp-txt)' }}>{shown.title}</div>
          {shown.subtitle && <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 10, letterSpacing: '0.12em', color: 'var(--cp-acc)', marginTop: large ? 4 : 2 }}>{shown.subtitle}</div>}
          </div>
          {(large || corner) && <button type="button" onClick={onClose} aria-label="Close" className="cp-btn" style={{ boxShadow: 'var(--cp-key)', width: 38, height: 38, minWidth: 0, padding: 0, flexShrink: 0, fontSize: 16 }}>✕</button>}
        </div>
        <div style={{ overflowY: 'auto', minHeight: 0, flex: 1, fontFamily: 'var(--cb-font-mono)', letterSpacing: '0.04em' }}>{shown.children}</div>
        {shown.footer}
        {!large && !corner && !shown.footer &&<button onClick={onClose} className="cp-btn" style={{ marginTop: 12, alignSelf: 'stretch', boxShadow: 'var(--cp-key)', letterSpacing: '0.1em' }}>CLOSE</button>}
      </ChamferFrame>
    </div>,
    document.body,
  )
}
