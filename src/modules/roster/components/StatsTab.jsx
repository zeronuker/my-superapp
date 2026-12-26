import { lazy, Suspense, useMemo } from 'react'
import { rosterStats, monthStory, layoverCountries } from '../../../utils/rosterStats'
import { monthMap } from '../../../utils/rosterMap'
import { useOnlineStatus } from '../../../utils/useOnlineStatus'
import { useCalculatorStore } from '../../../store/calculatorStore'
import { minToHm } from '../../../utils/rosterTime'
import { flagOf } from '../../../utils/countryFlag'
import { KIND_COLOR } from '../rosterUi'
import { Card, Label, Tile } from './ui'

const DAY_ROWS = [['Flying', 'flying', KIND_COLOR.flight], ['Off', 'off', KIND_COLOR.off], ['Leave', 'leave', KIND_COLOR.leave], ['Rest days', 'restDay', 'var(--cp-muted)'], ['Standby', 'standby', KIND_COLOR.standby], ['Simulator', 'sim', KIND_COLOR.sim], ['Ground', 'training', KIND_COLOR.training], ['Nothing on', 'rest', KIND_COLOR.none], ['To check', 'check', KIND_COLOR.awol]]
const BUSY_HOURS = 65 // block hours from which the month reads as busy
const STEADY_HOURS = 40

const text = { fontFamily: 'var(--cb-font-body)', fontSize: 12, color: 'var(--cp-dim)', lineHeight: 1.6 }
const Hi = ({ children }) => <span style={{ color: 'var(--cp-acc)' }}>{children}</span>
const days = n => `${n} ${n === 1 ? 'day' : 'days'}`

// A headline with its details under it.
function Panel({ label, title, children }) {
  return (
    <Card style={{ display: 'flex', flexDirection: 'column' }}>
      <Label>{label}</Label>
      <div style={{ fontFamily: 'var(--cb-font-body)', fontSize: 15, fontWeight: 600, lineHeight: 1.4, color: 'var(--cp-txt)', marginBottom: 12 }}>{title}</div>
      {children}
    </Card>
  )
}

const CartoRouteMap = lazy(() => import('../../../components/CartoRouteMap'))

// Where the month goes: solid = flown, dashed = still to fly, grey = deadhead only.
function MonthMap({ r, nowMs }) {
  const online = useOnlineStatus()
  const styleKey = useCalculatorStore(s => s.darkMode) ? 'dark' : 'light'
  // a new one only when another sector has landed: a new one fits the map again and loses a pan
  const landed = r.duties.reduce((n, d) => n + d.sectors.filter(s => Date.parse(s.arr) <= nowMs).length, 0)
  const map = useMemo(() => {
    const m = monthMap(r, nowMs)
    return m && { markers: m.markers, lines: m.lines.map(l => ({ points: l.points, dashed: !l.done, color: l.dh ? KIND_COLOR.off : KIND_COLOR.flight })) }
  }, [r, landed])
  if (!map) return null
  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{ height: 340, background: 'var(--cp-bg3)' }}>
        <Suspense fallback={null}>
          <CartoRouteMap {...map} styleKey={styleKey} isOffline={!online} />
        </Suspense>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '4px 14px', padding: '8px 10px' }}>
        {[['Done', 'solid', KIND_COLOR.flight], ['To go', 'dashed', KIND_COLOR.flight], ['Deadhead', 'solid', KIND_COLOR.off]].map(([label, line, color]) => (
          <span key={label} style={{ ...text, fontSize: 11 }}><span aria-hidden="true" style={{ display: 'inline-block', width: 18, borderTop: `1px ${line} ${color}`, verticalAlign: 'middle', marginRight: 6 }} />{label}</span>
        ))}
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

