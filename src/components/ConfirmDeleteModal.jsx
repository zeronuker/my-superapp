import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { usePresence } from '../useTransitionAnim'
import { useScrollLock } from '../useScrollLock'
import ChamferFrame from '@brand/ChamferFrame'

const mono = 'var(--cb-font-mono)'

// Styled replacement for window.confirm on delete buttons. Portalled to <body>
// so it centres on the screen, not on a transformed page ancestor.
// `what` is the noun shown in the title ("briefing", "log"); `name` is optional detail; `note` = what it does, in place of the usual line.
export default function ConfirmDeleteModal({ open, what, name, onConfirm, onCancel, title, action = 'Delete', note = 'This cannot be undone.' }) {
  const presence = usePresence(open)
  useScrollLock(presence.mounted)
  // keeps its wording while it closes, when the caller has already cleared what it was about
  const last = useRef({})
  if (open) last.current = { what, name, title, action, note }
  if (!presence.mounted) return null
  const shown = open ? { what, name, title, action, note } : last.current

  return createPortal(
    <div className={`cp-backdrop-in${presence.closing ? ' is-closing' : ''}`} onClick={onCancel} style={{
      position: 'fixed', inset: 0, zIndex: 1000, background: 'var(--cb-scrim)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
    }}>
      <ChamferFrame className={`cp-pop-in${presence.closing ? ' is-closing' : ''}`} onClick={e => e.stopPropagation()}
        pad="18px" style={{ width: '100%', maxWidth: 340 }}>
        <div style={{ fontFamily: mono, fontSize: 13, fontWeight: 700, color: 'var(--cp-txt)', marginBottom: 6 }}>
          {shown.title ?? `DELETE ${shown.what?.toUpperCase()}?`}
        </div>
        <div style={{ fontSize: 12, color: 'var(--cp-dim)', lineHeight: 1.5, marginBottom: 18 }}>
          {shown.name && <div style={{ fontFamily: 'var(--cb-font-mono)', color: 'var(--cp-txt)', marginBottom: 4, wordBreak: 'break-word' }}>{shown.name}</div>}
          {shown.note}
        </div>
        {/* Cancel on the left, the action on the right (DESIGN.md) */}
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={onCancel} style={{ boxShadow: 'var(--cp-key)',
            padding: '10px 14px', borderRadius: 4, cursor: 'pointer', textAlign: 'center', flex: 1,
            border: '1px solid var(--cb-line-2)', background: 'var(--cb-surface-2)', color: 'var(--cp-dim)',
            fontFamily: 'var(--cb-font-mono)', fontSize: 12, letterSpacing: '0.03em',
          }}>Cancel</button>
          <button onClick={onConfirm} style={{ boxShadow: 'var(--cp-key)',
            padding: '10px 14px', borderRadius: 4, cursor: 'pointer', textAlign: 'center', flex: 1,
            border: '1px solid var(--cb-danger)', background: 'color-mix(in srgb, var(--cb-danger) 10%, var(--cb-surface-2))', color: 'var(--cb-danger)',
            fontFamily: 'var(--cb-font-mono)', fontSize: 12, letterSpacing: '0.03em',
          }}>{shown.action}</button>
        </div>
      </ChamferFrame>
    </div>,
    document.body
  )
}
