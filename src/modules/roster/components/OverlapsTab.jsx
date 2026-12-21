import { useMemo } from 'react'
import { overlaps, alertLine, groupAlerts, calendarWeeks } from '../../../utils/rosterOverlap'
import { firstName, periodDates } from '../../../utils/rosterCompare'
import { daysLeft } from '../../../utils/expiry'
import { dayNum, shortDate } from '../rosterUi'
import { Card, Label } from './ui'
import PixelAvatar from './PixelAvatar'

const mono = 'var(--cb-font-mono)'
const GREEN = 'var(--cp-green)'
const TYPES = {
  evening: { icon: '☾', label: 'EVENINGS FREE', color: 'var(--cp-acc)' },
  sameCity: { icon: '⌖', label: 'SAME CITY', color: 'var(--cp-acc)' },
  sameHotel: { icon: '⌂', label: 'SAME HOTEL', color: 'var(--cp-yellow)' },
  bothStandby: { icon: '◔', label: 'BOTH ON STANDBY', color: 'var(--cp-yellow)' },
  justLanded: { icon: '↓', label: 'JUST LANDED', color: GREEN },
  crossing: { icon: '⇄', label: 'CROSSING', color: 'var(--cp-acc)' },
}
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

// The month as a small calendar: days both are free are green, days with an alert carry a dot, today is framed.
function MiniMonth({ dates, free, alertDays, todayIso }) {
  const weeks = calendarWeeks(dates)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 3, marginBottom: 12 }}>
      {WEEKDAYS.map((d, i) => <span key={i} style={{ fontFamily: mono, fontSize: 8, letterSpacing: '0.1em', color: 'var(--cp-dim)', textAlign: 'center' }}>{d}</span>)}
      {weeks.flat().map((d, i) => d === null
        ? <span key={i} />
        : (
          <span key={d} style={{
            position: 'relative', height: 26, borderRadius: 4, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: mono, fontSize: 10, fontWeight: 500,
            color: free.has(d) ? GREEN : 'var(--cp-dim)',
            background: free.has(d) ? `color-mix(in srgb, ${GREEN} 18%, var(--cp-bg2))` : 'var(--cp-bg3)',
            border: `1px solid ${free.has(d) ? `color-mix(in srgb, ${GREEN} 55%, transparent)` : 'transparent'}`,
            outline: d === todayIso ? '2px solid var(--cp-acc)' : 'none', outlineOffset: -1,
          }}>
            {dayNum(d)}
            {alertDays.has(d) && <span style={{ position: 'absolute', top: 2, right: 3, width: 4, height: 4, borderRadius: '50%', background: 'var(--cp-yellow)' }} />}
          </span>
        ))}
    </div>
  )
}

