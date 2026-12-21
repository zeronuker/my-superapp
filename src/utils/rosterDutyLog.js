// A rostered flight duty as the starting point of a Duty Log entry (pure): date, flights, route, aircraft type and crew.
// Times stay blank: the log holds what really happened.
import IATA from '../data/iata.json'

const TYPES = { M738: 'B737-800', M7M8: 'B737-8' }

const icao = code => IATA[code] ?? code

export function dutyLogPrefill(duty) {
  const flown = duty.sectors.filter(s => !s.dh)
  const ac = flown.find(s => s.ac)?.ac
  return {
    date: duty.date,
    aircraftType: ac ? (TYPES[ac] ?? ac) : '',
    sectors: flown.map(s => ({ fltNo: s.flt, from: icao(s.from), dest: icao(s.to) })),
    crew: (duty.crew ?? []).slice(0, 6).map(c => ({ name: c.name, position: c.rank })),
  }
}

/** True when a log already holds this duty: same date and same first flight. */
export const logHasDuty = (log, prefill) =>
  log.date === prefill.date && prefill.sectors.length > 0 && log.sectors.some(s => s.fltNo === prefill.sectors[0].fltNo)
