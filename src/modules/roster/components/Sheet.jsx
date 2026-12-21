import { createPortal } from 'react-dom'
import { usePresence } from '../../../useTransitionAnim'
import { useScrollLock } from '../../../useScrollLock'
import ChamferFrame from '@brand/ChamferFrame'

const mono = 'var(--cb-font-mono)'

// A centred window over a dimmed backdrop (same enter/exit as ConfirmDeleteModal). Closes on a tap outside or on CLOSE.
export default function Sheet({ open, title, subtitle, onClose, children, maxWidth = 460 }) {
  const presence = usePresence(open)
  useScrollLock(presence.mounted)
  if (!presence.mounted) return null
  return createPortal(
    <div className={`cp-backdrop-in${presence.closing ? ' is-closing' : ''}`} onClick={onClose} style={{
      position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.55)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
    }}>
      <ChamferFrame className={`cp-pop-in${presence.closing ? ' is-closing' : ''}`} onClick={e => e.stopPropagation()}
        pad="16px" style={{ width: '100%', maxWidth, maxHeight: 'calc(100dvh - 32px)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ marginBottom: 10 }}>
          <div style={{ fontFamily: mono, fontSize: 13, fontWeight: 500, letterSpacing: '0.08em', color: 'var(--cp-txt)' }}>{title}</div>
          {subtitle && <div style={{ fontFamily: mono, fontSize: 10, letterSpacing: '0.12em', color: 'var(--cp-acc)', marginTop: 2 }}>{subtitle}</div>}
        </div>
        <div style={{ overflowY: 'auto', minHeight: 0, flex: 1, fontFamily: mono, letterSpacing: '0.04em' }}>{children}</div>
        <button onClick={onClose} className="cp-btn" style={{ marginTop: 12, alignSelf: 'stretch', boxShadow: 'var(--cp-key)', letterSpacing: '0.1em' }}>CLOSE</button>
      </ChamferFrame>
    </div>,
    document.body,
  )
}