// The master's month: the route map, then four panels (two by two when wide). Only your own roster.
export default function StatsTab({ rec, nowMs, wide }) {
  const r = rec.roster
  const s = useMemo(() => rosterStats(r), [r])
  const minute = Math.floor(nowMs / 60000)
  const m = useMemo(() => monthStory(r, minute * 60000), [r, minute])

  const hours = s.blockMin / 60
  const mood = hours >= BUSY_HOURS ? 'A busy month' : hours >= STEADY_HOURS ? 'A steady month' : 'A lighter month'
  const offDays = s.days.off + s.days.leave
  const total = m.flownMin + m.toGoMin

  const countries = useMemo(() => layoverCountries(r), [r])

  const map = <MonthMap key={r.month} r={r} nowMs={nowMs} />
  const cards = (
    <div style={wide ? { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', columnGap: 12 } : undefined}>{/* two rows of two */}
      <Panel label="All the numbers" title={s.printedMismatch.length ? <span style={{ color: 'var(--cp-orange)' }}>These don’t quite match your roster.</span> : <>Your month, by the numbers.</>}>
        <div style={{ containerType: 'inline-size' }}><div className="cp-roster-numbers">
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
        </div></div>
        {s.printedMismatch.length > 0 && (
          <div style={{ ...text, fontSize: 11, marginTop: 10, color: 'var(--cp-orange)' }}>Your roster prints something different: {s.printedMismatch.join('; ')}</div>
        )}
      </Panel>

      <Panel label="Your month" title={<>{mood}, with <Hi>{minToHm(s.blockMin)} hours</Hi> flying and {days(offDays)} off.</>}>
        <Ring days={s.days} />
      </Panel>

      <Panel label="Done and to go" title={!total ? <>No flying this month.</>
        : !m.toGoMin ? <>All <Hi>{minToHm(total)}</Hi> hours are done.</>
          : !m.flownMin ? <>You have <Hi>{minToHm(total)}</Hi> hours coming up.</>
            : <>{minToHm(m.flownMin)} hours done, <Hi>{minToHm(m.toGoMin)}</Hi> to go.</>}>
        {total > 0 && <Dial flown={m.flownMin} total={total} />}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginTop: 10 }}>
          <Tile label="DONE" value={minToHm(m.flownMin)} />
          <Tile label="TO GO" value={minToHm(m.toGoMin)} />
        </div>
        <div style={{ ...text, marginTop: 8 }}>{m.flyingLeft.length === 0 ? 'No more flying this month.' : m.flyingLeft.length === 1 ? 'Just one more flying day.' : `${m.flyingLeft.length} flying days still to go.`} These are rostered hours, so the real ones may differ.</div>
      </Panel>

      <Panel label="Layovers" title={s.nightsAway ? <><Hi>{s.nightsAway}</Hi> {s.nightsAway === 1 ? 'night' : 'nights'} away, in {countries.length} {countries.length === 1 ? 'country' : 'countries'}.</> : <>No nights away this month.</>}>
        <div style={{ flex: 1, display: 'flex', flexWrap: 'wrap', alignContent: 'center', justifyContent: 'center', gap: 8 }}>
          {countries.map(c => (
            <div key={c.country} style={{ border: '1px solid var(--cp-border)', background: 'var(--cp-bg3)', borderRadius: 4, padding: '12px 4px', textAlign: 'center', fontFamily: 'var(--cb-font-mono)', width: 104, minWidth: 0 }}>
              <div aria-hidden="true" style={{ fontSize: 32, lineHeight: 1 }}>{flagOf(c.country)}</div>
              <div style={{ fontSize: 9, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--cp-txt)', marginTop: 8, overflowWrap: 'anywhere' }}>{c.country}</div>
              <div style={{ fontSize: 9, color: 'var(--cp-dim)', marginTop: 2 }}>{c.cities.join(' · ')}</div>
              <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--cp-acc)', marginTop: 8 }}>{c.nights}</div>
              <Label style={{ margin: 0 }}>{c.nights === 1 ? 'Night' : 'Nights'}</Label>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  )

  return wide
    ? <div><div style={{ maxWidth: 560, margin: '0 auto' }}>{map}</div>{cards}</div>
    : <div>{map}{cards}</div>
}
