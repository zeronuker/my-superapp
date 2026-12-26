// What the duty window's route map draws for one flight duty (pure): the airports, the line through them and a
// number on each leg. Null when there are no sectors or an airport is not in the database.
import IATA from '../data/iata.json'
import { lookupAirport } from '../data/airports.js'
import { interpolateGreatCircle } from '../modules/prayer/services/flightCalc.js'
import { periodDates } from './rosterCompare.js'

const point = code => {
  const a = lookupAirport(IATA[code])
  return a && { code, lat: a.lat, lng: a.lng }
}
const marker = p => ({ icao: p.code, label: 'DEPARTURE', lat: p.lat, lng: p.lng })

/**
 * Statistics' month map: one line an airport pair, both directions together. `done` = some leg of it has landed,
 * `dh` = only ever flown as deadhead. A leg to an airport not in the database is left out. Null with nothing to draw.
 */
export function monthMap(r, nowMs) {
  const dates = periodDates(r)
  const lines = new Map(), ports = new Map()
  for (const d of r.duties) {
    if (d.kind !== 'flight' || d.date < dates[0] || d.date > dates[dates.length - 1]) continue
    for (const s of d.sectors) {
      const a = point(s.from), b = point(s.to)
      if (!a || !b) continue
      const key = [s.from, s.to].sort().join('-')
      const line = lines.get(key) ?? { points: [a, b], done: false, dh: true }
      lines.set(key, line)
      line.done ||= Date.parse(s.arr) <= nowMs
      line.dh &&= !!s.dh
      ports.set(a.code, marker(a)).set(b.code, marker(b))
    }
  }
  return lines.size ? { markers: [...ports.values()], lines: [...lines.values()] } : null
}

// Short of half way, from the leg's own start, so the numbers of an out and back never sit on each other.
const LABEL_AT = 0.4

export function dutyMap(duty) {
  const codes = duty.sectors.length ? [duty.sectors[0].from, ...duty.sectors.map(s => s.to)] : []
  const points = codes.map(point)
  if (!points.length || points.some(p => !p)) return null
  const markers = [...new Map(points.map(p => [p.code, marker(p)])).values()]
  const legs = new Map() // a leg flown twice gets one label with both numbers
  duty.sectors.forEach((s, i) => {
    const key = `${s.from}-${s.to}`
    if (legs.has(key)) { legs.get(key).text += `,${i + 1}`; return }
    const a = points[i], b = points[i + 1]
    const at = interpolateGreatCircle(a.lat, a.lng, b.lat, b.lng, LABEL_AT)
    legs.set(key, { text: String(i + 1), lat: at.lat, lng: at.lng })
  })
  return { markers, routeLine: { points }, legs: [...legs.values()] }
}
