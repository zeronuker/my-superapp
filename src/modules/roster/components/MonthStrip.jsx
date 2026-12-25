import { useMemo } from 'react'
import { monthDays } from '../../../utils/rosterStats'
import { KIND_COLOR, KIND_LABEL, dowOf, dayNum } from '../rosterUi'
import { Dot } from './ui'

// The master's month at a glance: a small bar a day in its duty's colour, a free day faint, the days of a trip joined.
// `wide` adds the colours' names. The days come in one after another (keyed by month where it is used).
export default function MonthStrip({ roster, todayIso, wide }) {
  const days = useMemo(() => monthDays(roster), [roster])
  const kinds = Object.keys(KIND_COLOR).filter(k => days.some(d => d.busy && d.kind === k))
  const gap = wide ? 4 : 2
  const current = todayIso.startsWith(roster.month)
  // a phone has no room for every number: 1, 5, 10 … and today, never two side by side
  const numbered = n => wide || (current && n === dayNum(todayIso)) || ((n === 1 || n % 5 === 0) && !(current && Math.abs(n - dayNum(todayIso)) === 1))
  return (
    <div style={{ fontFamily: 'var(--cb-font-mono)', letterSpacing: 0, marginBottom: 14 }}>
      {wide && <div className="cp-roster-fade" style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: '4px 14px', fontSize: 11, color: 'var(--cp-muted)', marginBottom: 10 }}>
        {kinds.map(k => <span key={k}><Dot color={KIND_COLOR[k]} />{k === 'awol' ? 'AWOL' : KIND_LABEL[k][0] + KIND_LABEL[k].slice(1).toLowerCase()}</span>)}
      </div>}
      <div aria-hidden="true" style={{ display: 'flex', gap }}>
        {days.map((d, i) => {
          const today = d.date === todayIso
          return (
            <span key={d.date} className="cp-roster-day" style={{ '--rise-i': Math.floor(i / 2), flex: 1, minWidth: 0 }}>
              <span style={{ display: 'flex', justifyContent: 'center', whiteSpace: 'nowrap', fontSize: wide ? 10 : 9, lineHeight: 1.35, marginBottom: 4, fontWeight: today ? 700 : 400, color: today ? 'var(--cp-txt)' : ['Sat', 'Sun'].includes(dowOf(d.date)) ? 'var(--cp-weekend)' : 'var(--cp-dim)' }}>{numbered(dayNum(d.date)) ? dayNum(d.date) : '\u00a0'}</span>
              <span style={{ position: 'relative', display: 'block', height: wide ? 16 : 12, borderRadius: 2, width: d.joins && i < days.length - 1 ? `calc(100% + ${gap}px)` : '100%', background: d.busy ? KIND_COLOR[d.kind] : 'var(--cp-bg3)', ...(today ? { zIndex: 1, outline: '2px solid var(--cp-today)', outlineOffset: 1 } : {}) }} />
            </span>
          )
        })}
      </div>
    </div>
  )
}
