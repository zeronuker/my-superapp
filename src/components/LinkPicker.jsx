import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import ChamferFrame from '@brand/ChamferFrame'
import { usePresence } from '../useTransitionAnim'
import PageSwitch from './PageSwitch'
import { useScrollLock } from '../useScrollLock'
import { paginate } from '../utils/monthGroups'

const mono = 'var(--cb-font-mono)'

const TAG = {
  best:   { color: 'var(--cp-acc)', background: 'var(--cp-accdim)' },
  ofp:    { color: 'var(--cp-acc)', border: '1px solid var(--cp-border)' },
  manual: { color: 'var(--cp-yellow)', border: '1px solid var(--cp-border)' },
  taken:  { color: 'var(--cp-green)', border: '1px solid var(--cp-green)' },
}

const Tag = ({ t }) => (
  <span style={{ fontFamily: mono, fontSize: 9, letterSpacing: '0.08em', borderRadius: 4, padding: '2px 6px', whiteSpace: 'nowrap', ...TAG[t.kind] }}>{t.text}</span>
)

const PAGE_SIZE = 5

const linkBtn ={ fontFamily: mono, fontSize: 10, letterSpacing: '0.06em', color: 'var(--cp-dim)', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline', padding: 0 }

// The list a sector or a briefing is linked from (Duty Log ↔ Saved Briefings). items: [{ key, title, sub,
// tags: [{ text, kind }], best, near, takenBy, search }] already best-first. Items outside `near` stay
// hidden until SHOW ALL or a search; the list shows PAGE_SIZE at a time. Picking one that is linked elsewhere asks first (takenBy says to what).
export default function LinkPicker({ open, title, subtitle, searchHint, allLabel, items, onPick, onCancel }) {
  const presence = usePresence(open)
  useScrollLock(presence.mounted)
  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const [page, setPage] = useState(1)

  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape') onCancel() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onCancel])
  useEffect(() => { if (!open) { setQuery(''); setShowAll(false); setConfirm(null); setPage(1) } }, [open])

  if (!presence.mounted) return null

  const q = query.trim().toLowerCase()
  const terms = q.split(/\s+/).filter(Boolean)
  const hasFar = items.some(i => !i.near)
  const narrowed = !showAll && !q && items.some(i => i.near)
  const shown = items.filter(i => (terms.length ? terms.every(t => i.search.includes(t)) : narrowed ? i.near : true))
  const { shown: pageItems, pages, cur } = paginate(shown, page, PAGE_SIZE)
  const pick = (item) => (item.takenBy ? setConfirm(item) : onPick(item.key))

  // In the page body, not inside the tool card: the card is CSS-zoomed in landscape compact mode (iPad), which
  // shrinks and offsets a fixed overlay, so it was centred in a smaller area than the screen.
  return createPortal(
    <div onClick={onCancel} className={`cp-backdrop-in${presence.closing ? ' is-closing' : ''}`} style={{
      position: 'fixed', top: 'var(--kb-top, 0px)', left: 0, right: 0, height: 'var(--kb-h, 100%)', transition: 'top 0.15s ease, height 0.15s ease', zIndex: 450, background: 'var(--cb-scrim)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
    }}>
      <ChamferFrame onClick={e => e.stopPropagation()} className={`cp-pop-in${presence.closing ? ' is-closing' : ''}`} pad="14px"
        style={{ width: '100%', maxWidth: 460, maxHeight: 'min(86dvh, calc(var(--kb-h, 100dvh) - 32px))', display: 'flex', flexDirection: 'column' }}>
        {confirm ? (
          <>
            <div style={{ fontFamily: mono, fontSize: 11, letterSpacing: '0.12em', color: 'var(--cp-txt)', marginBottom: 8 }}>REPLACE LINK?</div>
            <div style={{ fontSize: 12, color: 'var(--cp-dim)', lineHeight: 1.6, marginBottom: 16 }}>
              {confirm.title} is already linked to {confirm.takenBy}. Linking it here replaces that link.
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button onClick={() => setConfirm(null)} className="cp-btn" style={{ fontSize: 11 }}>BACK</button>
              <button onClick={() => onPick(confirm.key)} className="cp-btn"
                style={{ fontSize: 11, color: 'var(--cp-acc)', borderColor: 'var(--cp-acc)', background: 'var(--cp-accdim)' }}>REPLACE</button>
            </div>
          </>
        ) : (
          <>
            <div style={{ fontFamily: mono, fontSize: 11, letterSpacing: '0.12em', color: 'var(--cp-txt)' }}>{title}</div>
            <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: '0.08em', color: 'var(--cp-dim)', margin: '4px 0 10px' }}>{subtitle}</div>
            <input className="cp-input" value={query} onChange={e => { setQuery(e.target.value); setPage(1) }} placeholder={searchHint}
              style={{ fontSize: 11, padding: '7px 9px', marginBottom: 4 }} />
            <div style={{ overflowY: 'auto', minHeight: 0 }}>
              {shown.length === 0 && (
                <div style={{ fontSize: 12, color: 'var(--cp-dim)', padding: '14px 0' }}>Nothing matches.</div>
              )}
              {/* keyed by the search: only PREV / NEXT moves the list, typing does not */}
              <PageSwitch inner key={`${q}|${showAll}`} pageKey={cur}>
              <div key={cur} data-steps="">
              {pageItems.map(item => (
                <button key={item.key} onClick={() => pick(item)} style={{
                  width: '100%', textAlign: 'left', cursor: 'pointer', color: 'inherit', marginTop: 6,
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8,
                  padding: '8px 10px', borderRadius: 4, background: 'var(--cp-bg2)',
                  border: `1px solid ${item.best ? 'var(--cp-acc)' : 'var(--cp-border)'}`,
                }}>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontFamily: mono, fontSize: 12, color: 'var(--cp-txt)' }}>{item.title}</span>
                    <span style={{ display: 'block', fontFamily: mono, fontSize: 10, color: 'var(--cp-dim)', marginTop: 2 }}>{item.sub}</span>
                  </span>
                  <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 5, flexShrink: 0 }}>
                    {(item.best || item.tags.length > 0) && (
                      <span style={{ display: 'flex', gap: 5 }}>
                        {[...(item.best ? [{ text: 'BEST GUESS', kind: 'best' }] : []), ...item.tags].map(t => <Tag key={t.text} t={t} />)}
                      </span>
                    )}
                    {item.takenBy && <Tag t={{ text: `LINKED TO ${item.takenBy}`, kind: 'taken' }} />}
                  </span>
                </button>
              ))}
              </div>
              </PageSwitch>
            </div>
            {pages > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 10 }}>
                <button className="cp-btn" onClick={() => setPage(cur - 1)} disabled={cur === 1}
                  style={{ fontSize: 10, letterSpacing: '0.16em', padding: '4px 10px', opacity: cur === 1 ? 0.4 : 1 }}>‹ PREV</button>
                <span style={{ fontFamily: mono, fontSize: 10, color: 'var(--cp-dim)', letterSpacing: '0.08em' }}>PAGE {cur} OF {pages}</span>
                <button className="cp-btn" onClick={() => setPage(cur + 1)} disabled={cur === pages}
                  style={{ fontSize: 10, letterSpacing: '0.16em', padding: '4px 10px', opacity: cur === pages ? 0.4 : 1 }}>NEXT ›</button>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12 }}>
              {hasFar && !q ? <button onClick={() => { setShowAll(v => !v); setPage(1) }} style={linkBtn}>{showAll ? 'SHOW NEARBY ONLY' : allLabel}</button> : <span />}
              <button onClick={onCancel} style={linkBtn}>CANCEL</button>
            </div>
          </>
        )}
      </ChamferFrame>
    </div>,
    document.body
  )
}
