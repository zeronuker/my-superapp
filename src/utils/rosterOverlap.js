// How the master roster (you) and one other roster line up (pure): days both are free, evenings you could meet,
// same city or hotel, both on standby, a night landing on your free day, and flights that cross at an airport.
import { BUSY_KINDS, baseTzOf, dayCell, periodDates, whereAt, freeTogether, covers } from './rosterCompare.js'
import { localToMs, msToLocal, addDays } from './rosterTime.js'
import { sharedFlights } from './rosterStats.js'

const HOUR = 3600000
const ORDER = ['sameHotel', 'sameCity', 'evening', 'bothStandby', 'justLanded', 'crossing']

const busyIntervals = r => r.duties.filter(d => BUSY_KINDS.has(d.kind)).map(d => [Date.parse(d.report), Date.parse(d.release)])

/** Local time from which a roster is free for the rest of the day, '00:00' for a clear day, null when a duty runs past midnight. */
function freeFrom(intervals, date, tz) {
  const start = localToMs(date, '00:00', tz)
  const end = localToMs(addDays(date, 1), '00:00', tz)
  const inDay = intervals.filter(([s, e]) => s < end && e > start)
  if (!inDay.length) return start
  const last = Math.max(...inDay.map(([, e]) => e))
  return last >= end ? null : last
}

const hasHotel = (r, port) => r.hotels?.filter(h => h.port === port) ?? []
const overlap = (h1, h2, last) => {
  const from = h1.from > h2.from ? h1.from : h2.from
  const to1 = h1.to ?? last
  const to2 = h2.to ?? last
  const to = to1 < to2 ? to1 : to2
  return from <= to ? { from, to } : null
}

/** { freeDays: ['2026-12-07', …], alerts: [{ type, date, … }], shared: [{ flt, date, from, to }] } for master a and other b. */
export function overlaps(a, b) {
  const tz = baseTzOf(a)
  const dates = periodDates(a).filter(d => covers(b, d)) // only days both rosters speak about
  const last = periodDates(a).slice(-1)[0]
  const aBusy = busyIntervals(a)
  const bBusy = busyIntervals(b)
  const alerts = []

  const freeDays = freeTogether([a, b])
  for (const date of dates) {
    const ca = dayCell(a, date)
    const cb = dayCell(b, date)
    if (!ca.busy && !cb.busy) continue

    const fa = freeFrom(aBusy, date, tz)
    const fb = freeFrom(bBusy, date, tz)
    if (fa != null && fb != null) {
      const x = Math.max(fa, fb)
      const time = msToLocal(x, tz)
      const port = whereAt(a, x)
      if (time.date === date && time.time >= '14:00' && time.time <= '20:30' && port === whereAt(b, x)) alerts.push({ type: 'evening', date, time: time.time, port })
    }
    if (ca.kind === 'standby' && cb.kind === 'standby') alerts.push({ type: 'bothStandby', date })

    const noon = localToMs(date, '12:00', tz)
    const pa = whereAt(a, noon)
    if (pa && pa === whereAt(b, noon) && pa !== a.person?.base && pa !== b.person?.base) alerts.push({ type: 'sameCity', date, port: pa })

    if (!ca.busy) {
      for (const d of b.duties) {
        if (d.kind !== 'flight') continue
        const rel = msToLocal(Date.parse(d.release), tz)
        if (rel.date === date && rel.time < '08:00' && Date.parse(d.release) - Date.parse(d.report) > 0 && d.sectors.length) {
          alerts.push({ type: 'justLanded', date, time: rel.time, port: d.sectors[d.sectors.length - 1].to })
        }
      }
    }
  }

  for (const h of a.hotels ?? []) for (const o of hasHotel(b, h.port)) {
    if (o.name === h.name) {
      const span = overlap(h, o, last)
      if (span) alerts.push({ type: 'sameHotel', date: span.from, to: span.to, port: h.port, name: h.name })
    }
  }

  // flights that cross: one lands or leaves a place within 3 h of the other, away from both bases
  const events = r => r.duties.flatMap(d => d.sectors.filter(s => !s.dh).flatMap(s => [
    { port: s.from, ms: Date.parse(s.dep), kind: 'departs' }, { port: s.to, ms: Date.parse(s.arr), kind: 'lands' },
  ]))
  const seen = new Map()
  for (const ea of events(a)) for (const eb of events(b)) {
    if (ea.port !== eb.port || ea.port === a.person?.base || ea.port === b.person?.base) continue
    const gap = Math.abs(ea.ms - eb.ms)
    if (gap > 3 * HOUR) continue
    const date = msToLocal(ea.ms, tz).date
    const key = `${ea.port}|${date}`
    if (!seen.has(key) || seen.get(key).gap > gap) {
      seen.set(key, { gap, alert: { type: 'crossing', date, port: ea.port, aKind: ea.kind, aTime: msToLocal(ea.ms, tz).time, bKind: eb.kind, bTime: msToLocal(eb.ms, tz).time } })
    }
  }
  for (const { alert } of seen.values()) alerts.push(alert)

  alerts.sort((x, y) => x.date.localeCompare(y.date) || ORDER.indexOf(x.type) - ORDER.indexOf(y.type))
  return { freeDays, alerts, shared: sharedFlights(a, b) }
}

/** One plain line for an alert; `who` is the other person's first name. */
export function alertLine(al, who) {
  switch (al.type) {
    case 'evening': return `Both free from ${al.time}${al.port ? ` in ${al.port}` : ''}`
    case 'sameCity': return `Both in ${al.port}`
    case 'sameHotel': return `Same hotel in ${al.port}: ${al.name}`
    case 'bothStandby': return 'Both on standby'
    case 'justLanded': return `${who} lands ${al.port} ${al.time}, you are free`
    case 'crossing': return `You ${al.aKind} ${al.port} ${al.aTime}, ${who} ${al.bKind} ${al.bTime}`
    default: return ''
  }
}

export const ALERT_ORDER = ['evening', 'sameCity', 'sameHotel', 'bothStandby', 'justLanded', 'crossing']

/** Alerts grouped by type, in a fixed order, each group by date. [{ type, items }] — empty groups left out. */
export const groupAlerts = alerts =>
  ALERT_ORDER.map(type => ({ type, items: alerts.filter(a => a.type === type).sort((x, y) => x.date.localeCompare(y.date)) })).filter(g => g.items.length)

/** Dates ('YYYY-MM-DD', in order) laid out as calendar weeks, Monday first: [[date | null × 7], …]. */
export function calendarWeeks(dates) {
  if (!dates.length) return []
  const lead = (new Date(`${dates[0]}T00:00:00Z`).getUTCDay() + 6) % 7
  const cells = [...Array(lead).fill(null), ...dates]
  while (cells.length % 7) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7))
}
