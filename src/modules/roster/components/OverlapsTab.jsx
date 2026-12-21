import { useMemo } from 'react'
import { overlaps, alertLine } from '../../../utils/rosterOverlap'
import { firstName } from '../../../utils/rosterCompare'
import { dowOf, dayNum, shortDate } from '../rosterUi'
import { Card, Label, Chip } from './ui'
import PixelAvatar from './PixelAvatar'

const mono = 'var(--cb-font-mono)'
const ICON = { evening: '☾', sameCity: '⌖', sameHotel: '⌂', bothStandby: '◔', justLanded: '↓', crossing: '⇄' }
const GREEN = 'var(--cp-green)'

function Person({ rec, colorOf, result }) {
  const p = rec.roster.person
  const who = firstName(p?.name)
  const color = colorOf(rec.id)
  const byDate = new Map()
  for (const a of result.alerts) byDate.set(a.date, [...(byDate.get(a.date) ?? []), a])
  return (
    <Card>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <span style={{ position: 'relative', width: 34, height: 34, borderRadius: '50%', flexShrink: 0, boxSizing: 'border-box', border: `2px solid ${color}`, background: `color-mix(in srgb, ${color} 22%, var(--cp-bg3))` }}>
          <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', overflow: 'hidden' }}><PixelAvatar person={p} /></span>
        </span>
        <span style={{ minWidth: 0 }}>
          <span style={{ display: 'block', fontFamily: mono, fontSize: 12, fontWeight: 500, color: 'var(--cp-txt)' }}>{who.toUpperCase()} <span style={{ color: 'var(--cp-dim)', fontSize: 10 }}>WITH YOU</span></span>
          <span style={{ display: 'block', fontFamily: mono, fontSize: 9.5, color: 'var(--cp-dim)' }}>{result.freeDays.length} free {result.freeDays.length === 1 ? 'day' : 'days'} together · {result.alerts.length} {result.alerts.length === 1 ? 'alert' : 'alerts'}</span>
        </span>
      </div>

      <Label>Free together</Label>
      {result.freeDays.length === 0
        ? <div style={{ fontFamily: mono, fontSize: 11, color: 'var(--cp-dim)', marginBottom: 10 }}>No day both of you are free this month.</div>
        : <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
            {result.freeDays.map(d => <Chip key={d} color={GREEN}>{dayNum(d)} {dowOf(d).toUpperCase()}</Chip>)}
          </div>}

      {byDate.size > 0 && <Label>Alerts</Label>}
      {[...byDate.entries()].map(([date, list]) => (
        <div key={date} style={{ display: 'grid', gridTemplateColumns: '46px minmax(0, 1fr)', gap: 8, padding: '5px 0', borderTop: '1px solid var(--cp-border)' }}>
          <span style={{ fontFamily: mono, fontSize: 11, color: 'var(--cp-txt)' }}>{shortDate(date).toUpperCase()}</span>
          <span>
            {list.map((a, i) => (
              <span key={i} style={{ display: 'block', fontFamily: mono, fontSize: 11, color: 'var(--cp-txt)', lineHeight: 1.5 }}>
                <span style={{ color: 'var(--cp-acc)', display: 'inline-block', width: 16 }} aria-hidden="true">{ICON[a.type]}</span>
                {alertLine(a, who)}{a.to && a.to !== a.date ? ` (until ${shortDate(a.to)})` : ''}
              </span>
            ))}
          </span>
        </div>
      ))}

      {result.shared.length > 0 && (
        <>
          <Label style={{ marginTop: 12 }}>Flying together</Label>
          {result.shared.map((f, i) => (
            <div key={i} style={{ fontFamily: mono, fontSize: 11, color: 'var(--cp-txt)', padding: '2px 0' }}>
              {shortDate(f.date).toUpperCase()} · {f.flt} {f.from}-{f.to}
            </div>
          ))}
        </>
      )}
    </Card>
  )
}

// Every other roster against the master: shared days off, alerts and flights flown together.
export default function OverlapsTab({ master, others, colorOf }) {
  const results = useMemo(() => others.map(o => overlaps(master.roster, o.roster)), [master, others])
  if (!others.length) return <div style={{ fontFamily: mono, fontSize: 11, color: 'var(--cp-dim)', lineHeight: 1.6 }}>Import another roster to see when you are free together.</div>
  return <div>{others.map((rec, i) => <Person key={rec.id} rec={rec} colorOf={colorOf} result={results[i]} />)}</div>
}
