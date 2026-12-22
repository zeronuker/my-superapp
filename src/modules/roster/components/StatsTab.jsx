import { useMemo } from 'react'
import { rosterStats, sharedFlights } from '../../../utils/rosterStats'
import { dayCell, periodDates, firstName, cellColorKind } from '../../../utils/rosterCompare'
import { minToHm } from '../../../utils/rosterTime'
import { KIND_COLOR, dayNum } from '../rosterUi'
import { Card, Label, Tile, Bar, Chip } from './ui'

const mono = 'var(--cb-font-mono)'
const SPREAD = ['00–06', '06–12', '12–18', '18–24']
const DAY_ROWS = [['Flying', 'flying', KIND_COLOR.flight], ['Off', 'off', KIND_COLOR.off], ['Leave', 'leave', KIND_COLOR.leave], ['Standby', 'standby', KIND_COLOR.standby], ['Simulator', 'sim', KIND_COLOR.sim], ['Ground', 'training', KIND_COLOR.training], ['Rest / none', 'rest', KIND_COLOR.none], ['To check', 'check', KIND_COLOR.awol]]
const hm = m => minToHm(m)

function Strip({ roster, todayIso }) {
  const dates = periodDates(roster)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${dates.length}, minmax(0, 1fr))`, gap: 2, marginBottom: 12 }}>
      {dates.map(d => {
        const cell = dayCell(roster, d)
        const k = cell.kind
        return <span key={d} title={`${dayNum(d)}: ${k}`} style={{ height: 22, borderRadius: 2, background: KIND_COLOR[cellColorKind(cell)], opacity: k === 'none' ? 0.35 : 1, outline: d === todayIso ? '2px solid var(--cp-txt)' : 'none', outlineOffset: 1 }} />
      })}
    </div>
  )
}

function Master({ rec, others, todayIso }) {
  const r = rec.roster
  const s = useMemo(() => rosterStats(r), [r])
  const shared = useMemo(() => others.map(o => [o, sharedFlights(r, o.roster)]).filter(([, f]) => f.length), [r, others])
  const dayMax = Math.max(1, ...DAY_ROWS.map(([, k]) => s.days[k]))
  return (
    <Card accent="color-mix(in srgb, var(--cp-acc) 55%, var(--cp-border))">
      <Label>{firstName(r.person?.name).toUpperCase()} · {periodDates(r).length} days</Label>
      <Strip roster={r} todayIso={todayIso} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: 8, marginBottom: 14 }}>
        <Tile label="BLOCK" value={hm(s.blockMin)} sub="hours" />
        <Tile label="DUTY" value={hm(s.dutyMin)} sub="hours" />
        <Tile label="SECTORS" value={s.sectors} sub={`${s.flightDuties} duties`} />
        <Tile label="NIGHTS AWAY" value={s.nightsAway} />
        <Tile label="NIGHT DUTIES" value={s.nightDuties} sub="00–06 local" />
        <Tile label="LONGEST DUTY" value={hm(s.longestMin)} />
      </div>
      <Label>Days</Label>
      {DAY_ROWS.map(([label, k, color]) => <Bar key={k} label={label.toUpperCase()} value={s.days[k]} max={dayMax} color={color} />)}
      <Label style={{ marginTop: 12 }}>Report time</Label>
      {SPREAD.map((label, i) => <Bar key={label} label={label} value={s.spread[i]} max={Math.max(1, ...s.spread)} color="var(--cp-purple)" />)}
      {s.airports.length > 0 && (
        <>
          <Label style={{ marginTop: 12 }}>Airports visited</Label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{s.airports.map(([p, n]) => <Chip key={p}>{p} · {n}</Chip>)}</div>
        </>
      )}
      {s.flewWith.length > 0 && (
        <>
          <Label style={{ marginTop: 12 }}>Flew with most</Label>
          {s.flewWith.map(([name, n]) => (
            <div key={name} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontFamily: mono, fontSize: 11, color: 'var(--cp-txt)', padding: '2px 0' }}>
              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span><span style={{ color: 'var(--cp-dim)' }}>{n} duties</span>
            </div>
          ))}
        </>
      )}
      {shared.length > 0 && (
        <>
          <Label style={{ marginTop: 12 }}>Same flights as the others</Label>
          {shared.map(([o, f]) => (
            <div key={o.id} style={{ fontFamily: mono, fontSize: 11, color: 'var(--cp-txt)', padding: '2px 0' }}>
              {firstName(o.roster.person?.name)} · {f.length} {f.length === 1 ? 'flight' : 'flights'}
            </div>
          ))}
        </>
      )}
      <div style={{ marginTop: 12, fontFamily: 'var(--cb-font-body)', fontSize: 11, color: s.printedMismatch.length ? 'var(--cp-orange)' : s.printedChecked ? 'var(--cp-green)' : 'var(--cp-dim)' }}>
        {s.printedMismatch.length
          ? `! Differs from the printed totals: ${s.printedMismatch.join('; ')}`
          : s.printedChecked ? '✓ Totals match the figures printed on the roster' : 'The roster prints no totals to check against'}
      </div>
    </Card>
  )
}

const ROWS = [
  ['Block time', s => hm(s.blockMin)], ['Duty time', s => hm(s.dutyMin)], ['Sectors', s => s.sectors], ['Flying days', s => s.days.flying],
  ['Days off', s => s.days.off], ['Leave', s => s.days.leave], ['Standby', s => s.days.standby], ['Nights away', s => s.nightsAway],
  ['Night duties', s => s.nightDuties], ['Longest duty', s => hm(s.longestMin)],
]

function Compare({ recs }) {
  const stats = useMemo(() => recs.map(r => rosterStats(r.roster)), [recs])
  const grid = `minmax(86px, 1.2fr) repeat(${recs.length}, minmax(0, 1fr))`
  return (
    <Card>
      <Label>Side by side</Label>
      <div style={{ display: 'grid', gridTemplateColumns: grid, gap: 6, fontFamily: mono, fontSize: 10.5, alignItems: 'center' }}>
        <span />
        {recs.map((r, i) => <span key={r.id} style={{ fontWeight: 500, color: i === 0 ? 'var(--cp-acc)' : 'var(--cp-txt)' }}>{i === 0 ? '★ ' : ''}{firstName(r.roster.person?.name).toUpperCase()}</span>)}
        {ROWS.map(([label, get]) => (
          <div key={label} style={{ display: 'contents' }}>
            <span style={{ color: 'var(--cp-dim)', padding: '4px 0', borderTop: '1px solid var(--cp-border)' }}>{label}</span>
            {stats.map((s, i) => <span key={i} style={{ color: 'var(--cp-txt)', padding: '4px 0', borderTop: '1px solid var(--cp-border)', fontWeight: i === 0 ? 500 : 400 }}>{get(s)}</span>)}
          </div>
        ))}
      </div>
    </Card>
  )
}

export default function StatsTab({ recs, others, todayIso }) {
  return (
    <div>
      <Master rec={recs[0]} others={others} todayIso={todayIso} />
      {recs.length > 1 && <Compare recs={recs} />}
    </div>
  )
}
