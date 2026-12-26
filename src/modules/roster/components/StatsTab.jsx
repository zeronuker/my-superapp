import { lazy, Suspense, useMemo } from 'react'
import * as Flags from 'country-flag-icons/react/3x2'
import { rosterStats, monthStory, layoverCountries, placesVisited } from '../../../utils/rosterStats'
import { monthMap } from '../../../utils/rosterMap'
import { useOnlineStatus } from '../../../utils/useOnlineStatus'
import { useCalculatorStore } from '../../../store/calculatorStore'
import { minToHm } from '../../../utils/rosterTime'
import { codeOf } from '../../../utils/countryFlag'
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

// The same flag drawings as the currency tool; an empty box for a country with none.
function CountryFlag({ country, width }) {
  const Flag = Flags[codeOf(country)]
  const style = { width, height: width * 2 / 3, flexShrink: 0, borderRadius: 2, outline: '1px solid var(--cp-border)' }
  return Flag ? <Flag aria-hidden="true" style={style} /> : <span aria-hidden="true" style={{ ...style, display: 'inline-block' }} />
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
      {/* across the dial: yellow at the start, green at the finish */}
      <linearGradient id="cp-dial-grad" gradientUnits="userSpaceOnUse" x1="20" y1="0" x2="180" y2="0">
        <stop offset="0" style={{ stopColor: 'var(--cp-yellow)' }} />
        <stop offset="1" style={{ stopColor: 'var(--cp-green)' }} />
      </linearGradient>
      <path d={arc} fill="none" stroke="var(--cp-bg3)" strokeWidth="16" />
      {pct > 0 && <path d={arc} fill="none" stroke="url(#cp-dial-grad)" strokeWidth="16" pathLength="100" strokeDasharray={`${pct} 100`} />}
      <text x="100" y="84" textAnchor="middle" fill="var(--cp-txt)" fontSize="30" fontWeight="700">{pct}%</text>
      <text x="100" y="102" textAnchor="middle" fill="var(--cp-dim)" fontSize="9" letterSpacing="1.5">OF {minToHm(total)} DONE</text>
    </svg>
  )
}

const two = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }

