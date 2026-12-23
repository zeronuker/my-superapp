import { useMemo, useState } from 'react'
import { rosterStats, monthStory, calendarCells, runLength, layoverCountries } from '../../../utils/rosterStats'
import { dayCell, periodDates, cellColorKind, FREE_KINDS } from '../../../utils/rosterCompare'
import { minToHm } from '../../../utils/rosterTime'
import { flagOf } from '../../../utils/countryFlag'
import Collapse from '../../../components/Collapse'
import { KIND_COLOR, KIND_LABEL, dayNum, shortDate } from '../rosterUi'
import { Card, Label, Tile } from './ui'

const DAY_ROWS = [['Flying', 'flying', KIND_COLOR.flight], ['Off', 'off', KIND_COLOR.off], ['Leave', 'leave', KIND_COLOR.leave], ['Standby', 'standby', KIND_COLOR.standby], ['Simulator', 'sim', KIND_COLOR.sim], ['Ground', 'training', KIND_COLOR.training], ['Nothing on', 'rest', KIND_COLOR.none], ['To check', 'check', KIND_COLOR.awol]]
const BUSY_HOURS = 65 // block hours from which the month reads as busy
const STEADY_HOURS = 40

const text = { fontFamily: 'var(--cb-font-body)', fontSize: 12, color: 'var(--cp-dim)', lineHeight: 1.6 }
const Hi = ({ children }) => <span style={{ color: 'var(--cp-acc)' }}>{children}</span>
const span = ([from, to]) => from === to ? shortDate(from) : `${dayNum(from)} to ${shortDate(to)}`
const days = n => `${n} ${n === 1 ? 'day' : 'days'}`

// A headline; a tap opens what is behind it.
function Fold({ label, title, startOpen = false, children }) {
  const [open, setOpen] = useState(startOpen)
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
          ? <span key={run[0]} className="cp-roster-fade">{runLength(run) === 1 ? <>You’re off on <Hi>{span(run)}</Hi>.</> : <>You’re off for {runLength(run)} days, <Hi>{span(run)}</Hi>.</>} </span>
          : null}
        Tap a working day to see what’s on.
      </div>
    </Card>
  )
}

// The month's days as a ring, with the counts beside it.
function Ring({ days: counts }) {
  const rows = DAY_ROWS.filter(([, k]) => counts[k])
  const total = rows.reduce((n, [, k]) => n + counts[k], 0)
  let at = 0
  const stops = rows.map(([, k, color]) => {
    const from = at
    at += (counts[k] / total) * 100
    return `${color} ${from}% ${at - 0.8}%, transparent ${at - 0.8}% ${at}%`
  }).join(', ')
  return (
    <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
      <div aria-hidden="true" style={{ width: 120, height: 120, flexShrink: 0, borderRadius: '50%', background: `conic-gradient(${stops})`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ width: 88, height: 88, borderRadius: '50%', background: 'var(--cp-bg2)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--cb-font-mono)', color: 'var(--cp-txt)' }}>
          <span style={{ fontSize: 24, fontWeight: 700 }}>{total}</span>
          <Label style={{ margin: 0 }}>Days</Label>
        </div>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        {rows.map(([label, k, color]) => (
          <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '4px 0', borderBottom: '1px solid var(--cp-border)', fontFamily: 'var(--cb-font-mono)', fontSize: 11, color: 'var(--cp-txt)', textTransform: 'uppercase' }}>
            <span><span aria-hidden="true" style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: color, marginRight: 6 }} />{label}</span>
            <b>{counts[k]}</b>
          </div>
        ))}
      </div>
    </div>
  )
}

// Hours flown against the month's total, as a half dial.
function Dial({ flown, total }) {
  const pct = Math.round((flown / total) * 100)
  const arc = 'M20 100 A80 80 0 0 1 180 100'
  return (
    <svg viewBox="0 0 200 112" role="img" aria-label={`${pct}% of ${minToHm(total)} hours done`} style={{ display: 'block', width: '100%', maxWidth: 250, margin: '0 auto', fontFamily: 'var(--cb-font-mono)' }}>
      <path d={arc} fill="none" stroke="var(--cp-bg3)" strokeWidth="16" />
      {pct > 0 && <path d={arc} fill="none" stroke="var(--cp-acc)" strokeWidth="16" pathLength="100" strokeDasharray={`${pct} 100`} />}
      <text x="100" y="84" textAnchor="middle" fill="var(--cp-txt)" fontSize="30" fontWeight="700">{pct}%</text>
      <text x="100" y="102" textAnchor="middle" fill="var(--cp-dim)" fontSize="9" letterSpacing="1.5">OF {minToHm(total)} DONE</text>
    </svg>
  )
}

