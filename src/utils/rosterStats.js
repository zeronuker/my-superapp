// Numbers for one roster (pure): hours, days, layovers. Only things inside the roster's own
// period count, like the totals the airline prints. A leg marked deadhead is not flown, so it is left out of the hours.
import IATA from '../data/iata.json'
import { lookupAirport } from '../data/airports.js'
import { greatCircleNm } from '../modules/prayer/services/flightCalc.js'
import { baseTzOf, dayCell, restDay, periodDates, cellColorKind } from './rosterCompare.js'
import { msToLocal, zoneOfIata, countryOfIata, cityOfIata } from './rosterTime.js'

const min = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 60000)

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
  let blockMin = 0, dutyMin = 0, sectors = 0, longestMin = 0
  const airports = new Set()
  for (const d of flights) {
    const dm = min(d.report, d.release)
    dutyMin += dm
    longestMin = Math.max(longestMin, dm)
    for (const s of d.sectors) airports.add(s.from).add(s.to) // a deadhead still takes you there
    const flown = d.sectors.filter(s => !s.dh)
    for (const s of flown) { blockMin += s.block ?? min(s.dep, s.arr); sectors++ }
  }

  const home = countryOfIata(base)
  const countries = new Set([...airports].map(countryOfIata).filter(c => c !== home))
  const longestWorkRun = Math.max(0, ...runs(dates, d => dayCell(r, d).busy).map(runLength))

  const warns = r.issues.filter(i => i.level === 'warn')
  return {
    days, blockMin, dutyMin, sectors, longestMin, longestWorkRun, flightDuties: flights.length,
    airports: airports.size, countries: countries.size, // countries never count home
    nightsAway: layovers(r).reduce((n, l) => n + l.nights, 0),
    printedChecked: !!r.printed && Object.keys(r.printed).length > 0, printedMismatch: warns.map(w => w.reason),
  }
}

/** The month's records over the legs flown (not deadhead): the longest one, the route flown most (both ways together) and the
 *  distance in km, straight between the airports (a leg to one not in the database adds nothing). Null with no legs. */
export function records(r) {
  const dates = periodDates(r)
  const legs = r.duties.filter(d => d.kind === 'flight' && d.date >= dates[0] && d.date <= dates[dates.length - 1]).flatMap(d => d.sectors.filter(s => !s.dh))
  if (!legs.length) return null
  const block = s => s.block ?? min(s.dep, s.arr)
  const longest = legs.reduce((a, b) => (block(b) > block(a) ? b : a))
  const routes = new Map()
  let km = 0
  for (const s of legs) {
    const key = [s.from, s.to].sort().join('-')
    const route = routes.get(key) ?? { from: s.from, to: s.to, sectors: 0 } // named as first flown
    route.sectors++
    routes.set(key, route)
    const a = lookupAirport(IATA[s.from]), b = lookupAirport(IATA[s.to])
    if (a && b) km += greatCircleNm(a.lat, a.lng, b.lat, b.lng) * 1.852
  }
  const top = [...routes.values()].reduce((a, b) => (b.sectors > a.sectors ? b : a))
  return { longest: { from: longest.from, to: longest.to, min: block(longest) }, top, km: Math.round(km) }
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

/** Block minutes rostered in nowMs's month (at base), flown or not; null when the roster has no flight in it. */
export function monthBlock(r, nowMs) {
  const month = msToLocal(nowMs, baseTzOf(r)).date.slice(0, 7)
  const dates = periodDates(r).filter(d => d.startsWith(month))
  if (!dates.length) return null
  const m = monthStory({ ...r, period: { from: dates[0], to: dates[dates.length - 1] } }, nowMs)
  return m.sectors ? m.flownMin + m.toGoMin : null
}

// 900 hours a year shared over 12 months
const MONTH_LIMIT_MIN = (900 * 60) / 12

/** Green at no hours, yellow at half of the month's share, red from the whole share up. */
export function blockColor(min) {
  const pct = Math.round(Math.min(1, min / MONTH_LIMIT_MIN) * 200)
  return pct <= 100
    ? `color-mix(in srgb, var(--cp-yellow) ${pct}%, var(--cp-green))`
    : `color-mix(in srgb, var(--cp-red) ${pct - 100}%, var(--cp-yellow))`
}

/** The month as it stands at nowMs: hours flown and to go, sectors and flight duties in all and left (a deadhead is neither),
 *  and the next flight to leave, its date and time as the roster prints them (null with none). */
export function monthStory(r, nowMs) {
  const dates = periodDates(r)
  let flownMin = 0, toGoMin = 0, sectors = 0, sectorsLeft = 0, duties = 0, dutiesLeft = 0, next = null
  for (const d of r.duties) {
    if (d.kind !== 'flight' || d.date < dates[0] || d.date > dates[dates.length - 1]) continue
    const flown = d.sectors.filter(s => !s.dh)
    if (!flown.length) continue
    duties++
    if (flown.some(s => Date.parse(s.arr) > nowMs)) dutiesLeft++
    for (const s of flown) {
      const m = s.block ?? min(s.dep, s.arr)
      sectors++
      if (Date.parse(s.arr) <= nowMs) flownMin += m
      else { toGoMin += m; sectorsLeft++ }
      if (Date.parse(s.dep) > nowMs && (!next || Date.parse(s.dep) < Date.parse(next.dep))) next = s
    }
  }
  return {
    flownMin, toGoMin, sectors, sectorsLeft, duties, dutiesLeft,
    next: next && { from: next.from, to: next.to, ...msToLocal(Date.parse(next.dep), zoneOfIata(next.from) ?? baseTzOf(r)) },
  }
}
