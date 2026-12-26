// Batik "Personal Crew Schedule Report", CALENDAR GRID layout: 31 day columns. Reading a
// column top to bottom gives its tokens: the duty code (or a report time, or "↓" when the
// flight from the day before is still going), then for each flight its number, departure
// time, the two airports, the arrival time and aircraft type, and last the debrief time.
// A night flight prints "→" where its arrival would be and the arrival sits in the next
// column. Crew comes from the "Other Crew" table below, matched by flight and UTC date.
//
// AirAsia prints the same report, with these differences (all handled when the page says AIR ASIA):
// flight numbers without letters (shown as AK), "A"/"E" (actual / estimated) before a time, "Delay hh:mm" lines,
// a second duty or a REST / SRST code under a duty in one column, and crew listed by pairing (A0188 = flight 188).
import { groupRows, globalY } from './rosterItems.js'
import { zoneOfIata, dateOfMs } from './rosterTime.js'
import { readHeader, readStats, readHotels, safe, parseCrewEntry, chainTimes, KIND_OF_CODE, wholeDay, dmyToIso } from './rosterBatik.js'

const TIME = /^\d\d:\d\d$/
const FLIGHT = /^[A-Z]{2}\d{1,4}[A-Z]?$/
const REST_CODE = /^S?REST$|^SRST$/
const AIRPORT = /^\*?[A-Z]{3}$/
const TYPE = /^\[[A-Z0-9]+\]$/
const INDICATOR = /^[A-Za-z](,[A-Za-z])*$/
const code3 = s => s.replace('*', '')
const star = s => s.startsWith('*')

