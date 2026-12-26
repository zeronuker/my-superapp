// Entry point for roster PDFs: say which airline layout the text is, parse it, and check the
// result against the figures the roster prints about itself. Nothing is dropped silently:
// anything not understood or not adding up goes into `issues` for the import sheet.
import { pdfToItems } from './pdfText.js'
import { periodDates, dayCell } from './rosterCompare.js'
import { wholeDay } from './rosterBatik.js'
import { zoneOfIata } from './rosterTime.js'
import { parseFirefly } from './rosterFirefly.js'
import { parseBatikList } from './rosterBatikList.js'
import { parseBatikGrid } from './rosterBatikGrid.js'

/** Bump when a parser changes: stored rosters are then read again from their saved PDF. */
export const PARSER_VERSION = 8

/** 'firefly' | 'batik-grid' | 'batik-list' | null, from the page's own header text. */
export function detectRosterFormat(items) {
  const text = items.map(i => i.str).join(' ')
  if (/CREW DAILY ROSTER/.test(text)) return 'firefly'
  if (/Personal Crew Schedule Report/.test(text)) {
    return items.filter(i => /^\d\d\/\d\d$/.test(i.str.trim())).length >= 28 ? 'batik-grid' : 'batik-list'
  }
  return null
}

const flown = d => d.sectors.filter(s => !s.dh)
const mins = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 60000)

/** Compare what was read with the roster's printed totals and basic sanity; returns extra issues. */
export function checkRoster(r) {
  const out = []
  const warn = reason => out.push({ raw: '', reason, level: 'warn' })
  // the printed totals count only the roster's own period (a flight that lands after it is left out)
  const inPeriod = s => !r.period?.to || (s.depLocal.date >= r.period.from && s.depLocal.date <= r.period.to)
  const sectors = r.duties.flatMap(flown).filter(inPeriod)
  for (const d of r.duties) {
    for (const s of d.sectors) {
      const m = mins(s.dep, s.arr)
      if (!(m > 0 && m < 20 * 60)) out.push({ raw: `${d.date} ${s.flt} ${s.from}-${s.to}`, reason: `Sector time looks wrong (${m} min)` })
    }
    if (d.sectors.length && !(mins(d.report, d.release) > 0)) out.push({ raw: d.date, reason: 'Report time is not before release' })
  }
  const p = r.printed || {}
  if (r.format === 'firefly') {
    const ft = sectors.reduce((n, s) => n + (s.block ?? 0), 0)
    if (p.flightMin != null && ft !== p.flightMin) warn(`Flight time read ${ft} min, printed ${p.flightMin} min`)
    const count = k => r.duties.filter(d => d.kind === k).length
    if (p.flightDuties != null && count('flight') !== p.flightDuties) warn(`Flight duties read ${count('flight')}, printed ${p.flightDuties}`)
    if (p.off != null && count('off') !== p.off) warn(`Days off read ${count('off')}, printed ${p.off}`)
    if (p.leave != null && count('leave') !== p.leave) warn(`Leave days read ${count('leave')}, printed ${p.leave}`)
    if (p.standby != null && count('standby') !== p.standby) warn(`Standby days read ${count('standby')}, printed ${p.standby}`)
  } else {
    const block = sectors.reduce((n, s) => n + mins(s.dep, s.arr), 0)
    if (p.blockMin != null && block !== p.blockMin) warn(`Block time read ${block} min, printed ${p.blockMin} min`)
    if (p.landings != null && sectors.length !== p.landings) warn(`Landings read ${sectors.length}, printed ${p.landings}`)
  }
  return out
}

/**
 * A duty a parser saw but could not read must never leave its day looking free. `unread` holds its dates; null = the date
 * itself was not read, so every day of the period with nothing on it is suspect (only Firefly, which prints every day).
 */
function keepUnread(r, unread) {
  const tz = zoneOfIata(r.person?.base) ?? 'Asia/Kuala_Lumpur'
  const dates = new Set(unread.filter(Boolean))
  if (unread.includes(null)) for (const d of periodDates(r)) if (dayCell(r, d).kind === 'none') dates.add(d)
  for (const date of dates) {
    if (dayCell(r, date).busy) continue
    const span = wholeDay(date, tz)
    r.duties.push({ date, kind: 'other', code: 'UNREAD', label: null, report: span.start, release: span.end, sectors: [], crew: [], flags: '' })
  }
  r.duties.sort((a, b) => a.report.localeCompare(b.report))
}

const NOT_READ = 'This roster could not be read. Nothing was saved and your other rosters are unchanged. Please send the PDF so it can be fixed.'

/** items from pdfToItems -> a roster, or { error } when it cannot be read. */
export function parseRoster(items) {
  const format = detectRosterFormat(items)
  if (!format) return { error: 'This PDF is not a roster layout the app knows yet (Batik Air, AirAsia and Firefly are supported).' }
  try {
    const r = format === 'firefly' ? parseFirefly(items) : format === 'batik-grid' ? parseBatikGrid(items) : parseBatikList(items)
    // without its dates and duties there is nothing to file it under
    if (!r.month || !periodDates(r).length) return { error: NOT_READ }
    const checks = checkRoster(r)
    const unread = r.unread ?? []
    // Firefly's own count says a duty is missing although every block seemed to be read
    const count = k => r.duties.filter(d => d.kind === k).length
    const short = r.format === 'firefly' && [['flight', 'flightDuties'], ['standby', 'standby'], ['off', 'off'], ['leave', 'leave']].some(([k, p]) => count(k) < r.printed?.[p])
    keepUnread(r, short ? [...unread, null] : unread)
    delete r.unread
    if (!r.duties.length) return { error: NOT_READ }
    r.issues = [...r.issues, ...checks]
    return r
  } catch (e) {
    return { error: `${NOT_READ} (${e.message})` }
  }
}

/** A PDF file's bytes -> a roster (reads the text on the device; nothing is uploaded). */
export async function readRosterPdf(buffer) {
  return parseRoster(await pdfToItems(buffer))
}