// The master's month: the route map, the hours done, then four panels (two by two when wide). Only your own roster.
export default function StatsTab({ rec, nowMs, wide }) {
  const r = rec.roster
  const s = useMemo(() => rosterStats(r), [r])
  const minute = Math.floor(nowMs / 60000)
  const m = useMemo(() => monthStory(r, minute * 60000), [r, minute])

  const hours = s.blockMin / 60
  const mood = hours >= BUSY_HOURS ? 'A busy month' : hours >= STEADY_HOURS ? 'A steady month' : 'A lighter month'
  const total = m.flownMin + m.toGoMin

  const countries = useMemo(() => layoverCountries(r), [r])
  const places = useMemo(() => placesVisited(r), [r])
  const pair = wide ? { ...two, columnGap: 12 } : undefined

  return (
    <div>
      <MonthMap key={r.month} r={r} nowMs={nowMs} />

      <Panel label="Done and to go" title={!total ? <>No flying this month.</>
        : !m.toGoMin ? <>{mood}: all <Hi>{minToHm(total)}</Hi> hours are done.</>
          : !m.flownMin ? <>{mood}: <Hi>{minToHm(total)}</Hi> hours coming up.</>
            : <>{mood}: {minToHm(m.flownMin)} hours done, <Hi>{minToHm(m.toGoMin)}</Hi> to go.</>}>
        <div style={wide && total > 0 ? { ...two, columnGap: 12, alignItems: 'center' } : undefined}>
          {total > 0 && <Dial flown={m.flownMin} total={total} />}
          <div style={{ marginTop: wide ? 0 : 10 }}>
            <div style={{ ...two, gap: 8 }}>
              <Tile label="DONE" value={minToHm(m.flownMin)} />
              <Tile label="TO GO" value={minToHm(m.toGoMin)} />
            </div>
            <div style={{ ...text, marginTop: 8 }}>{m.flyingLeft.length === 0 ? 'No more flying this month.' : m.flyingLeft.length === 1 ? 'Just one more flying day.' : `${m.flyingLeft.length} flying days still to go.`} These are rostered hours, so the real ones may differ.</div>
          </div>
        </div>
      </Panel>

      <div style={pair}>
        <Panel label="Your month" title={<><Hi>{days(s.days.off)}</Hi> off{s.days.leave > 0 && <> and {days(s.days.leave)} of leave</>}.</>}>
          <Ring days={s.days} />
        </Panel>

        <Panel label="All the numbers" title={s.printedMismatch.length ? <span style={{ color: 'var(--cp-orange)' }}>These don’t quite match your roster.</span> : <>Your month, by the numbers.</>}>
          <div style={{ ...two, gap: 4 }}>
            <Tile label="DUTY HOURS" value={minToHm(s.dutyMin)} />
            <Tile label="SECTORS" value={s.sectors} sub={`over ${s.flightDuties} duties`} />
            <Tile label="LONGEST DUTY" value={minToHm(s.longestMin)} />
            <Tile label="LONGEST WORK RUN" value={days(s.longestWorkRun)} />
            <Tile label="EARLY STARTS" value={s.earlyStarts} />
            <Tile label="NIGHT DUTIES" value={s.nightDuties} />
          </div>
          {s.printedMismatch.length > 0 && (
            <div style={{ ...text, fontSize: 11, marginTop: 10, color: 'var(--cp-orange)' }}>Your roster prints something different: {s.printedMismatch.join('; ')}</div>
          )}
        </Panel>

        <Panel label="Layovers" title={s.nightsAway ? <><Hi>{s.nightsAway}</Hi> {s.nightsAway === 1 ? 'night' : 'nights'} away, in {countries.length} {countries.length === 1 ? 'country' : 'countries'}.</> : <>No nights away this month.</>}>
          <div style={{ flex: 1, display: 'flex', flexWrap: 'wrap', alignContent: 'center', justifyContent: 'center', gap: 8 }}>
            {countries.map(c => (
              <div key={c.country} style={{ border: '1px solid var(--cp-border)', background: 'var(--cp-bg3)', borderRadius: 4, padding: '12px 4px', textAlign: 'center', fontFamily: 'var(--cb-font-mono)', width: 104, minWidth: 0 }}>
                <CountryFlag country={c.country} width={44} />
                <div style={{ fontSize: 9, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--cp-txt)', marginTop: 8, overflowWrap: 'anywhere' }}>{c.country}</div>
                <div style={{ fontSize: 9, color: 'var(--cp-dim)', marginTop: 2 }}>{c.cities.join(' · ')}</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--cp-acc)', marginTop: 8 }}>{c.nights}</div>
                <Label style={{ margin: 0 }}>{c.nights === 1 ? 'Night' : 'Nights'}</Label>
              </div>
            ))}
          </div>
        </Panel>

        <Panel label="Places visited" title={places.length ? <><Hi>{s.airports}</Hi> airports{s.countries > 0 && <>, and {s.countries} {s.countries === 1 ? 'country' : 'countries'} outside {places[0].home ? places[0].country : 'home'}</>}.</> : <>Nowhere this month.</>}>
          {places.map(p => (
            <div key={p.country} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--cp-border)', fontFamily: 'var(--cb-font-mono)', fontSize: 11, color: 'var(--cp-txt)' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <CountryFlag country={p.country} width={24} />
                <span style={{ overflowWrap: 'anywhere' }}>{p.country}</span>
                {p.home && <span style={{ color: 'var(--cp-dim)', fontSize: 9 }}>home</span>}
              </span>
              <span style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 4 }}>
                {p.codes.map(code => <span key={code} style={{ border: '1px solid var(--cp-border)', background: 'var(--cp-bg3)', borderRadius: 4, padding: '0 5px', fontSize: 10, lineHeight: '16px' }}>{code}</span>)}
              </span>
            </div>
          ))}
        </Panel>
      </div>
    </div>
  )
}
