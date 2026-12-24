// Firefly "CREW DAILY ROSTER" (the crew portal's print page), one row group per duty.
// Every block carries its own Z and L times, so no airport zone is needed. A block is
// found by its Z start time; the date row above it, the local rows below it and the crew
// list beside it (printed centred on the block) are attached by position.
import { groupRows } from './rosterItems.js'
import { dayMonToIso, hmToMin } from './rosterTime.js'
import { splitCrewByCentre } from './rosterBatik.js'

const Z = /^(\d\d):(\d\d)\(Z\)$/
const L = /^(\d\d):(\d\d)\(L\)$/
const REPORT = /^(\d{1,2}-[A-Za-z]{3}) (\d\d:\d\d)\((Z|L)\)$/
const DATE = /^\d{1,2}-[A-Za-z]{3}$/
const FLT = /^[A-Z0-9]{2} ?\d{1,4}$/
const ROUTE = /^[A-Z]{3}-[A-Z]{3}$/
const CREW = /^\((.+?)\)\s*(.+?)\s*\(([A-Z]{2,5})\)$/
const START = [214, 236]
const END = [241, 262]
const isIn = (c, [lo, hi]) => c.x >= lo && c.x < hi

// A height that runs on across pages. A crew list and its block sit side by side, so this only has to be close
// to one printed page's table height, to keep a list cut by a page break together.
const PRINTED = 750
const downY = row => row.y - (row.page - 1) * PRINTED

const dateTime = (ymd, hhmm) => `${ymd}T${hhmm}:00Z`

