// Numbers for one roster (pure): hours, days, report-time spread, airports, crew. Only things inside the roster's own
// period count, like the totals the airline prints. A leg marked deadhead is not flown, so it is left out of the hours.
import { baseTzOf, dayCell, periodDates, cellColorKind } from './rosterCompare.js'
import { localToMs, msToLocal, addDays } from './rosterTime.js'

const min = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 60000)
const isSelf = (c, p) => (p.staffNo && c.id === p.staffNo) || (p.name && c.name === p.name)
const top = (map, n) => [...map.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, n)

/** Minutes of [a, b] (ms) that fall between local 00:00 and 06:00 on any day. */
function nightMinutes(a, b, tz) {
  let total = 0
  for (let d = addDays(msToLocal(a, tz).date, -1); d <= msToLocal(b, tz).date; d = addDays(d, 1)) {
    const from = localToMs(d, '00:00', tz)
    const to = localToMs(d, '06:00', tz)
    total += Math.max(0, Math.min(b, to) - Math.max(a, from))
  }
  return total / 60000
}

export function rosterStats(r) {
  const tz = baseTzOf(r)
  const base = r.person?.base
  const dates = periodDates(r)
  const inPeriod = date => date >= dates[0] && date <= dates[dates.length - 1]

  const days = { flying: 0, off: 0, leave: 0, standby: 0, sim: 0, training: 0, rest: 0, check: 0 }
  for (const date of dates) {
    const k = cellColorKind(dayCell(r, date))
    if (k === 'flight') days.flying++
    else if (k === 'off' || k === 'ro') days.off++
    else if (k === 'leave') days.leave++
    else if (k === 'standby') days.standby++
    else if (k === 'sim') days.sim++
    else if (k === 'training') days.training++
    else if (k === 'none') days.rest++
    else days.check++
  }

  const flights = r.duties.filter(d => d.kind === 'flight' && inPeriod(d.date))
  let blockMin = 0, dutyMin = 0, sectors = 0, nightsAway = 0, nightDuties = 0, longestMin = 0
  const spread = [0, 0, 0, 0]
  const airports = new Map()
  const crew = new Map()
  for (const d of flights) {
    const dm = min(d.report, d.release)
    dutyMin += dm
    longestMin = Math.max(longestMin, dm)
    const flown = d.sectors.filter(s => !s.dh)
    for (const s of flown) { blockMin += s.block ?? min(s.dep, s.arr); sectors++ }
    const last = flown[flown.length - 1]
    if (last && base && last.to !== base) nightsAway++
    for (const s of flown) if (s.to !== base) airports.set(s.to, (airports.get(s.to) ?? 0) + 1)
    spread[Math.min(3, Math.floor(Number(msToLocal(Date.parse(d.report), tz).time.slice(0, 2)) / 6))]++
    if (nightMinutes(Date.parse(d.report), Date.parse(d.release), tz) > 0) nightDuties++
    for (const c of d.crew) if (!isSelf(c, r.person ?? {})) crew.set(c.name, (crew.get(c.name) ?? 0) + 1)
  }

  const warns = r.issues.filter(i => i.level === 'warn')
  return {
    days, blockMin, dutyMin, sectors, nightsAway, nightDuties, longestMin, flightDuties: flights.length,
    spread, airports: top(airports, 8), flewWith: top(crew, 5).filter(([, n]) => n > 1),
    printedChecked: !!r.printed && Object.keys(r.printed).length > 0, printedMismatch: warns.map(w => w.reason),
  }
}

/** Flights two people share: same flight number on the same UTC departure date. [{ flt, date, from, to }] */
export function sharedFlights(a, b) {
  const key = s => `${s.flt}|${s.dep.slice(0, 10)}`
  const mine = new Map()
  for (const d of a.duties) for (const s of d.sectors) if (!s.dh) mine.set(key(s), s)
  const out = []
  for (const d of b.duties) for (const s of d.sectors) {
    const m = !s.dh && mine.get(key(s))
    if (m) out.push({ flt: s.flt, date: s.dep.slice(0, 10), from: s.from, to: s.to })
  }
  return out.sort((x, y) => x.date.localeCompare(y.date))
}
