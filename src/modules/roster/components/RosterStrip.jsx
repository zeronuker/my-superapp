import { useLayoutEffect, useRef } from 'react'
import { firstName } from '../../../utils/rosterCompare'
import { animDurationMs } from '../../../useTransitionAnim'
import { AIRLINE } from '../rosterUi'
import PixelAvatar from './PixelAvatar'

const mono = 'var(--cb-font-mono)'

function Avatar({ rid, roster, color, size, master, compared, leaving, onClick, label }) {
  return (
    <button onClick={onClick} data-rid={rid} aria-label={label} className={`cp-roster-pop${leaving ? ' is-closing' : ''}`} style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, flexShrink: 0, minWidth: master ? 70 : 54,
      background: 'none', border: 'none', cursor: master ? 'default' : 'pointer', padding: '2px 0',
      opacity: master || compared ? 1 : 0.55, transition: 'opacity var(--cp-dur) var(--cb-ease)',
    }}>
      <span style={{
        position: 'relative', width: size, height: size, borderRadius: '50%', flexShrink: 0,
        background: `color-mix(in srgb, ${color} 22%, var(--cp-bg3))`, boxSizing: 'border-box',
        border: `${master ? 3 : compared ? 2 : 1}px solid ${master || compared ? color : 'var(--cp-border2)'}`,
        boxShadow: master ? `0 0 0 3px color-mix(in srgb, ${color} 22%, transparent)` : 'none',
      }}>
        <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', overflow: 'hidden' }}><PixelAvatar person={roster.person} /></span>
        <span title={AIRLINE[roster.airline]} style={{
          position: 'absolute', right: -2, bottom: -2, width: 10, height: 10, borderRadius: '50%',
          background: roster.airline === 'FY' ? 'var(--cp-orange)' : 'var(--cp-acc)', border: '2px solid var(--cp-bg)',
        }} />
      </span>
      <span style={{ fontFamily: mono, fontSize: master ? 11 : 9, fontWeight: master ? 700 : 400, letterSpacing: '0.06em', color: master ? color : 'var(--cp-dim)', whiteSpace: 'nowrap' }}>
        {master ? '★ ' : ''}{firstName(roster.person?.name).toUpperCase()}
      </span>
    </button>
  )
}

// The import avatar: a dashed circle with a plus, drawn like the roster avatars and always the last one in the row.
function ImportAvatar({ onClick, disabled }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-label="Import roster" data-rid="__import" className="cp-roster-pop" style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, flexShrink: 0, minWidth: 54, padding: '2px 0',
      background: 'none', border: 'none', cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.4 : 1,
    }}>
      <span style={{
        width: 40, height: 40, borderRadius: '50%', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center',
        border: '2px dashed var(--cp-acc)', color: 'var(--cp-acc)', background: 'var(--cp-accdim)', fontSize: 22, lineHeight: 1, fontFamily: mono,
      }}>+</span>
      <span style={{ fontFamily: mono, fontSize: 9, letterSpacing: '0.06em', color: 'var(--cp-acc)' }}>IMPORT</span>
    </button>
  )
}

// The master pinned on the left (big, ringed, ★), a divider, then the other rosters, then the import avatar.
// Tapping one moves it to the front, so it is compared with the master; the first `compareN` are the compared ones.
export default function RosterStrip({ master, others, colorOf, compareN, leavingId, onPick, onImport, importDisabled }) {
  const rowRef = useRef(null)
  const lefts = useRef({})

  // Slide each avatar from where it was to where it is now (a tap moves it to the front).
  useLayoutEffect(() => {
    const ms = animDurationMs()
    const spring = getComputedStyle(document.documentElement).getPropertyValue('--cb-spring').trim() || 'ease'
    const next = {}
    rowRef.current?.querySelectorAll('[data-rid]').forEach(el => {
      const left = el.getBoundingClientRect().left
      next[el.dataset.rid] = left
      const was = lefts.current[el.dataset.rid]
      if (ms && was != null && Math.abs(was - left) > 1 && el.animate) {
        el.animate([{ transform: `translateX(${was - left}px)` }, { transform: 'none' }], { duration: ms * 2.2, easing: spring })
      }
    })
    lefts.current = next
  })

  return (
    <div ref={rowRef} style={{
      display: 'flex', alignItems: 'flex-start', gap: 10, overflowX: 'auto', scrollbarWidth: 'none', padding: '6px 2px 8px',
      borderBottom: '1px solid var(--cp-border)', marginBottom: 14,
    }}>
      {master && <Avatar rid={master.id} roster={master.roster} color={colorOf(master.id)} size={58} master leaving={leavingId === master.id} label={`${master.roster.person?.name} (master)`} />}
      <span aria-hidden="true" style={{ width: 1, alignSelf: 'stretch', background: 'var(--cp-border2)', flexShrink: 0 }} />
      {others.map((rec, i) => (
        <span key={rec.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flexShrink: 0 }}>
          {i === compareN && <span aria-hidden="true" style={{ width: 0, height: 44, alignSelf: 'center', borderLeft: '1px dashed var(--cp-border2)' }} />}
          <Avatar rid={rec.id} roster={rec.roster} color={colorOf(rec.id)} size={40} compared={i < compareN} leaving={leavingId === rec.id}
            onClick={() => onPick(rec.id)} label={`Compare with ${rec.roster.person?.name}`} />
        </span>
      ))}
      <ImportAvatar onClick={onImport} disabled={importDisabled} />
    </div>
  )
}

