// Parts both Batik "Personal Crew Schedule Report" layouts share: the header, the printed
// statistics, the hotel list, crew lines and the "which instant is this wall-clock time" chain.
import { zoneOfIata, localToMs, msToLocal, isoOf, addDays, hmToMin } from './rosterTime.js'
import { globalY } from './rosterItems.js'

const pad = n => String(n).padStart(2, '0')
/** An extra (statistics, hotels) that cannot be read must not stop the roster. */
export const safe = (read, fallback) => { try { return read() } catch { return fallback } }

export const dmyToIso = s => { const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(s); return m ? `${m[3]}-${m[2]}-${m[1]}` : null }

/** "5218 AMIR RASHID BIN ABDUL RAHMAN KUL-CPT-M738" -> person. Also reads the period line. */
export function readHeader(rows) {
  let person = null
  let period = null
  let generated = null
  for (const row of rows) {
    for (const c of row.cells) {
      const h = /^(\d+) (.+) ([A-Z]{3}(?:\/[A-Z]{3})*)-([A-Z]+)-([A-Z0-9]+)$/.exec(c.str)
      if (h && !person) person = { staffNo: h[1], name: h[2], base: h[3].split('/')[0], bases: h[3].split('/'), rank: h[4], aircraft: h[5] }
      const p = /^(\d\d\/\d\d\/\d{4}) - (\d\d\/\d\d\/\d{4})/.exec(c.str)
      if (p && !period) period = { from: dmyToIso(p[1]), to: dmyToIso(p[2]) }
      const g = /^Generated on (.+)$/.exec(c.str)
      if (g && !generated) generated = g[1]
    }
  }
  return { person, period, generated }
}

const STAT_LABELS = [
  ['Block Hours', 'blockMin'], ['Duty Hours', 'dutyMin'], ['Time Away From Base', 'awayMin'],
  ['Out Of Base Hours', 'outOfBaseMin'], ['Off Days', 'off'], ['StandBy Days', 'standby'],
  ['Flight Days', 'flightDays'], ['Training Days', 'training'], ['Landings', 'landings'],
]
/** The "Total Hours and Statistics" block: a row of labels, the next row the values under them. */
export function readStats(rows) {
  const at = rows.findIndex(r => r.cells.some(c => c.str === 'Total Hours and Statistics'))
  if (at < 0) return {}
  const labels = rows[at + 1]?.cells ?? []
  const values = rows[at + 2]?.cells ?? []
  const out = {}
  for (const [text, key] of STAT_LABELS) {
    const l = labels.find(c => c.str === text)
    if (!l) continue
    const v = values.filter(c => /^\d+(:\d\d)?$/.test(c.str)).sort((a, b) => Math.abs(a.x - l.x) - Math.abs(b.x - l.x))[0]
    if (!v || Math.abs(v.x - l.x) > 12) continue
    out[key] = v.str.includes(':') ? hmToMin(v.str) : +v.str
  }
  return out
}

/** Hotel Information: each hotel is a station-code row with its phone and dates, centred on its address lines. */
export function readHotels(rows) {
  const start = rows.findIndex(r => r.cells.some(c => c.str === 'Hotel Information'))
  if (start < 0) return []
  let end = rows.findIndex((r, i) => i > start && r.cells.some(c => /^(Memos|Pax Transfer Information)$/.test(c.str)))
  if (end < 0) end = rows.length
  const body = rows.slice(start + 1, end).filter(r => r.y < 525 && !r.cells.some(c => c.str === 'Port'))
  const stations = []
  const lines = []
  const dates = []
  for (const r of body) {
    const y = globalY(r)
    for (const c of r.cells) {
      if (c.x < 35 && /^[A-Z]{3}$/.test(c.str)) stations.push({ port: c.str, y, dates: [], lines: [] })
      else if (c.x >= 415 && c.x < 600) lines.push({ y, text: c.str })
      else if (c.x >= 615 && /^\d\d\/\d\d\/\d{4}$/.test(c.str)) dates.push({ y, iso: dmyToIso(c.str) })
    }
  }
  const nearest = y => stations.reduce((b, s) => (Math.abs(s.y - y) < Math.abs(b.y - y) ? s : b), stations[0])
  if (!stations.length) return []
  for (const l of lines) nearest(l.y).lines.push(l)
  for (const d of dates) nearest(d.y).dates.push(d.iso)
  return stations.map(s => {
    const top = s.lines.sort((a, b) => b.y - a.y)[0]
    const iso = s.dates.filter(Boolean).sort()
    return { port: s.port, name: top?.text ?? null, from: iso[0] ?? null, to: iso.length > 1 ? iso[iso.length - 1] : null }
  })
}