export function parseBatikGrid(items) {
  const rows = groupRows(items)
  const issues = []
  const unread = [] // dates of duties seen but not read
  const ak = items.some(i => /AIR ?ASIA/.test(i.str))
  const airline = ak ? 'AK' : 'OD'
  const restDates = [] // days the roster itself prints as rest
  const { person, period, generated } = readHeader(rows)
  const baseTz = zoneOfIata(person?.base) ?? 'Asia/Kuala_Lumpur'
  const year = +(period?.from ?? '2026').slice(0, 4)

  // day columns from the dd/mm header row
  const headIdx = rows.findIndex(r => r.cells.filter(c => /^\d\d\/\d\d$/.test(c.str)).length >= 28)
  if (headIdx < 0) return { format: 'batik-grid', airline, person, period, days: [], duties: [], hotels: [], printed: {}, issues: [{ raw: '', reason: 'Day columns not found' }] }
  const cols = rows[headIdx].cells.filter(c => /^\d\d\/\d\d$/.test(c.str)).map(c => {
    const [d, m] = c.str.split('/').map(Number)
    let y = year
    if (period?.from && m < +period.from.slice(5, 7)) y += 1 // a January column in a December roster
    return { cx: c.x + c.w / 2, date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, tokens: [], flags: [] }
  })
  const statsIdx = rows.findIndex(r => r.cells.some(c => c.str === 'Total Hours and Statistics'))
  const gridRows = rows.slice(headIdx + 2, statsIdx < 0 ? rows.length : statsIdx)
  for (const r of gridRows) {
    for (const c of r.cells) {
      const cx = c.x + c.w / 2
      const col = cols.reduce((b, k) => (Math.abs(k.cx - cx) < Math.abs(b.cx - cx) ? k : b), cols[0])
      if (Math.abs(col.cx - cx) > 14) continue
      if (INDICATOR.test(c.str) && c.str.length <= 5 && !/^(OFF|RO)$/.test(c.str) && !TIME.test(c.str) && !AIRPORT.test(c.str)) col.flags.push(c.str)
      else col.tokens.push({ s: c.str, y: r.y })
    }
  }

  // AirAsia's columns in the Batik shape: no delay lines, plain times, flight numbers with AK
  if (ak) {
    for (const col of cols) {
      const t = col.tokens.filter((k, i) => !/^Delay/.test(k.s) && !/^Delay/.test(col.tokens[i - 1]?.s ?? ''))
      for (const k of t) k.s = k.s.replace(/^[AE](?=\d\d:\d\d$)/, '')
      t.forEach((k, i) => { if (/^\d{1,4}[A-Z]?$/.test(k.s) && TIME.test(t[i + 1]?.s ?? '')) k.s = `AK${k.s}` })
      col.tokens = t
    }
  }

  // other crew: one table row per flight (date is the UTC date), crew text centred on it
  const crewHead = rows.findIndex(r => r.cells.some(c => c.str === 'Other Crew'))
  const hotelHead = rows.findIndex(r => r.cells.some(c => c.str === 'Hotel Information'))
  const crewRows = crewHead < 0 ? [] : rows.slice(crewHead + 1, hotelHead < 0 ? rows.length : hotelHead)
    .filter(r => r.y < 520 && !r.cells.some(c => c.str === 'Details' || c.str === 'Date'))
  const crewEnd = ak ? crewRows.findIndex(r => r.cells.some(c => /^(Training Details|Memos|Descriptions)$/.test(c.str))) : -1
  if (crewEnd >= 0) crewRows.length = crewEnd
  const tableRows = []
  const crewLines = []
  for (const r of crewRows) {
    const d = r.cells.find(c => c.x < 40 && /^\d\d\/\d\d\/\d{4}$/.test(c.str))
    const f = r.cells.find(c => c.x >= 90 && c.x < 110 && (ak || FLIGHT.test(c.str)))
    // AirAsia lists a pairing; its ground duties (KLC2, S2A) are kept so their names do not join a flight's
    const pairing = ak && f ? /^A0*(\d+)[A-Z]?$/.exec(f.str)?.[1] : null
    if (d && f) tableRows.push({ y: globalY(r), date: dmyToIso(d.str), flt: ak ? pairing && `AK${pairing}` : f.str, lines: [] })
    for (const c of r.cells) if (c.x >= 165 && c.x < 180 && c.str !== 'Details') crewLines.push({ y: globalY(r), text: c.str })
  }
  for (const l of crewLines) {
    if (!tableRows.length) break
    tableRows.reduce((b, t) => (Math.abs(t.y - l.y) < Math.abs(b.y - l.y) ? t : b), tableRows[0]).lines.push(l)
  }
  for (const t of tableRows) {
    t.crew = t.lines.sort((a, b) => b.y - a.y).map(l => l.text).join(' ').split(' | ').map(parseCrewEntry).filter(Boolean)
  }

  // tokens -> duties
  const isTime = t => t && TIME.test(t.s)
  const duties = []
  const open = [] // flights whose arrival is in the next column
  let openStandby = null
  // the flights and debrief of one column, from token i, added to duty d
  const readFlights = (d, t, i, col) => {
    let cur = d.sectors[d.sectors.length - 1] ?? null
    let carries = false
    while (i < t.length) {
      const k = t[i]
      if (FLIGHT.test(k.s)) {
        cur = { flt: k.s, from: null, to: null, depT: null, arrT: null, ac: null, dh: false }
        d.sectors.push(cur)
        if (isTime(t[i + 1]) && t[i + 2] && AIRPORT.test(t[i + 2].s)) { cur.depT = t[i + 1].s; cur.from = code3(t[i + 2].s); cur.dh ||= star(t[i + 2].s); i += 3 } else { i++; continue }
        if (t[i]?.s === '→') { cur.open = true; carries = true; i++ } else if (t[i] && AIRPORT.test(t[i].s) && isTime(t[i + 1])) { cur.to = code3(t[i].s); cur.dh ||= star(t[i].s); cur.arrT = t[i + 1].s; i += 2 }
        continue
      }
      if (TYPE.test(k.s)) { if (cur) cur.ac = k.s.slice(1, -1); i++; continue }
      if (k.s === '→') { carries = true; i++; continue } // landed, and the duty goes on in the next column
      // the debrief ends the duty; AirAsia can print another duty or a code under it
      if (isTime(k) && (ak || i === t.length - 1)) { d.debrief = k.s; i++; break }
      issues.push({ raw: `${col.date} ${k.s}`, reason: 'Unexpected text in a day column' })
      i++
    }
    if (carries) open.push(d)
    return i
  }
  const readColumn = (col, t = col.tokens) => {
    if (!t.length) return // nothing printed: a rest day with no duty
    const first = t[0].s
    const flags = col.flags.join(',')
    if (first === '↓') {
      // the next day of a duty that runs past midnight (or a night standby)
      if (openStandby && (t.length === 2 || ak) && isTime(t[1])) { openStandby.endTime = t[1].s; openStandby = null; return readColumn(col, t.slice(2)) }
      const d = open.pop()
      if (!d) { unread.push(col.date); issues.push({ raw: col.date, reason: 'Continuation with nothing to continue' }); return }
      const s = d.sectors[d.sectors.length - 1]
      let i = 1
      if (s?.open) { // a flight in the air over midnight: its arrival comes first
        const [a, at] = t.slice(1)
        if (!a || !AIRPORT.test(a.s) || !isTime(at)) { unread.push(d.date, col.date); issues.push({ raw: `${col.date} ${t.slice(1).map(x => x.s).join(' ')}`, reason: 'Arrival of a night flight not understood' }); return }
        s.to = code3(a.s); s.dh ||= star(a.s); s.arrT = at.s; s.open = false
        i = 3
      }
      const next = readFlights(d, t, i, col) // then any more flights of the same duty, and the debrief
      return readColumn(col, t.slice(next))
    }
    if (isTime({ s: first })) {
      const d = { date: col.date, flags, report: first, sectors: [], debrief: null }
      // a start time over a code and no flight at all: a ground duty (SIM, ...)
      if (t.length > 2 && !isTime(t[1]) && !t.some(k => FLIGHT.test(k.s))) {
        const times = t.slice(2).filter(isTime).map(x => x.s)
        duties.push({ date: col.date, flags, code: t[1].s, times: [first, times[times.length - 1] ?? first] })
        return
      }
      const next = readFlights(d, t, 1, col)
      duties.push(d)
      return readColumn(col, t.slice(next))
    }
    if (ak && REST_CODE.test(first)) { restDates.push(col.date); return readColumn(col, t.slice(1)) }
    // a code day: OFF, RO, AWOL, SBY1, SBD1, CRM, ...
    const times = t.slice(1).filter(isTime).map(x => x.s)
    const d = { date: col.date, flags, code: first, times }
    duties.push(d)
    if (KIND_OF_CODE(first) === 'standby' && times.length === 1) openStandby = d
  }
  // one bad day must not take the month with it
  for (const col of cols) {
    try { readColumn(col) } catch { unread.push(col.date); issues.push({ raw: col.date, reason: 'This day could not be read' }) }
  }

  // crew -> sectors, by flight and UTC date
  const unmatched = new Set(tableRows)
  const findCrew = (flt, depDate) => {
    const cands = [...unmatched].filter(t => t.flt && t.flt === flt)
    cands.sort((a, b) => Math.abs(Date.parse(a.date) - Date.parse(depDate)) - Math.abs(Date.parse(b.date) - Date.parse(depDate)))
    const hit = cands[0]
    if (hit && Math.abs(Date.parse(hit.date) - Date.parse(depDate)) <= 86400000) { unmatched.delete(hit); return hit.crew }
    return null
  }

  const out = []
  const addDuty = d => {
    if (d.sectors && !d.sectors.length) {
      // a start time with no flight number (a ground duty, or text not read): keep the day busy and say so
      issues.push({ raw: `${d.date} ${d.report}${d.debrief ? `-${d.debrief}` : ''}`, reason: 'A duty with no flight number: shown as "to check"' })
      const span = d.debrief ? wholeDay(d.date, baseTz, d.report, d.debrief) : wholeDay(d.date, baseTz)
      out.push({ date: d.date, kind: 'other', code: 'DUTY', label: null, report: span.start, release: span.end, sectors: [], crew: [], flags: d.flags })
      return
    }
    if (d.sectors) {
      const lastAc = [...d.sectors].reverse().find(x => x.ac)?.ac
      for (const x of d.sectors) if (!x.ac) x.ac = lastAc ?? null
      if (d.sectors.some(s => !s.from || !s.to || !s.depT || !s.arrT) || !d.debrief) {
        unread.push(d.date)
        issues.push({ raw: `${d.date} ${d.sectors.map(s => s.flt).join(' ')}`, reason: 'Flying duty is missing airports or times' })
        return
      }
      const evs = [{ iata: d.sectors[0].from, time: d.report }]
      for (const s of d.sectors) { evs.push({ iata: s.from, time: s.depT }); evs.push({ iata: s.to, time: s.arrT }) }
      evs.push({ iata: d.sectors[d.sectors.length - 1].to, time: d.debrief })
      const tt = chainTimes(d.date, evs, baseTz, issues)
      const sectors = d.sectors.map((s, i) => ({
        flt: s.flt, from: s.from, to: s.to, ac: s.ac,
        dep: tt[1 + i * 2].iso, arr: tt[2 + i * 2].iso, depLocal: tt[1 + i * 2].local, arrLocal: tt[2 + i * 2].local, dh: s.dh, crew: [],
      }))
      const crewAll = []
      for (const s of sectors) {
        // two legs under one flight number are listed once: the second has the same crew
        s.crew = (ak && s !== sectors[0] ? sectors[0].crew : findCrew(s.flt, dateOfMs(Date.parse(s.dep)))) ?? sectors.find(x => x.flt === s.flt)?.crew ?? []
        if (s.crew.some(c => c.id === person?.staffNo && c.dhc)) s.dh = true
        for (const c of s.crew) if (!crewAll.some(k => k.id === c.id)) crewAll.push(c)
      }
      out.push({
        date: d.date, kind: 'flight', code: sectors[0].flt, label: null, flags: d.flags,
        report: tt[0].iso, reportLocal: tt[0].local.time, release: tt[tt.length - 1].iso, sectors, crew: crewAll,
      })
      return
    }
    const kind = KIND_OF_CODE(d.code)
    if (kind === 'other') issues.push({ raw: `${d.date} ${d.code}`, reason: `Duty code "${d.code}" is not known: shown as "to check"` })
    let span
    if (d.endTime) {
      // a night standby: its end is printed in the next column
      const e = chainTimes(d.date, [{ iata: person?.base, time: d.times[0] }, { iata: person?.base, time: d.endTime }], baseTz, issues)
      span = { start: e[0].iso, end: e[1].iso }
    } else if (d.times?.length === 2) span = wholeDay(d.date, baseTz, d.times[0], d.times[1])
    else span = wholeDay(d.date, baseTz)
    out.push({ date: d.date, kind, code: d.code, label: null, report: span.start, release: span.end, sectors: [], crew: [], flags: d.flags })
  }
  for (const d of duties) {
    try { addDuty(d) } catch { unread.push(d.date); issues.push({ raw: d.date, reason: 'This duty could not be read' }) }
  }
  // a flight home after the last day is in the crew table but not in the day columns
  for (const t of unmatched) if (t.flt && !(period?.to && t.date > period.to)) issues.push({ raw: `${t.date} ${t.flt}`, reason: 'Crew list not matched to a flight' })

  return {
    format: 'batik-grid', airline, ...(restDates.length && { restDates }),
    person: person && { staffNo: person.staffNo, name: person.name, rank: person.rank, base: person.base, aircraft: person.aircraft },
    period, month: period?.from?.slice(0, 7) ?? null, generated,
    days: cols.map(c => ({ date: c.date })), duties: out, hotels: safe(() => readHotels(rows), []), printed: safe(() => readStats(rows), {}), issues, unread,
  }
}
