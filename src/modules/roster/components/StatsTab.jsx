import { useMemo, useState } from 'react'
import { rosterStats, monthStory, calendarCells, runLength } from '../../../utils/rosterStats'
import { dayCell, periodDates, cellColorKind, FREE_KINDS } from '../../../utils/rosterCompare'
import { minToHm, cityOfIata } from '../../../utils/rosterTime'
import Collapse from '../../../components/Collapse'
import { KIND_COLOR, KIND_LABEL, dayNum, shortDate } from '../rosterUi'
import { Card, Label, Tile, Bar } from './ui'

const SPREAD = ['00–06', '06–12', '12–18', '18–24']
const DAY_ROWS = [['Flying', 'flying', KIND_COLOR.flight], ['Off', 'off', KIND_COLOR.off], ['Leave', 'leave', KIND_COLOR.leave], ['Standby', 'standby', KIND_COLOR.standby], ['Simulator', 'sim', KIND_COLOR.sim], ['Ground', 'training', KIND_COLOR.training], ['Rest / none', 'rest', KIND_COLOR.none], ['To check', 'check', KIND_COLOR.awol]]
const BUSY_HOURS = 65 // block hours from which the month reads as busy
const STEADY_HOURS = 40

const text = { fontFamily: 'var(--cb-font-body)', fontSize: 12, color: 'var(--cp-dim)', lineHeight: 1.6 }
const Hi = ({ children }) => <span style={{ color: 'var(--cp-acc)' }}>{children}</span>
const span = ([from, to]) => from === to ? shortDate(from) : `${dayNum(from)} to ${shortDate(to)}`
const days = n => `${n} ${n === 1 ? 'day' : 'days'}`

// A headline; a tap opens what is behind it.
function Fold({ label, title, children }) {
  const [open, setOpen] = useState(false)
  return (
    <Card>
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} style={{ display: 'flex', width: '100%', gap: 10, alignItems: 'flex-start', background: 'none', border: 'none', padding: 0, textAlign: 'left', cursor: 'pointer', color: 'var(--cp-txt)' }}>
        <span style={{ flex: 1, minWidth: 0 }}>
          <Label>{label}</Label>
          <span style={{ display: 'block', fontFamily: 'var(--cb-font-body)', fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>{title}</span>
        </span>
        <span aria-hidden="true" className="cp-roster-chev" style={{ color: 'var(--cp-acc)', transform: open ? 'rotate(180deg)' : 'none' }}>▾</span>
      </button>
      <Collapse open={open}><div style={{ paddingTop: 12 }}>{children}</div></Collapse>
    </Card>
  )
}

// The month as a calendar. A day with a duty opens its window; a day off shows how long that stretch off is.
function Calendar({ rec, story, todayIso, onOpen }) {
  const r = rec.roster
  const dates = periodDates(r)
  const cells = new Map(dates.map(d => [d, dayCell(r, d)]))
  const [run, setRun] = useState(() => story.offRuns.find(x => x[1] >= todayIso && runLength(x) > 1) ?? story.offRuns.find(x => x[1] >= todayIso) ?? null)
  const kinds = [...new Set(dates.map(d => cellColorKind(cells.get(d))).filter(k => k !== 'none'))]
  const tap = d => {
    const cell = cells.get(d)
    if (FREE_KINDS.has(cell.kind)) setRun(story.offRuns.find(x => x[0] <= d && x[1] >= d))
    else onOpen(rec, cell)
  }
  return (
    <Card>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <Label key={i} style={{ textAlign: 'center', marginBottom: 2 }}>{d}</Label>)}
        {calendarCells(dates).map((d, i) => {
          if (!d) return <span key={i} />
          const color = KIND_COLOR[cellColorKind(cells.get(d))]
          const inRun = run && d >= run[0] && d <= run[1]
          return (
            <button key={d} type="button" onClick={() => tap(d)} aria-label={`${shortDate(d)}: ${KIND_LABEL[cells.get(d).kind] ?? 'nothing rostered'}`} aria-current={d === todayIso ? 'date' : undefined} className="cp-roster-block" style={{
              height: 40, minWidth: 0, padding: 0, borderRadius: 4, cursor: 'pointer', fontFamily: 'var(--cb-font-mono)', fontSize: 12, color: 'var(--cp-txt)',
              background: `color-mix(in srgb, ${color} ${cells.get(d).busy ? 40 : 16}%, var(--cp-bg2))`,
              border: `1px solid ${inRun ? 'var(--cp-acc)' : d === todayIso ? 'var(--cp-today)' : 'transparent'}`,
              boxShadow: inRun ? '0 0 0 1px var(--cp-acc)' : d === todayIso ? '0 0 0 1px var(--cp-today)' : 'none',
            }}>{dayNum(d)}</button>
          )
        })}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', marginTop: 10 }}>
        {kinds.map(k => (
          <span key={k} style={{ ...text, fontSize: 11 }}><span aria-hidden="true" style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: KIND_COLOR[k], marginRight: 5 }} />{KIND_LABEL[k]}</span>
        ))}
      </div>
      <div style={{ ...text, borderTop: '1px solid var(--cp-border)', marginTop: 10, paddingTop: 8 }}>
        {run
          ? <span key={run[0]} className="cp-roster-fade"><Hi>{span(run)}:</Hi> {runLength(run) === 1 ? 'one day off.' : `${runLength(run)} days off in a row.`} </span>
          : null}
        Tap a duty day for its details.
      </div>
    </Card>
  )
}

