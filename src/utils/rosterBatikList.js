// Batik "Personal Crew Schedule Report", LIST layout: one row per duty or flight. A
// flying duty's date row sits in the middle of its flights (flights above it, then the
// same number below it, plus the date row's own flight when the count is odd), so flights
// are tied to their date row by that symmetry. Crew lists are centred the same way but
// are matched in reading order instead (each starts with its PIC), which is exact.
import { groupRows, globalY } from './rosterItems.js'
import { zoneOfIata, localToMs, isoOf, addDays } from './rosterTime.js'
import { readHeader, readStats, readHotels, safe, parseCrewEntry, splitCrewByCentre, chainTimes, KIND_OF_CODE, wholeDay, dmyToIso } from './rosterBatik.js'

const FLIGHT = /^([A-Z]{2}\d{1,4})(?: \[([A-Z0-9]+)\])?$/
const strip = s => s.replace(/⁺./g, '').trim()
const TIME = /^\d\d:\d\d(?:⁺.)?$/
const inX = (c, lo, hi) => c.x >= lo && c.x < hi

export function parseBatikList(items) {
  const rows = groupRows(items)
  const issues = []
  const unread = [] // dates of duties seen but not read
  const { person, period, generated } = readHeader(rows)
  const baseTz = zoneOfIata(person?.base) ?? 'Asia/Kuala_Lumpur'

  const startAt = rows.findIndex(r => r.cells.some(c => c.str === 'Schedule Details'))
  const stopAt = rows.findIndex(r => r.cells.some(c => c.str === 'Total Hours and Statistics'))
  const body = rows.slice(startAt + 1, stopAt < 0 ? rows.length : stopAt)
    .filter(r => r.y < 520 && r.y > 40 && !r.cells.some(c => /^(Date|Schedule Details|Duties)$/.test(c.str) && c.x < 100))

  // each body row -> a plain record
  const recs = body.map(r => {
    const get = (lo, hi, re) => r.cells.find(c => inX(c, lo, hi) && (!re || re.test(c.str)))?.str ?? null
    const date = get(0, 40, /^\d\d\/\d\d\/\d{4} [A-Z][a-z]{2}$/)
    const code = get(84, 104)
    return {
      y: globalY(r),
      date: date ? dmyToIso(date.slice(0, 10)) : null,
      code,
      flight: code && FLIGHT.exec(code) ? FLIGHT.exec(code) : null,
      detail: get(170, 200),
      report: get(298, 312, TIME),
      actual: get(372, 390),
      debrief: get(498, 515, TIME),
      flags: get(588, 602),
      crew: r.cells.filter(c => c.x >= 648).map(c => c.str).join(' '),
      raw: r.cells.map(c => c.str).join(' '),
    }
  })

  // 1. duties from date rows and the flights around them
  const duties = []
  let above = []
  let pending = null
  // a flight with no date row of its own: the nearest date row says which day to hold
  const orphan = rec => {
    const near = recs.filter(x => x.date).sort((a, b) => Math.abs(a.y - rec.y) - Math.abs(b.y - rec.y))[0]
    unread.push(near?.date ?? null)
    issues.push({ raw: rec.raw.slice(0, 80), reason: 'Flight not tied to a date row' })
  }
  for (const rec of recs) {
    if (rec.flight && !rec.date) {
      if (pending && pending.left > 0) { pending.duty.rows.push(rec); pending.left-- } else above.push(rec)
      continue
    }
    if (!rec.date) continue
    if (pending && pending.left > 0) { issues.push({ raw: pending.duty.date, reason: 'A flying duty is missing flights' }); pending = null }
    if (rec.flight) {
      const duty = { date: rec.date, head: rec, rows: [...above, rec], flags: rec.flags }
      pending = { duty, left: above.length }
      above = []
      duties.push(duty)
    } else if (rec.code) {
      above.forEach(orphan); above = []
      duties.push({ date: rec.date, head: rec, rows: [], flags: rec.flags })
    } else {
      // a date row with no code of its own: its flights are above and below it
      const duty = { date: rec.date, head: rec, rows: [...above], flags: rec.flags }
      pending = { duty, left: above.length }
      if (!above.length) issues.push({ raw: rec.date, reason: 'Date row with no duty' })
      above = []
      duties.push(duty)
    }
  }
  above.forEach(orphan)

  // 2. crew entries (a long name wraps onto the next line), then one list per flying duty
  const entries = []
  let cur = null
  const flush = () => {
    if (!cur) return
    const e = parseCrewEntry(cur.text)
    if (e) entries.push({ top: cur.top, bottom: cur.bottom, entry: e })
    else issues.push({ raw: cur.text, reason: 'Crew entry not understood' })
    cur = null
  }
  for (const r of recs) {
    if (!r.crew) continue
    if (/^[A-Z]{2,4}(?: - (?:PIC|DHC))? - \d+ - /.test(r.crew)) { flush(); cur = { text: r.crew, top: r.y, bottom: r.y } } else if (cur) { cur.text += ` ${r.crew}`; cur.bottom = r.y }
  }
  flush()
  const flyingDuties = duties.filter(d => d.rows.length)
  const groups = splitCrewByCentre(entries, flyingDuties.map(d => d.head.y))
  const crewMatch = !!groups
  if (!crewMatch && entries.length) issues.push({ raw: `${entries.length} crew entries, ${flyingDuties.length} flying duties`, reason: 'Crew lists could not be matched to flights' })

  // 3. build the roster's duties
  const out = []
  let fi = 0
  const addDuty = d => {
    const head = d.head
    if (!d.rows.length) {
      const code = head.code ?? 'UNREAD'
      const kind = KIND_OF_CODE(code)
      if (kind === 'other') issues.push({ raw: `${d.date} ${code}`, reason: `Duty code "${code}" is not known: shown as "to check"` })
      const station = /- ([A-Z]{3})$/.exec(head.detail || '')?.[1]
      const tz = (station && zoneOfIata(station)) || baseTz
      const act = head.actual && /^(\d\d:\d\d)(?:⁺.)? - (\d\d:\d\d)/.exec(head.actual)
      let span
      // ground duties without report / debrief times print their hours in the same column as standby
      if (act && (kind === 'standby' || (kind === 'training' && !head.report))) {
        const s = localToMs(d.date, act[1], tz)
        let e = localToMs(d.date, act[2], tz)
        if (e <= s) e = localToMs(addDays(d.date, 1), act[2], tz)
        span = { start: isoOf(s), end: isoOf(e) }
      } else if (head.report && head.debrief) {
        const t = chainTimes(d.date, [{ iata: station || person?.base, time: strip(head.report) }, { iata: station || person?.base, time: strip(head.debrief) }], baseTz, issues)
        span = { start: t[0].iso, end: t[1].iso }
      } else span = wholeDay(d.date, tz)
      out.push({ date: d.date, kind, code, label: head.detail, report: span.start, release: span.end, sectors: [], crew: [], flags: d.flags })
      return
    }
    // flying duty
    const sectors = []
    let ok = true
    for (const r of d.rows) {
      const route = /^(\*?)([A-Z]{3}) - (\*?)([A-Z]{3})$/.exec(r.detail || '')
      const act = r.actual && /^(\d\d:\d\d)(?:⁺.)? - (\d\d:\d\d)(?:⁺.)?$/.exec(r.actual)
      if (!route || !act) { issues.push({ raw: r.raw.slice(0, 80), reason: 'Flight row is missing its route or times' }); ok = false; continue }
      // a * before an airport marks a deadhead leg (the printed totals leave it out)
      sectors.push({ flt: r.flight[1], ac: r.flight[2] ?? null, from: route[2], to: route[4], dh: !!(route[1] || route[3]), depT: act[1], arrT: act[2] })
    }
    if (!ok || !sectors.length || !d.head.report || !d.head.debrief) {
      if (ok) issues.push({ raw: d.date, reason: 'Flying duty has no report or debrief time' })
      unread.push(d.date)
      fi++
      return
    }
    const evs = [{ iata: sectors[0].from, time: strip(d.head.report) }]
    for (const s of sectors) { evs.push({ iata: s.from, time: s.depT }); evs.push({ iata: s.to, time: s.arrT }) }
    evs.push({ iata: sectors[sectors.length - 1].to, time: strip(d.head.debrief) })
    const t = chainTimes(d.date, evs, baseTz, issues)
    const crew = crewMatch ? groups[fi] : []
    fi++
    const me = crew.find(c => c.id === person?.staffNo)
    out.push({
      date: d.date, kind: 'flight', code: sectors[0].flt, label: null, flags: d.flags,
      report: t[0].iso, reportLocal: t[0].local.time, release: t[t.length - 1].iso,
      sectors: sectors.map((s, i) => ({
        flt: s.flt, from: s.from, to: s.to, ac: s.ac,
        dep: t[1 + i * 2].iso, arr: t[2 + i * 2].iso,
        depLocal: t[1 + i * 2].local, arrLocal: t[2 + i * 2].local,
        dh: s.dh || !!me?.dhc, crew,
      })),
      crew,
    })
  }
  for (const d of duties) {
    const before = fi
    try { addDuty(d) } catch {
      unread.push(d.date)
      issues.push({ raw: d.date, reason: 'This duty could not be read' })
      if (d.rows.length) fi = before + 1 // the next duty keeps its own crew list
    }
  }

  return {
    format: 'batik-list', airline: 'OD',
    person: person && { staffNo: person.staffNo, name: person.name, rank: person.rank, base: person.base, aircraft: person.aircraft },
    period, month: period?.from?.slice(0, 7) ?? null, generated,
    days: [], duties: out, hotels: safe(() => readHotels(rows), []), printed: safe(() => readStats(rows), {}), issues, unread,
  }
}