function Person({ rec, master, colorOf, result, todayIso }) {
  const p = rec.roster.person
  const who = firstName(p?.name)
  const color = colorOf(rec.id)
  const free = useMemo(() => new Set(result.freeDays), [result])
  const alertDays = useMemo(() => new Set(result.alerts.map(a => a.date)), [result])
  const groups = useMemo(() => groupAlerts(result.alerts), [result])
  const dates = useMemo(() => periodDates(master.roster), [master])
  const nextFree = result.freeDays.find(d => d >= todayIso)
  const nextText = nextFree ? (nextFree === todayIso ? 'TODAY' : `${shortDate(nextFree).toUpperCase()} · IN ${daysLeft(nextFree, todayIso)} ${daysLeft(nextFree, todayIso) === 1 ? 'DAY' : 'DAYS'}`) : null
  return (
    <Card className="cp-roster-pop">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <span style={{ position: 'relative', width: 38, height: 38, borderRadius: '50%', flexShrink: 0, boxSizing: 'border-box', border: `2px solid ${color}`, background: `color-mix(in srgb, ${color} 22%, var(--cp-bg3))` }}>
          <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', overflow: 'hidden' }}><PixelAvatar person={p} /></span>
        </span>
        <span style={{ minWidth: 0, flex: 1 }}>
          <span style={{ display: 'block', fontFamily: mono, fontSize: 13, fontWeight: 500, color: 'var(--cp-txt)', letterSpacing: '0.06em' }}>{who.toUpperCase()}</span>
          <span style={{ display: 'block', fontFamily: mono, fontSize: 9.5, color: 'var(--cp-dim)', letterSpacing: '0.04em' }}>{[rec.roster.airline, p?.rank].filter(Boolean).join(' · ')}</span>
        </span>
        <span style={{ textAlign: 'right', flexShrink: 0 }}>
          <span style={{ display: 'block', fontFamily: mono, fontSize: 26, fontWeight: 500, lineHeight: 1, color: result.freeDays.length ? GREEN : 'var(--cp-dim)' }}>{result.freeDays.length}</span>
          <span style={{ display: 'block', fontFamily: mono, fontSize: 8.5, letterSpacing: '0.12em', color: 'var(--cp-dim)', marginTop: 3 }}>{result.freeDays.length === 1 ? 'DAY' : 'DAYS'} FREE TOGETHER</span>
        </span>
      </div>

      <MiniMonth dates={dates} free={free} alertDays={alertDays} todayIso={todayIso} />
      <div style={{ fontFamily: mono, fontSize: 10, letterSpacing: '0.06em', color: 'var(--cp-dim)', marginBottom: groups.length || result.shared.length ? 12 : 0 }}>
        {nextText ? <>NEXT FREE TOGETHER <span style={{ color: GREEN }}>{nextText}</span></> : result.freeDays.length ? 'NO FREE DAY TOGETHER LEFT THIS MONTH' : 'NO DAY BOTH OF YOU ARE FREE THIS MONTH'}
      </div>

      {groups.map(g => {
        const t = TYPES[g.type]
        return (
          <div key={g.type} style={{ borderTop: '1px solid var(--cp-border)', padding: '8px 0 2px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 5 }}>
              <span aria-hidden="true" style={{ width: 20, height: 20, borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: t.color, background: `color-mix(in srgb, ${t.color} 14%, transparent)`, border: `1px solid color-mix(in srgb, ${t.color} 45%, transparent)` }}>{t.icon}</span>
              <Label style={{ margin: 0 }}>{t.label} · {g.items.length}</Label>
            </div>
            {g.items.map((a, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '52px minmax(0, 1fr)', gap: 8, padding: '3px 0', fontFamily: mono, fontSize: 11, lineHeight: 1.45 }}>
                <span style={{ color: t.color }}>{shortDate(a.date).toUpperCase()}</span>
                <span style={{ color: 'var(--cp-txt)' }}>{alertLine(a, who)}{a.to && a.to !== a.date ? ` (until ${shortDate(a.to)})` : ''}</span>
              </div>
            ))}
          </div>
        )
      })}

      {result.shared.length > 0 && (
        <div style={{ borderTop: '1px solid var(--cp-border)', padding: '8px 0 2px' }}>
          <Label>Flying together · {result.shared.length}</Label>
          {result.shared.map((f, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: '52px minmax(0, 1fr)', gap: 8, padding: '3px 0', fontFamily: mono, fontSize: 11 }}>
              <span style={{ color: 'var(--cp-acc)' }}>{shortDate(f.date).toUpperCase()}</span>
              <span style={{ color: 'var(--cp-txt)' }}>{f.flt} {f.from}-{f.to}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

// Every other roster against the master: one card each with the shared days off, the alerts and the flights flown together.
export default function OverlapsTab({ master, others, colorOf, todayIso }) {
  const results = useMemo(() => others.map(o => overlaps(master.roster, o.roster)), [master, others])
  if (!others.length) return <div style={{ fontFamily: 'var(--cb-font-body)', fontSize: 12, color: 'var(--cp-dim)', lineHeight: 1.6 }}>Import another roster to see when you are free together.</div>
  return <div>{others.map((rec, i) => <Person key={rec.id} rec={rec} master={master} colorOf={colorOf} result={results[i]} todayIso={todayIso} />)}</div>
}