const longestOf = list => list.reduce((best, x) => !best || runLength(x) > runLength(best) ? x : best, null)

// The master's month: the calendar, then headlines that open. Only your own roster.
export default function StatsTab({ rec, todayIso, nowMs, wide, onOpen }) {
  const r = rec.roster
  const s = useMemo(() => rosterStats(r), [r])
  const minute = Math.floor(nowMs / 60000)
  const m = useMemo(() => monthStory(r, minute * 60000), [r, minute])

  const hours = s.blockMin / 60
  const mood = hours >= BUSY_HOURS ? 'A busy month' : hours >= STEADY_HOURS ? 'A steady month' : 'A light month'
  const offDays = s.days.off + s.days.leave
  const dayMax = Math.max(1, ...DAY_ROWS.map(([, k]) => s.days[k]))
  const total = m.flownMin + m.toGoMin

  const nextOff = m.offRuns.find(x => x[1] >= todayIso && runLength(x) > 1) ?? m.offRuns.find(x => x[1] >= todayIso)
  const stretch = longestOf(m.workRuns)
  const rest = !nextOff
    ? <>No more days off this month.</>
    : nextOff[0] <= todayIso ? <>You are off until <Hi>{shortDate(nextOff[1])}</Hi>.</> : <>Next break from <Hi>{shortDate(nextOff[0])}</Hi>.</>
  const restTitle = todayIso > periodDates(r).at(-1) ? <>Longest work stretch: <Hi>{days(stretch ? runLength(stretch) : 0)}</Hi>.</> : rest
  const most = m.places[0]

  const calendar = <Calendar rec={rec} story={m} todayIso={todayIso} onOpen={onOpen} />
  const cards = (
    <div>
      <Fold label="Your month" title={<>{mood}: <Hi>{minToHm(s.blockMin)} hours</Hi>, {days(offDays)} off.</>}>
        {DAY_ROWS.filter(([, k]) => s.days[k]).map(([label, k, color]) => <Bar key={k} label={label.toUpperCase()} value={s.days[k]} max={dayMax} color={color} />)}
      </Fold>

      <Fold label="Done and to go" title={!total ? <>No flying this month.</>
        : !m.toGoMin ? <>All <Hi>{minToHm(total)}</Hi> hours flown.</>
          : !m.flownMin ? <><Hi>{minToHm(total)}</Hi> hours ahead of you.</>
            : <>{minToHm(m.flownMin)} flown, <Hi>{minToHm(m.toGoMin)}</Hi> to go.</>}>
        <div style={{ height: 12, borderRadius: 2, background: 'var(--cp-bg3)', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${total ? (m.flownMin / total) * 100 : 0}%`, background: 'var(--cp-acc)' }} />
        </div>
        <div style={{ ...text, marginTop: 6 }}>{m.flyingLeft.length ? `${m.flyingLeft.length === 1 ? 'One flying day' : `${m.flyingLeft.length} flying days`} left: ${m.flyingLeft.map(shortDate).join(', ')}.` : 'Nothing left to fly.'} Rostered hours, not actual.</div>
      </Fold>

      <Fold label="Work and rest" title={restTitle}>
        {stretch && <div style={text}>Longest work stretch: {days(runLength(stretch))}, {span(stretch)}.</div>}
        <div style={text}>Breaks of 2 days or more: {m.offRuns.filter(x => runLength(x) > 1).map(span).join('; ') || 'none'}.</div>
      </Fold>

      <Fold label="Places" title={<><Hi>{s.nightsAway}</Hi> {s.nightsAway === 1 ? 'night' : 'nights'} away.{most ? ` ${cityOfIata(most[0])} most.` : ''}</>}>
        {m.places.map(([p, n]) => <Bar key={p} label={cityOfIata(p).toUpperCase()} value={n} max={most[1]} text={`${n}×`} />)}
        {m.longest && <div style={{ ...text, marginTop: 6 }}>Longest flight: {cityOfIata(m.longest.port)}, {minToHm(m.longest.min)}.</div>}
      </Fold>

      <Fold label="All the numbers" title={s.printedMismatch.length ? <span style={{ color: 'var(--cp-orange)' }}>Totals differ from your roster.</span> : <>Duty hours, sectors, crew and more.</>}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: 8, marginBottom: 14 }}>
          <Tile label="BLOCK" value={minToHm(s.blockMin)} sub="hours" />
          <Tile label="DUTY" value={minToHm(s.dutyMin)} sub="hours" />
          <Tile label="SECTORS" value={s.sectors} sub={`${s.flightDuties} duties`} />
          <Tile label="NIGHTS AWAY" value={s.nightsAway} />
          <Tile label="NIGHT DUTIES" value={s.nightDuties} sub="00–06 local" />
          <Tile label="LONGEST DUTY" value={minToHm(s.longestMin)} />
        </div>
        <Label>Report time</Label>
        {SPREAD.map((label, i) => <Bar key={label} label={label} value={s.spread[i]} max={Math.max(1, ...s.spread)} color="var(--cp-purple)" />)}
        {s.flewWith.length > 0 && <Label style={{ marginTop: 12 }}>Flew with most</Label>}
        {s.flewWith.map(([name, n]) => (
          <div key={name} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontFamily: 'var(--cb-font-mono)', fontSize: 11, color: 'var(--cp-txt)', padding: '2px 0' }}>
            <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span><span style={{ color: 'var(--cp-dim)' }}>{n} duties</span>
          </div>
        ))}
        <div style={{ ...text, fontSize: 11, marginTop: 12, color: s.printedMismatch.length ? 'var(--cp-orange)' : s.printedChecked ? 'var(--cp-green)' : 'var(--cp-dim)' }}>
          {s.printedMismatch.length
            ? `! Differs from the printed totals: ${s.printedMismatch.join('; ')}`
            : s.printedChecked ? '✓ Totals match the figures printed on the roster' : 'The roster prints no totals to check against'}
        </div>
      </Fold>
    </div>
  )

  return wide
    ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, alignItems: 'start' }}>{calendar}{cards}</div>
    : <div>{calendar}{cards}</div>
}
