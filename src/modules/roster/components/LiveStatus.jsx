import { liveStatus, baseTzOf, routeOf, firstName, colorKind } from '../../../utils/rosterCompare'
import PixelAvatar from './PixelAvatar'
import { KIND_COLOR, AIRLINE, hm, untilText, shortDate } from '../rosterUi'

const mono = 'var(--cb-font-mono)'

// off / leave: the lighter grey, the duty grey is too dim as text on the master's tinted panel
const STATE = {
  flying: { text: 'IN FLIGHT', color: KIND_COLOR.flight, icon: '✈' },
  duty: { text: 'ON DUTY', color: KIND_COLOR.flight, icon: '●' },
  standby: { text: 'STANDBY', color: KIND_COLOR.standby, icon: '◔' },
  training: { text: 'TRAINING', color: KIND_COLOR.training, icon: '▣' },
  off: { text: 'OFF DUTY', color: 'var(--cp-muted)', icon: '✓' },
  leave: { text: 'ON LEAVE', color: 'var(--cp-muted)', icon: '☀' },
  check: { text: 'TO CHECK', color: KIND_COLOR.awol, icon: '!' },
  out: { text: 'NO ROSTER', color: 'var(--cp-dim)', icon: '–' },
}

function column(rec, nowMs, isMaster, color) {
  const r = rec.roster
  const tz = baseTzOf(r)
  const s = liveStatus(r, nowMs)
  const st = s.state === 'training'
    ? { ...STATE.training, color: KIND_COLOR[colorKind('training', s.duty.code)] }
    : STATE[s.state]
  let line2 = ''
  if (s.state === 'flying') line2 = `${s.sector.flt} ${s.sector.from}-${s.sector.to} · lands ${hm(s.sector.arr, tz)}`
  else if (s.state === 'duty') line2 = `${s.duty.code} · in ${s.where}`
  else if (s.state === 'out') line2 = ''
  else line2 = `In ${s.where}`
  const next = s.next
  const nextText = next
    ? `${next.kind === 'flight' ? `${next.code} ${routeOf(next)}` : next.code} · ${shortDate(next.date)} ${hm(next.report, tz)} (${untilText(Date.parse(next.report), nowMs)})`
    : (s.state === 'out' ? 'This roster does not cover today' : 'No more duties on this roster')
  return { r, st, line2, nextText, isMaster, color }
}

// LIVE STATUS: the master and every compared roster side by side.
export default function LiveStatus({ recs, colorOf, nowMs, freeNext }) {
  const cols = recs.map((rec, i) => column(rec, nowMs, i === 0, colorOf(rec.id)))
  return (
    <div style={{ border: '1px solid var(--cp-border)', background: 'var(--cp-bg2)', borderRadius: 4, marginBottom: 14 }}>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))` }}>
        {cols.map((c, i) => (
          <div key={recs[i].id} style={{
            padding: '12px 12px 10px', borderLeft: i ? '1px solid var(--cp-border)' : 'none', minWidth: 0,
            background: c.isMaster ? `color-mix(in srgb, ${c.color} 16%, transparent)` : 'transparent', borderTop: `3px solid ${c.isMaster ? c.color : 'transparent'}`,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span style={{
                position: 'relative', width: c.isMaster ? 38 : 30, height: c.isMaster ? 38 : 30, borderRadius: '50%', flexShrink: 0, boxSizing: 'border-box',
                background: `color-mix(in srgb, ${c.color} 22%, var(--cp-bg3))`, border: `${c.isMaster ? 3 : 1}px solid ${c.color}`,
              }}><span style={{ position: 'absolute', inset: 0, borderRadius: '50%', overflow: 'hidden' }}><PixelAvatar person={c.r.person} /></span></span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontFamily: mono, fontSize: c.isMaster ? 13 : 11, fontWeight: 500, letterSpacing: '0.06em', color: c.isMaster ? c.color : 'var(--cp-txt)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {c.isMaster ? '★ ' : ''}{firstName(c.r.person?.name).toUpperCase()}
                </span>
                <span style={{ display: 'block', fontFamily: mono, fontSize: 9, color: 'var(--cp-dim)', letterSpacing: '0.04em' }}>
                  {c.r.airline} · {c.r.person?.rank ?? ''}
                </span>
              </span>
            </div>
            <div key={c.st.text} className="cp-roster-fade" style={{ fontFamily: mono, fontSize: c.isMaster ? 13 : 11, fontWeight: 500, letterSpacing: '0.08em', color: c.st.color }}>{c.st.icon} {c.st.text}</div>
            {c.line2 && <div style={{ fontSize: 11, color: 'var(--cp-txt)', marginTop: 2 }}>{c.line2}</div>}
            <div style={{ fontSize: 10, color: 'var(--cp-dim)', marginTop: 6, lineHeight: 1.4 }}>Next: {c.nextText}</div>
          </div>
        ))}
      </div>
      <div style={{ borderTop: '1px solid var(--cp-border)', padding: '8px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontFamily: mono, fontSize: 10, letterSpacing: '0.06em', color: 'var(--cp-dim)' }}>
        <span style={{ minWidth: 0 }}>
          {cols.length > 1 && <>✦ FREE TOGETHER: {freeNext ? <span style={{ color: 'var(--cp-green)' }}>{freeNext}</span> : 'none left this month'}</>}
        </span>
      </div>
    </div>
  )
}

