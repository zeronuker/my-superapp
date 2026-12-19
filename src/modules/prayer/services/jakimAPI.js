// JAKIM's own published prayer times for Malaysia (e-Solat), by zone.
// The year table is kept on the device, so Malaysia stays exact offline too.
//   zone:  api.waktusolat.app/zones/{lat}/{lng}   (community service; KL -> WLY01)
//   times: e-solat.gov.my takwimsolat, period=year (CORS open, no key)
import { zonedDate, fmtClock, dayInZone } from './zonedTime'
import { getLocationInfo, saveLocationInfo } from './cache'

const TZ = 'Asia/Kuala_Lumpur'
const TABLE_KEY = 'prayer-jakim-v1'
const MS_DAY = 86_400_000

// Only places inside this box are ever sent to the zone service (also covers Singapore,
// Brunei and nearby Indonesia, which the service simply answers "no zone" for).
export const inMalaysia = (lat, lng) => lat >= 0.8 && lat <= 7.5 && lng >= 99.5 && lng <= 119.5

// The official tables are Shafi'i Asr only, and only used for Auto / JAKIM.
export const useJakim = (lat, lng, method, madhab) =>
  (method === 'auto' || method === 'jakim') && madhab !== 'hanafi' && inMalaysia(lat, lng)

// First 3 letters of the month, Malay (as e-Solat sends: "Mac", "Mei", "Ogos", "Okt", "Dis") or English
const MONTHS = { Jan: 1, Feb: 2, Mac: 3, Mar: 3, Apr: 4, Mei: 5, May: 5, Jun: 6, Jul: 7, Ogo: 8, Aug: 8, Sep: 9, Okt: 10, Oct: 10, Nov: 11, Dis: 12, Dec: 12 }

// "19-Dis-2026" -> "2026-12-19"
export function isoDay(s) {
  const [d, m, y] = s.split('-')
  const mm = MONTHS[m.slice(0, 3)]
  if (!mm) throw new Error(`JAKIM date: ${s}`)
  return `${y}-${String(mm).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

// e-Solat rows -> { 'YYYY-MM-DD': { imsak, fajr, syuruk, dhuhr, asr, maghrib, isha } } ("HH:MM")
export function parseTable(json) {
  const days = {}
  for (const r of json.prayerTime ?? []) {
    try {   // one odd row must not void the whole year
      const t = {}
      for (const k of ['imsak', 'fajr', 'syuruk', 'dhuhr', 'asr', 'maghrib', 'isha']) t[k] = r[k].slice(0, 5)
      days[isoDay(r.date)] = t
    } catch { /* skip the row */ }
  }
  return days
}

// One day's row -> the same shape the Aladhan and local calculators return.
export function buildTimes(row, ymd, zone, timeFormat) {
  const clock = (s) => { const [h, m] = s.split(':').map(Number); return fmtClock(h, m, timeFormat) }
  const at = (s) => zonedDate(ymd, s, TZ)
  const [y, m, d] = ymd.split('-').map(Number)
  return {
    Imsak: clock(row.imsak), Fajr: clock(row.fajr), Sunrise: clock(row.syuruk),
    Dhuhr: clock(row.dhuhr), Asr: clock(row.asr), Maghrib: clock(row.maghrib), Isha: clock(row.isha),
    imsakDate: at(row.imsak), fajrDate: at(row.fajr), sunriseDate: at(row.syuruk),
    dhuhrDate: at(row.dhuhr), asrDate: at(row.asr), maghribDate: at(row.maghrib), ishaDate: at(row.isha),
    source: 'jakim',
    date: new Date(y, m - 1, d).toDateString(),
    methodId: 17,
    timeZone: TZ,
    zone,
  }
}

function readTables() {
  try { return JSON.parse(localStorage.getItem(TABLE_KEY) ?? '{}') } catch { return {} }
}
function writeTable(zone, days) {
  const all = readTables()
  all[zone] = { days, savedAt: Date.now() }
  try { localStorage.setItem(TABLE_KEY, JSON.stringify(all)) } catch { /* storage full */ }
}

// Zone of a place, or null. Remembered per place: a real answer for good, "no zone" too.
// A network failure is not remembered, so the next call tries again.
async function zoneFor(lat, lng) {
  const known = getLocationInfo(lat, lng).jakimZone
  if (known !== undefined) return known || null
  if (!navigator.onLine) return null
  const res = await fetch(`https://api.waktusolat.app/zones/${lat}/${lng}`, { signal: AbortSignal.timeout(8_000) })
  const body = await res.json().catch(() => ({}))
  if (res.ok && body.zone) { saveLocationInfo(lat, lng, { jakimZone: body.zone }); return body.zone }
  if (/no zone/i.test(body.error ?? '')) { saveLocationInfo(lat, lng, { jakimZone: '' }); return null }
  throw new Error(`zone lookup ${res.status}`)
}

async function fetchTable(zone) {
  const url = `https://www.e-solat.gov.my/index.php?r=esolatApi/takwimsolat&period=year&zone=${zone}`
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  if (!res.ok) throw new Error(`e-Solat ${res.status}`)
  const days = parseTable(await res.json())
  if (!Object.keys(days).length) throw new Error('e-Solat: empty table')
  writeTable(zone, days)
  return days
}

// Day from the saved table, no network. null when the place, zone or day is not saved.
export function jakimFromTable(lat, lng, date, timeFormat) {
  const zone = getLocationInfo(lat, lng).jakimZone
  if (!zone) return null
  const ymd = dayInZone(date, TZ)
  const row = readTables()[zone]?.days?.[ymd]
  return row ? buildTimes(row, ymd, zone, timeFormat) : null
}

/**
 * Official JAKIM times for this place and day, or null (not in a zone, offline with
 * nothing saved, service down). Never throws: the caller falls back to the calculation.
 */
export async function getJakim(lat, lng, date, timeFormat) {
  try {
    const saved = jakimFromTable(lat, lng, date, timeFormat)
    if (saved || !navigator.onLine) return saved
    const zone = await zoneFor(lat, lng)
    if (!zone) return null
    const ymd = dayInZone(date, TZ)
    const have = readTables()[zone]
    // a table without this day (new year not published yet) is re-asked at most once a day
    if (!have || (!have.days[ymd] && Date.now() - have.savedAt > MS_DAY)) await fetchTable(zone)
    return jakimFromTable(lat, lng, date, timeFormat)
  } catch {
    return null
  }
}
