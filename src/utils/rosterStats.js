// Numbers for one roster (pure): hours, days, layovers. Only things inside the roster's own
// period count, like the totals the airline prints. A leg marked deadhead is not flown, so it is left out of the hours.
import { baseTzOf, dayCell, restDay, periodDates, cellColorKind, reportTz, releaseTz } from './rosterCompare.js'
import { localToMs, msToLocal, addDays, zoneOfIata, countryOfIata, cityOfIata } from './rosterTime.js'

const min = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 60000)

/** Minutes of [a, b] (ms) that fall between local 02:00 and 05:00 on any day (a night duty). */
function nightMinutes(a, b, tz) {
  let total = 0
  for (let d = addDays(msToLocal(a, tz).date, -1); d <= msToLocal(b, tz).date; d = addDays(d, 1)) {
    const from = localToMs(d, '02:00', tz)
    const to = localToMs(d, '05:00', tz)
    total += Math.max(0, Math.min(b, to) - Math.max(a, from))
  }
  return total / 60000
}

// An instant as the clock the roster prints it in (local station time), read as if it were UTC.
const printed = (iso, tz) => { const l = msToLocal(Date.parse(iso), tz); return Date.parse(`${l.date}T${l.time}Z`) }

export function rosterStats(r) {
  const base = r.person?.base
  const dates = periodDates(r)
  const inPeriod = date => date >= dates[0] && date <= dates[dates.length - 1]

  const days = { flying: 0, off: 0, leave: 0, standby: 0, sim: 0, training: 0, restDay: 0, rest: 0, check: 0 }
  for (const date of dates) {
    const k = cellColorKind(dayCell(r, date))
    if (restDay(r, date)) days.restDay++
    else if (k === 'flight') days.flying++
    else if (k === 'off' || k === 'ro') days.off++
    else if (k === 'leave') days.leave++
    else if (k === 'standby') days.standby++
    else if (k === 'sim') days.sim++
    else if (k === 'training') days.training++
    else if (k === 'none') days.rest++
    else days.check++
  }

  const flights = r.duties.filter(d => d.kind === 'flight' && inPeriod(d.date))
  let blockMin = 0, dutyMin = 0, sectors = 0, nightDuties = 0, earlyStarts = 0, longestMin = 0
  const airports = new Set()
  for (const d of flights) {
    const dm = min(d.report, d.release)
    dutyMin += dm
    longestMin = Math.max(longestMin, dm)
    // early starts and night duties go by the times as the roster prints them
    const starts = msToLocal(Date.parse(d.report), reportTz(r, d)).time
    if (starts >= '05:00' && starts < '07:00') earlyStarts++
    for (const s of d.sectors) airports.add(s.from).add(s.to) // a deadhead still takes you there
    const flown = d.sectors.filter(s => !s.dh)
    for (const s of flown) { blockMin += s.block ?? min(s.dep, s.arr); sectors++ }
    if (nightMinutes(printed(d.report, reportTz(r, d)), printed(d.release, releaseTz(r, d)), 'UTC') > 0) nightDuties++
  }

  const home = countryOfIata(base)
  const countries = new Set([...airports].map(countryOfIata).filter(c => c !== home))
  const longestWorkRun = Math.max(0, ...runs(dates, d => dayCell(r, d).busy).map(runLength))

  const warns = r.issues.filter(i => i.level === 'warn')
  return {
    days, blockMin, dutyMin, sectors, nightDuties, earlyStarts, longestMin, longestWorkRun, flightDuties: flights.length,
    airports: airports.size, countries: countries.size, // countries never count home
    nightsAway: layovers(r).reduce((n, l) => n + l.nights, 0),
    printedChecked: !!r.printed && Object.keys(r.printed).length > 0, printedMismatch: warns.map(w => w.reason),
  }
}

// runs of consecutive dates that pass the test: [[first, last], …]
function runs(dates, test) {
  const out = []
  let open = false
  for (const d of dates) {
    if (!test(d)) { open = false; continue }
    if (open) out[out.length - 1][1] = d
    else out.push([d, d])
    open = true
  }
  return out
}

export const runLength = ([from, to]) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1

/**
 * Every night spent away: after a duty's last landing somewhere other than base, the nights until the next departure
 * (at least one; one too when the roster prints nothing after it). [{ port, nights }]
 */
export function layovers(r) {
  const dates = periodDates(r)
  const legs = r.duties.flatMap((d, duty) => d.sectors.map(s => ({ ...s, duty }))).sort((a, b) => a.dep.localeCompare(b.dep))
  const out = []
  legs.forEach((s, i) => {
    const next = legs[i + 1]
    if (s.to === r.person?.base || next?.duty === s.duty) return
    const tz = zoneOfIata(s.to) ?? baseTzOf(r)
    const landed = msToLocal(Date.parse(s.arr), tz).date
    if (landed < dates[0] || landed > dates[dates.length - 1]) return
    const nights = next ? Math.max(1, runLength([landed, msToLocal(Date.parse(next.dep), tz).date]) - 1) : 1
    out.push({ port: s.to, nights })
  })
  return out
}

/** Layover nights by country, most first: [{ country, cities: [name], nights }] */
export function layoverCountries(r) {
  const map = new Map()
  for (const { port, nights } of layovers(r)) {
    const country = countryOfIata(port)
    const c = map.get(country) ?? { country, cities: [], nights: 0 }
    if (!c.cities.includes(cityOfIata(port))) c.cities.push(cityOfIata(port))
    c.nights += nights
    map.set(country, c)
  }
  return [...map.values()].sort((a, b) => b.nights - a.nights || a.country.localeCompare(b.country))
}

/** Every airport the month's flights touch, by country: the base's own first, then in the order first visited. */
export function placesVisited(r) {
  const dates = periodDates(r)
  const home = countryOfIata(r.person?.base)
  const map = new Map()
  for (const d of r.duties) {
    if (d.kind !== 'flight' || d.date < dates[0] || d.date > dates[dates.length - 1]) continue
    for (const code of d.sectors.flatMap(s => [s.from, s.to])) {
      const country = countryOfIata(code)
      const c = map.get(country) ?? { country, codes: [], home: country === home }
      if (!c.codes.includes(code)) c.codes.push(code)
      map.set(country, c)
    }
  }
  return [...map.values()].sort((a, b) => b.home - a.home)
}

/** The month as it stands at nowMs: hours flown and to go, the flying days left. */
export function monthStory(r, nowMs) {
  const dates = periodDates(r)
  let flownMin = 0, toGoMin = 0
  const left = new Set()
  for (const d of r.duties) {
    if (d.kind !== 'flight' || d.date < dates[0] || d.date > dates[dates.length - 1]) continue
    for (const s of d.sectors) {
      if (s.dh) continue
      const m = s.block ?? min(s.dep, s.arr)
      if (Date.parse(s.arr) <= nowMs) flownMin += m
      else { toGoMin += m; left.add(d.date) }
    }
  }
  return { flownMin, toGoMin, flyingLeft: [...left].sort() }
}
