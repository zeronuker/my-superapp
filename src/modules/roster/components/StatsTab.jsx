import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { rosterStats, monthStory, layoverCountries, placesVisited, records } from '../../../utils/rosterStats'
import { monthMap } from '../../../utils/rosterMap'
import { useOnlineStatus } from '../../../utils/useOnlineStatus'
import { useCalculatorStore } from '../../../store/calculatorStore'
import { animDurationMs } from '../../../useTransitionAnim'
import { minToHm, countryOfIata } from '../../../utils/rosterTime'
import { KIND_COLOR, shortDate } from '../rosterUi'
import { Card, CountryFlag, Label, Tile } from './ui'

const DAY_ROWS = [['Flying', 'flying', KIND_COLOR.flight], ['Off', 'off', KIND_COLOR.off], ['Leave', 'leave', KIND_COLOR.leave], ['Rest days', 'restDay', 'var(--cp-muted)'], ['Standby', 'standby', KIND_COLOR.standby], ['Simulator', 'sim', KIND_COLOR.sim], ['Ground', 'training', KIND_COLOR.training], ['Nothing on', 'rest', KIND_COLOR.none], ['Others', 'check', KIND_COLOR.awol]]

const mono = 'var(--cb-font-mono)'
const text = { fontFamily: mono, fontSize: 11, color: 'var(--cp-dim)', lineHeight: 1.6 }
const days = n => `${n} ${n === 1 ? 'day' : 'days'}`
const count = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`

// A route with each end's flag outside it.
const Route = ({ from, to }) => (
  <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 3 }}>
    <CountryFlag country={countryOfIata(from)} width={20} />{from}-{to}<CountryFlag country={countryOfIata(to)} width={20} />
  </span>
)

// One colour a card, picked so no two that touch look alike (two wide and stacked on a phone): mint / green, yellow / orange
// and blue / purple stay apart.
const HUE = {
  map: 'var(--cp-away)', progress: 'var(--cp-yellow)', duties: 'var(--cp-duty-sim)', summary: 'var(--cp-green)',
  layovers: 'var(--cp-orange)', places: 'var(--cb-blue)', records: 'var(--cp-duty-ground)',
}

const sub = { border: '1px solid var(--cp-border)', background: 'var(--cp-bg2)', borderRadius: 4 } // a card inside a panel

// 0 to 1 once, as the tab opens: the figures count up and the dials fill with it. 1 at once with animations off.
function useGrow() {
  const [t, setT] = useState(() => (animDurationMs() ? 0 : 1))
  useEffect(() => {
    const ms = animDurationMs() * 4
    if (!ms) return
    let frame = 0, start
    const tick = now => {
      start ??= now
      const p = Math.min(1, (now - start) / ms)
      setT(1 - (1 - p) ** 3) // fast at first, settling at the end
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])
  return t
}

// A titled card, framed and tinted like a month block on Qualifications; `note` is its one summary figure, on the right.
function Panel({ title, note, color, children }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, border: `2px solid ${color}`, borderRadius: 4, background: `color-mix(in srgb, ${color} 10%, var(--cp-bg))`, padding: '0 6px 6px', marginBottom: 12 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, minHeight: 30, padding: '0 2px', color, fontFamily: mono, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
        <span>{title}</span>
        {note && <span>{note}</span>}
      </div>
      {children}
    </div>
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
    <Card style={{ padding: 0, overflow: 'hidden', border: `2px solid ${HUE.map}`, background: `color-mix(in srgb, ${HUE.map} 10%, var(--cp-bg))` }}>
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
function Ring({ days: counts, t }) {
  const rows = DAY_ROWS.filter(([, k]) => counts[k])
  const total = rows.reduce((n, [, k]) => n + counts[k], 0)
  let at = 0
  const stops = rows.map(([, k, color]) => {
    const from = at
    at += (counts[k] / total) * 100
    return `${color} ${from * t}% ${(at - 0.8) * t}%, transparent ${(at - 0.8) * t}% ${at * t}%`
  }).join(', ') + `, transparent ${100 * t}% 100%` // what has not swept round yet
  return (
    <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
      <div aria-hidden="true" style={{ width: 120, height: 120, flexShrink: 0, borderRadius: '50%', background: `conic-gradient(${stops})`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ width: 88, height: 88, borderRadius: '50%', background: 'var(--cp-bg2)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--cb-font-mono)', color: 'var(--cp-txt)' }}>
          <span style={{ fontSize: 24, fontWeight: 700 }}>{Math.round(total * t)}</span>
          <Label style={{ margin: 0 }}>Days</Label>
        </div>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        {rows.map(([label, k, color]) => (
          <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '4px 0', borderBottom: '1px solid var(--cp-border)', fontFamily: 'var(--cb-font-mono)', fontSize: 11, color: 'var(--cp-txt)', textTransform: 'uppercase' }}>
            <span><span aria-hidden="true" style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: color, marginRight: 6 }} />{label}</span>
            <b>{Math.round(counts[k] * t)}</b>
          </div>
        ))}
      </div>
    </div>
  )
}

// Block hours flown against the month's total, as a half dial with the share done inside.
function Dial({ flown, total, t }) {
  const share = (flown / total) * 100
  const pct = Math.round(share * t)
  const arc = 'M20 100 A80 80 0 0 1 180 100'
  return (
    <svg viewBox="0 0 200 108" role="img" aria-label={`${Math.round(share)}% of ${minToHm(total)} block hours done`} style={{ display: 'block', width: '100%', maxWidth: 250, margin: '0 auto', fontFamily: mono }}>
      {/* across the dial: yellow at the start, green at the finish */}
      <linearGradient id="cp-dial-grad" gradientUnits="userSpaceOnUse" x1="20" y1="0" x2="180" y2="0">
        <stop offset="0" style={{ stopColor: 'var(--cp-yellow)' }} />
        <stop offset="1" style={{ stopColor: 'var(--cp-green)' }} />
      </linearGradient>
      <path d={arc} fill="none" stroke="var(--cp-bg3)" strokeWidth="16" />
      {share * t > 0 && <path d={arc} fill="none" stroke="url(#cp-dial-grad)" strokeWidth="16" pathLength="100" strokeDasharray={`${share * t} 100`} />}
      <text x="100" y="82" textAnchor="middle" fill="var(--cp-txt)" fontSize="30" fontWeight="700">{pct}%</text>
      <text x="100" y="100" textAnchor="middle" fill="var(--cp-dim)" fontSize="9" letterSpacing="1.5">DONE</text>
    </svg>
  )
}

// The month's totals on the left, the dial, what is left on the right (narrow: the dial on top), then the next flight.
function Progress({ m, wide, t }) {
  const up = v => Math.round(v * t)
  const column = (area, tiles) => (
    <div style={{ gridArea: area, display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
      {tiles.map(([label, value]) => <Tile key={label} label={label} value={value} />)}
    </div>
  )
  const total = m.flownMin + m.toGoMin
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: wide ? 'minmax(0, 1fr) minmax(0, 250px) minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gridTemplateAreas: wide ? '"total dial left"' : '"dial dial" "total left"', alignItems: 'center', gap: 10 }}>
        {column('total', [['TOTAL HOURS', minToHm(up(total))], ['TOTAL SECTORS', up(m.sectors)], ['FLIGHT DUTIES', up(m.duties)]])}
        <div style={{ gridArea: 'dial' }}><Dial flown={m.flownMin} total={total} t={t} /></div>
        {column('left', [['HOURS LEFT', minToHm(up(m.toGoMin))], ['SECTORS LEFT', up(m.sectorsLeft)], ['DUTIES LEFT', up(m.dutiesLeft)]])}
      </div>
      {m.next && (
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6, ...sub, marginTop: 4, padding: '8px 10px', fontFamily: mono, fontSize: 11, color: 'var(--cp-txt)' }}>
          <Label style={{ margin: 0 }}>Next flight</Label>
          <b>{shortDate(m.next.date)} · {m.next.from}-{m.next.to} · {m.next.time}</b>
        </div>
      )}
    </>
  )
}

const two = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }

// The master's month: the route map, the progress in block hours, four panels (two by two when wide), then the records. Only your own roster.
export default function StatsTab({ rec, nowMs, wide }) {
  const r = rec.roster
  const s = useMemo(() => rosterStats(r), [r])
  const minute = Math.floor(nowMs / 60000)
  const m = useMemo(() => monthStory(r, minute * 60000), [r, minute])

  const best = useMemo(() => records(r), [r])
  const t = useGrow()
  const up = v => Math.round(v * t)

  const countries = useMemo(() => layoverCountries(r), [r])
  const places = useMemo(() => placesVisited(r), [r])
  const pair = wide ? { ...two, columnGap: 12 } : undefined

  return (
    <div>
      <MonthMap key={r.month} r={r} nowMs={nowMs} />

      <Panel title="Progress" color={HUE.progress}>
        {m.sectors > 0 ? <Progress m={m} wide={wide} t={t} /> : <div style={text}>No flying this month.</div>}
      </Panel>

      <div style={pair}>
        <Panel title="Duties" color={HUE.duties}>
          <div style={{ ...sub, flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 10 }}>
            <Ring days={s.days} t={t} />
          </div>
        </Panel>

        <Panel title="Summary" color={HUE.summary}>
          <div style={{ ...two, gap: 4 }}>
            <Tile label="DUTY HOURS" value={minToHm(up(s.dutyMin))} />
            <Tile label="SECTORS" value={up(s.sectors)} />
            <Tile label="LONGEST DUTY" value={minToHm(up(s.longestMin))} />
            <Tile label="LONGEST WORK RUN" value={days(up(s.longestWorkRun))} />
            <div style={{ gridColumn: '1 / -1' }}><Tile label="OFF DAYS" value={up(s.days.off)} /></div>
          </div>
          {s.printedMismatch.length > 0 && (
            <div style={{ ...text, fontSize: 11, marginTop: 10, color: 'var(--cp-orange)' }}>Your roster prints something different: {s.printedMismatch.join('; ')}</div>
          )}
        </Panel>

        <Panel title="Layovers" color={HUE.layovers} note={s.nightsAway ? count(up(s.nightsAway), 'night') : null}>
          {!s.nightsAway && <div style={text}>No nights away this month.</div>}
          <div style={{ flex: 1, display: 'flex', flexWrap: 'wrap', alignContent: 'center', justifyContent: 'center', gap: 8 }}>
            {countries.map(c => (
              <div key={c.country} style={{ ...sub, padding: '12px 4px', textAlign: 'center', fontFamily: 'var(--cb-font-mono)', width: 104, minWidth: 0 }}>
                <CountryFlag country={c.country} width={44} />
                <div style={{ fontSize: 9, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--cp-txt)', marginTop: 8, overflowWrap: 'anywhere' }}>{c.country}</div>
                <div style={{ fontSize: 9, color: 'var(--cp-dim)', marginTop: 2 }}>{c.cities.join(' · ')}</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--cp-txt)', marginTop: 8 }}>{up(c.nights)}</div>
                <Label style={{ margin: 0 }}>{c.nights === 1 ? 'Night' : 'Nights'}</Label>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Places visited" color={HUE.places} note={places.length ? count(up(s.airports), 'airport') : null}>
          {!places.length && <div style={text}>No airports this month.</div>}
          <div style={{ ...two, gap: 4 }}>
            {places.map(p => (
              <div key={p.country} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, minWidth: 0, ...sub, padding: 6, fontFamily: mono, fontSize: 11, color: 'var(--cp-txt)' }}>
                <CountryFlag country={p.country} width={24} />
                <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                  <div>{p.country}{p.home && <span style={{ display: 'inline-block', color: 'var(--cp-dim)', fontSize: 9, marginLeft: 6 }}>home</span>}</div>
                  <div style={{ color: 'var(--cp-dim)', fontSize: 10, marginTop: 2 }}>{p.codes.join(' · ')}</div>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <Panel title="Records" color={HUE.records}>
        {!best ? <div style={text}>No flying this month.</div> : (
          <div style={{ display: 'grid', gridTemplateColumns: wide ? 'repeat(3, minmax(0, 1fr))' : 'minmax(0, 1fr)', gap: 4 }}>
            <Tile label="LONGEST SECTOR" value={minToHm(up(best.longest.min))} sub={<Route from={best.longest.from} to={best.longest.to} />} />
            <Tile label="MOST FLOWN ROUTE" value={<Route from={best.top.from} to={best.top.to} />} sub={count(up(best.top.sectors), 'sector')} />
            <Tile label="DISTANCE FLOWN" value={`${up(best.km).toLocaleString('en-GB')} km`} />
          </div>
        )}
      </Panel>
    </div>
  )
}