export function parseFirefly(items) {
  const rows = groupRows(items)
  const issues = []
  const blocks = []
  const markers = []
  const crewEntries = []
  let name = null
  let pendingDates = null
  let pendingDatesAt = null
  const early = []
  let cur = null
  let statsAt = -1

  rows.forEach((row, ri) => {
    if (statsAt >= 0) return
    // the page footer (address, date, "Page n of 5"); the table can reach down to about 50, so height alone is not enough
    if (row.y < 40 || (row.y < 55 && row.cells.some(c => /https?:|Page \d|^\d\d\/\d\d\/\d{4}/.test(c.str)))) return
    if (row.page === 1 && row.y > 745) {
      const n = row.cells.find(c => c.x > 400 && !/CREW DAILY ROSTER/.test(c.str))
      if (n) name = n.str
      return
    }
    if (row.cells.some(c => c.str === 'Time' && c.x > 125 && c.x < 145)) { statsAt = ri; return }

    const left = row.cells.filter(c => c.x < 462)
    const right = row.cells.filter(c => c.x >= 462)

    // Crew list (right-hand column): "(ID) NAME (RANK)", a long name wraps onto the next line.
    if (right.length) {
      const text = right.map(c => c.str).join(' ')
      const gy = downY(row)
      if (text.startsWith('(') && !/^\([A-Z]{2,5}\)$/.test(text)) crewEntries.push({ top: gy, bottom: gy, text })
      else if (crewEntries.length) { const e = crewEntries[crewEntries.length - 1]; e.text += ` ${text}`; e.bottom = gy }
    }

    const zStart = left.find(c => isIn(c, START) && Z.test(c.str))
    const zEnd = left.find(c => isIn(c, END) && Z.test(c.str))
    const marker = left.find(c => c.x < 60 && /^\d{1,2}$/.test(c.str))
    const markerDate = left.find(c => c.x >= 62 && c.x < 80 && /^\d{2}-[A-Za-z]{3}-\d{4}$/.test(c.str))
    if (marker && markerDate) markers.push({ n: +marker.str, date: markerDate.str })

    if (zStart) {
      cur = { top: pendingDatesAt ?? downY(row), bottom: downY(row), zDates: pendingDates, zStart: zStart.str, zEnd: zEnd?.str ?? null, ldates: null, ltimes: null }
      pendingDates = null
      pendingDatesAt = null
      blocks.push(cur)
    }
    const dates = left.filter(c => (isIn(c, START) || isIn(c, END)) && DATE.test(c.str))
    if (dates.length && !zStart) {
      const pair = { start: dates.find(c => isIn(c, START))?.str, end: dates.find(c => isIn(c, END))?.str }
      if (!cur || cur.ldates) { pendingDates = pair; pendingDatesAt = downY(row) }
      else cur.ldates = pair
    }
    if (!cur) return

    // rows between a block's date row and its Z start time are already that block's (at the top of a page the flight
    // number and report time come first)
    if (pendingDates) { early.push(...left); return }
    for (const c of zStart ? [...early.splice(0), ...left] : left) {
      if (!zStart || c !== zStart) {
        if (c.x >= 140 && c.x < 166 && FLT.test(c.str) && cur.zStart && !cur.flt && !cur.route && !ROUTE.test(c.str)) cur.flt = c.str
        if (c.x >= 140 && c.x < 166 && ROUTE.test(c.str)) cur.route = c.str
        if (c.x >= 100 && c.x < 141 && !cur.type && !/^Type of Duty$/.test(c.str)) cur.type = c.str
        if (c.x >= 278 && c.x < 300 && /^\d\d:\d\d$/.test(c.str)) cur.sched = c.str
        if (c.x >= 320 && c.x < 340 && /^\d\d:\d\d$/.test(c.str)) cur.fblock = c.str
        if (c.x >= 360 && c.x < 385 && /^\d\d:\d\d$/.test(c.str)) cur.ftotal = c.str
        if (c.x >= 165 && c.x < 212) {
          const m = REPORT.exec(c.str)
          if (m) cur[m[3] === 'Z' ? 'reportZ' : 'reportL'] = { date: m[1], time: m[2] }
        }
      }
    }
    const times = left.filter(c => (isIn(c, START) || isIn(c, END)) && L.test(c.str))
    if (times.length) cur.bottom = downY(row)
    if (times.length) cur.ltimes = { start: times.find(c => isIn(c, START))?.str, end: times.find(c => isIn(c, END))?.str }
  })

  // The roster's own dates fix the year: a "30-Nov" on the first day means the year before.
  const first = markers[0]?.date
  const startIso = first ? dayMonToIso(first.slice(0, 6), first.slice(7)) : null
  const baseYear = first ? +first.slice(7) : new Date().getUTCFullYear()
  const yearFor = (dm) => {
    const iso = dayMonToIso(dm, baseYear)
    if (!iso || !startIso) return iso
    return [-1, 0, 1].map(d => iso.replace(/^\d{4}/, String(baseYear + d)))
      .sort((a, b) => Math.abs(Date.parse(a) - Date.parse(startIso)) - Math.abs(Date.parse(b) - Date.parse(startIso)))[0]
  }

  // Each operating block has one crew list printed centred beside it, in the same order. A list need not start with
  // its captain, so the lists are told apart by where they sit on the page.
  const entries = []
  for (const e of crewEntries) {
    const m = CREW.exec(e.text.replace(/\s+/g, ' ').trim())
    if (!m) { issues.push({ raw: e.text, reason: 'Crew entry not understood' }); continue }
    entries.push({ top: e.top, bottom: e.bottom, entry: { id: m[1], name: m[2], rank: m[3] } })
  }
  const operating = blocks.filter(b => /^OP\b/.test(b.type || ''))
  const groups = splitCrewByCentre(entries, operating.map(b => (b.top + b.bottom) / 2))
  if (groups && entries.length) operating.forEach((b, i) => { b.crew = groups[i] })
  else if (entries.length) issues.push({ raw: `${entries.length} crew entries, ${operating.length} flights`, reason: 'Crew lists could not be matched to flights' })

  const duties = []
  const unread = [] // dates of duties seen but not read (null: the date was not read either)
  let duty = null
  const num = (hm) => hmToMin(hm) ?? 0
  const addDuty = b => {
    const type = (b.type || '').trim()
    const kind = /^OP\b/.test(type) ? 'flight' : /^DH\b/.test(type) ? 'flight' : /^STB\b/.test(type) ? 'standby'
      : /^OFF\b/.test(type) ? 'off' : /^AL\b/.test(type) ? 'leave' : 'other'
    const sd = b.zDates?.start ? yearFor(b.zDates.start) : null
    const ed = b.zDates?.end ? yearFor(b.zDates.end) : sd
    const lsd = b.ldates?.start ? yearFor(b.ldates.start) : null
    const led = b.ldates?.end ? yearFor(b.ldates.end) : lsd
    if (!sd || !b.ltimes || !lsd) {
      duty = null
      unread.push(lsd ?? sd)
      issues.push({ raw: `${type} ${b.flt || ''} ${b.route || ''}`.trim(), reason: 'Block is missing its times' })
      return
    }
    const start = dateTime(sd, b.zStart.slice(0, 5))
    const end = dateTime(ed, (b.zEnd || b.zStart).slice(0, 5))
    const reportIso = b.reportZ ? dateTime(yearFor(b.reportZ.date), b.reportZ.time) : null
    if (kind === 'other') issues.push({ raw: type, reason: `Duty type "${type}" is not known: shown as "to check"` })

    if (kind === 'off' || kind === 'leave' || kind === 'standby' || kind === 'other') {
      duty = null
      duties.push({
        date: lsd, kind, code: type, report: reportIso || start, release: end,
        reportLocal: b.ltimes.start?.slice(0, 5) ?? null, sectors: [], crew: b.crew ?? [],
      })
      return
    }
    const [from, to] = (b.route || '-').split('-')
    const sector = {
      flt: (b.flt || '').replace(' ', ''), from: from || null, to: to || null,
      dep: start, arr: end,
      depLocal: { date: lsd, time: b.ltimes.start?.slice(0, 5) },
      arrLocal: { date: led, time: b.ltimes.end?.slice(0, 5) },
      ac: null, dh: /^DH\b/.test(type),
      block: b.fblock ? num(b.fblock) : null, crew: b.crew ?? [],
    }
    if (!b.route) issues.push({ raw: b.flt || type, reason: 'Sector has no route' })
    if (b.reportZ || !duty) {
      duty = {
        date: b.reportL ? yearFor(b.reportL.date) : lsd, kind: 'flight', code: sector.flt, label: type,
        report: reportIso || start, reportLocal: b.reportL?.time ?? sector.depLocal.time, release: end,
        sectors: [], crew: [], printedFlight: null,
      }
      duties.push(duty)
    }
    duty.sectors.push(sector)
    if (!sector.dh && duty.sectors.filter(x => !x.dh).length === 1) duty.code = sector.flt
    duty.release = end
    if (b.ftotal) duty.printedFlight = num(b.ftotal)
    for (const c of sector.crew) if (!duty.crew.some(k => k.id === c.id)) duty.crew.push(c)
  }
  for (const b of blocks) {
    try { addDuty(b) } catch {
      duty = null
      unread.push(null)
      issues.push({ raw: `${b.type || ''} ${b.flt || ''}`.trim(), reason: 'This duty could not be read' })
    }
  }

  // printed statistics
  const printed = {}
  if (statsAt >= 0) {
    for (const row of rows.slice(statsAt)) {
      const label = row.cells.find(c => c.x < 100)?.str
      const val = row.cells.find(c => c.x >= 125 && c.x < 150)?.str
      if (!label || !val) continue
      if (label === 'FT') printed.flightMin = hmToMin(val)
      else if (label === 'DP') printed.dutyMin = hmToMin(val)
      else if (label === 'Flight Duties') printed.flightDuties = +val
      else if (label === 'OFF') printed.off = +val
      else if (label === 'Leaves') printed.leave = +val
      else if (label === 'Stand By') printed.standby = +val
    }
  }

  const ranks = duties.flatMap(d => /\((ICC|FSS|CAPT|FO)\)/.exec(`${d.code} ${d.label ?? ''}`)?.[1] ?? [])
  const rank = ranks.sort((a, b) => ranks.filter(r => r === b).length - ranks.filter(r => r === a).length)[0] ?? null
  const bases = duties.filter(d => d.sectors[0]).map(d => d.sectors[0].from)
  const base = bases.sort((a, b) => bases.filter(x => x === b).length - bases.filter(x => x === a).length)[0] ?? null

  const dates = markers.map(m => dayMonToIso(m.date.slice(0, 6), m.date.slice(7)))
  return {
    format: 'firefly', airline: 'FY',
    person: { staffNo: null, name, rank, base },
    period: { from: dates[0] ?? null, to: dates[dates.length - 1] ?? null },
    month: dates[0] ? dates[0].slice(0, 7) : null,
    days: markers.map((m, i) => ({ date: dates[i], n: m.n })),
    duties, hotels: [], printed, issues, unread,
  }
}