// The master's month: the calendar, then headlines that open. Only your own roster.
export default function StatsTab({ rec, todayIso, nowMs, wide, onOpen }) {
  const r = rec.roster
  const s = useMemo(() => rosterStats(r), [r])
  const minute = Math.floor(nowMs / 60000)
  const m = useMemo(() => monthStory(r, minute * 60000), [r, minute])

  const hours = s.blockMin / 60
  const mood = hours >= BUSY_HOURS ? 'A busy month' : hours >= STEADY_HOURS ? 'A steady month' : 'A lighter month'
  const offDays = s.days.off + s.days.leave
  const total = m.flownMin + m.toGoMin

  const countries = useMemo(() => layoverCountries(r), [r])

  const calendar = <Calendar rec={rec} story={m} todayIso={todayIso} onOpen={onOpen} />
  const cards = (
    <div>
      <Fold label="All the numbers" startOpen title={s.printedMismatch.length ? <span style={{ color: 'var(--cp-orange)' }}>These don’t quite match your roster.</span> : <>Your month, by the numbers.</>}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(84px, 1fr))', gap: 8 }}>
          <Tile label="BLOCK HOURS" value={minToHm(s.blockMin)} />
          <Tile label="DUTY HOURS" value={minToHm(s.dutyMin)} />
          <Tile label="SECTORS" value={s.sectors} sub={`over ${s.flightDuties} duties`} />
          <Tile label="LONGEST DUTY" value={minToHm(s.longestMin)} />
          <Tile label="LONGEST WORK RUN" value={days(s.longestWorkRun)} />
          <Tile label="EARLY STARTS" value={s.earlyStarts} />
          <Tile label="NIGHT DUTIES" value={s.nightDuties} />
          <Tile label="NIGHTS AWAY" value={s.nightsAway} sub="from home" />
          <Tile label="COUNTRIES VISITED" value={s.countries} />
          <Tile label="AIRPORTS VISITED" value={s.airports} />
        </div>
        {s.printedMismatch.length > 0 && (
          <div style={{ ...text, fontSize: 11, marginTop: 10, color: 'var(--cp-orange)' }}>Your roster prints something different: {s.printedMismatch.join('; ')}</div>
        )}
      </Fold>

      <Fold label="Your month" title={<>{mood}, with <Hi>{minToHm(s.blockMin)} hours</Hi> flying and {days(offDays)} off.</>}>
        <Ring days={s.days} />
      </Fold>

      <Fold label="Done and to go" title={!total ? <>No flying this month.</>
        : !m.toGoMin ? <>All <Hi>{minToHm(total)}</Hi> hours are done.</>
          : !m.flownMin ? <>You have <Hi>{minToHm(total)}</Hi> hours coming up.</>
            : <>{minToHm(m.flownMin)} hours done, <Hi>{minToHm(m.toGoMin)}</Hi> to go.</>}>
        {total > 0 && <Dial flown={m.flownMin} total={total} />}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginTop: 10 }}>
          <Tile label="DONE" value={minToHm(m.flownMin)} />
          <Tile label="TO GO" value={minToHm(m.toGoMin)} />
        </div>
        <div style={{ ...text, marginTop: 8 }}>{m.flyingLeft.length === 0 ? 'No more flying this month.' : m.flyingLeft.length === 1 ? 'Just one more flying day.' : `${m.flyingLeft.length} flying days still to go.`} These are rostered hours, so the real ones may differ.</div>
      </Fold>

      <Fold label="Layovers" title={s.nightsAway ? <><Hi>{s.nightsAway}</Hi> {s.nightsAway === 1 ? 'night' : 'nights'} away, in {countries.length} {countries.length === 1 ? 'country' : 'countries'}.</> : <>No nights away this month.</>}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 8 }}>
          {countries.map(c => (
            <div key={c.country} style={{ border: '1px solid var(--cp-border)', background: 'var(--cp-bg3)', borderRadius: 4, padding: '12px 4px', textAlign: 'center', fontFamily: 'var(--cb-font-mono)', minWidth: 0 }}>
              <div aria-hidden="true" style={{ fontSize: 32, lineHeight: 1 }}>{flagOf(c.country)}</div>
              <div style={{ fontSize: 9, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--cp-txt)', marginTop: 8, overflowWrap: 'anywhere' }}>{c.country}</div>
              <div style={{ fontSize: 9, color: 'var(--cp-dim)', marginTop: 2 }}>{c.cities.join(' · ')}</div>
              <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--cp-acc)', marginTop: 8 }}>{c.nights}</div>
              <Label style={{ margin: 0 }}>{c.nights === 1 ? 'Night' : 'Nights'}</Label>
            </div>
          ))}
        </div>
      </Fold>
    </div>
  )

  return wide
    ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, alignItems: 'start' }}>{calendar}{cards}</div>
    : <div>{calendar}{cards}</div>
}
