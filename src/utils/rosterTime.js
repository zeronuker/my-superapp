// Time helpers shared by the roster parsers (pure, no React/DOM).
// Batik prints local station times with no date, so a time at an airport has to be
// turned into a UTC instant from that airport's IANA zone (data/airports.json + iata.json).
import AIRPORTS from '../data/airports.json'
import IATA from '../data/iata.json'

const pad = n => String(n).padStart(2, '0')

/** 'KUL' -> 'Asia/Kuala_Lumpur', or null for an airport we do not know. */
// Airports the airport list lacks (Chengdu Tianfu opened in 2021).
const EXTRA_ZONES = { TFU: 'Asia/Shanghai', DAC: 'Asia/Dhaka' }
// Where the airport list names the town the airport stands in, not the city it serves.
const CITY = { KUL: 'Kuala Lumpur', DPS: 'Denpasar', KNO: 'Medan', LOP: 'Lombok', CEB: 'Cebu', REP: 'Siem Reap', ISB: 'Islamabad', TPE: 'Taipei', NRT: 'Tokyo' }
/** 'DPS' -> 'Denpasar' (the airport's city, without the district), else the code itself. */
export const cityOfIata = iata => CITY[iata] ?? (AIRPORTS[IATA[iata]]?.city?.split(/[,(/]/)[0].trim() || iata)

export const countryOfIata = iata => AIRPORTS[IATA[iata]]?.country || iata

/** 'Kota Kinabalu, Malaysia'; the country alone where there is no city, the code where there is neither. */
export function placeOfIata(iata) {
  const a = AIRPORTS[IATA[iata]]
  // the duty window names Narita by its town, the rest of the app says Tokyo
  const city = iata === 'NRT' ? 'Narita' : CITY[iata] ?? a?.city?.split(/[,(/]/)[0].trim()
  return [city, a?.country].filter(Boolean).join(', ') || iata
}

export function zoneOfIata(iata) {
  const code = String(iata || '').toUpperCase()
  const icao = IATA[code]
  return (icao && AIRPORTS[icao]?.tz) || EXTRA_ZONES[code] || null
}

// One formatter per zone: building one is slow, and the month table asks for hundreds of times at once.
const formatters = {}
const formatterOf = tz => (formatters[tz] ??= new Intl.DateTimeFormat('en-GB', {
  timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}))

function offsetMinutes(ms, tz) {
  const parts = Object.fromEntries(formatterOf(tz).formatToParts(new Date(ms)).map(p => [p.type, p.value]))
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute)
  return Math.round((asUtc - Math.floor(ms / 60000) * 60000) / 60000)
}

/** Wall-clock 'YYYY-MM-DD' + 'HH:MM' in zone tz -> UTC ms (null if tz unknown). */
export function localToMs(dateIso, hhmm, tz) {
  if (!tz) return null
  const [y, m, d] = dateIso.split('-').map(Number)
  const [hh, mm] = hhmm.split(':').map(Number)
  const guess = Date.UTC(y, m - 1, d, hh, mm)
  let ms = guess - offsetMinutes(guess, tz) * 60000
  ms = guess - offsetMinutes(ms, tz) * 60000 // second pass settles a DST edge
  return ms
}

/** UTC ms -> { date: 'YYYY-MM-DD', time: 'HH:MM' } on the wall clock of zone tz. */
export function msToLocal(ms, tz) {
  const off = tz ? offsetMinutes(ms, tz) : 0
  const d = new Date(ms + off * 60000)
  return { date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` }
}

export const isoOf = ms => new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z')
export const dateOfMs = ms => new Date(ms).toISOString().slice(0, 10)
export const addDays = (dateIso, n) => dateOfMs(Date.parse(`${dateIso}T00:00:00Z`) + n * 86400000)

const MONTHS = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 }
/** '03-Dec' + a year -> '2026-12-03' (the year is the roster's own; Jan after Dec rolls forward). */
export function dayMonToIso(text, year) {
  const m = /^(\d{1,2})-([A-Za-z]{3})/.exec(text.trim())
  if (!m) return null
  const mon = MONTHS[m[2].toUpperCase()]
  return mon ? `${year}-${pad(mon)}-${pad(+m[1])}` : null
}

/** 'HH:MM' -> minutes, or null. */
export function hmToMin(s) {
  const m = /^(\d{1,3}):(\d{2})$/.exec(String(s || '').trim())
  return m ? +m[1] * 60 + +m[2] : null
}
export const minToHm = n => (Number.isFinite(n) ? `${pad(Math.floor(n / 60))}:${pad(n % 60)}` : null)