const ROLE = /^([A-Z]{2,4})(?: - (PIC|DHC))? - (\d+) - (.+)$/
/** "CPT - PIC - 5218 - AMIR RASHID" -> { rank, pic, dhc, id, name } or null. */
export function parseCrewEntry(text) {
  const m = ROLE.exec(text.replace(/\s+/g, ' ').trim())
  return m ? { rank: m[1], pic: m[2] === 'PIC', dhc: m[2] === 'DHC', id: m[3], name: m[4] } : null
}

/** A wall-clock time at an airport, always no earlier than the previous instant. */
export function chainTimes(startDate, events, fallbackTz, issues) {
  let prev = null
  const out = []
  for (const ev of events) {
    let tz = zoneOfIata(ev.iata)
    if (!tz) {
      tz = fallbackTz
      issues.push({ raw: ev.iata || '?', reason: `Airport ${ev.iata || '?'} has no time zone: base time zone used` })
    }
    let date = prev === null ? startDate : msToLocal(prev, tz).date
    let ms = localToMs(date, ev.time, tz)
    for (let guard = 0; prev !== null && ms < prev && guard < 3; guard++) {
      date = addDays(date, 1)
      ms = localToMs(date, ev.time, tz)
    }
    prev = ms
    out.push({ ms, iso: isoOf(ms), local: { date, time: ev.time }, tz })
  }
  return out
}

export const KIND_OF_CODE = (code) => {
  if (/^(OFF|OBDO|SOFF)$/.test(code)) return 'off' // OBDO: day off away from base; SOFF: substituted day off (AirAsia)
  if (/^(LVE|AL)$/.test(code)) return 'leave'
  if (/^(RO|ROFF)$/.test(code)) return 'ro'
  if (/^AWOL$/.test(code)) return 'awol'
  if (/^((SBY|SBD|SBK)\d?|KU\d+C?)$/.test(code)) return 'standby' // KU..: AirAsia home standby
  if (/^(SIM|CRM|TRG|TRN|GRD|GTR|LC|CBT|REC|OPC|LPC|LOFT)\d*$/.test(code)) return 'training'
  return 'other'
}

/** A day-long non-flying duty at base: local midnight to 23:59 (or the given times). */
export function wholeDay(date, baseTz, from = '00:00', to = '23:59') {
  const s = localToMs(date, from, baseTz)
  let e = localToMs(date, to, baseTz)
  if (e < s) e = localToMs(addDays(date, 1), to, baseTz)
  return { start: isoOf(s), end: isoOf(e) }
}

export const fmtMin = n => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`

/**
 * Crew entries (in reading order, each with the y of its first and last text line) -> one
 * list per flying duty. A crew list is printed centred on its duty's date row, so the split
 * that puts every list's centre closest to its date row (every duty gets at least one entry) is the right one.
 * Returns an array of entry arrays, or null when there are fewer entries than duties.
 */
export function splitCrewByCentre(entries, centres) {
  const n = entries.length
  const m = centres.length
  if (!m) return []
  if (n < m) return null
  const cost = (j, a, b) => ((entries[a].top + entries[b - 1].bottom) / 2 - centres[j]) ** 2
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(Infinity))
  const from = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0))
  dp[0][0] = 0
  for (let j = 1; j <= m; j++) {
    for (let i = j; i <= n; i++) {
      for (let a = j - 1; a < i; a++) {
        const c = dp[j - 1][a] + cost(j - 1, a, i)
        if (c < dp[j][i]) { dp[j][i] = c; from[j][i] = a }
      }
    }
  }
  const groups = []
  let i = n
  for (let j = m; j >= 1; j--) { const a = from[j][i]; groups.unshift(entries.slice(a, i).map(e => e.entry)); i = a }
  return groups
}
