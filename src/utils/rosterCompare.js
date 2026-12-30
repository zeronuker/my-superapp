// Pure roster logic (no React/DOM): what a person is doing on a day or at an instant, and
// the days several people are free together. A roster is the object rosterParse.js returns.
// All "days" are the roster owner's own base-local days (the zone of person.base).
import { zoneOfIata, localToMs, msToLocal, addDays } from './rosterTime.js'

/** Kinds that take the day: flying, on call, training, or a roster mark we cannot place (AWOL, unknown). */
export const BUSY_KINDS = new Set(['flight', 'standby', 'training', 'awol', 'other'])
/** Kinds that count as free: day off, annual leave, Request Off. */
export const FREE_KINDS = new Set(['off', 'leave', 'ro'])
/** Everyone in these cells of one date has the day off. A rest day is not one: its cell has no free kind. */
export const sharedOff = cells => cells.every(c => FREE_KINDS.has(c.kind))
/** The groups of linked columns: each run of neighbours joined up, as [first, last]. `links` = the columns joined to the next one. */
export function linkGroups(links, n) {
  const out = []
  for (let first = 0, i = 0; i < n; i++) {
    if (i < n - 1 && links.includes(i)) continue
    if (i > first) out.push([first, i])
    first = i + 1
  }
  return out
}
/** Names for `groups`: one that shares a column with a group of `before` takes its id, so it counts as that group grown or shrunk. */
let named = 0 // ids are never handed out twice: a bar still sliding out must not be taken for a new one
export function nameGroups(groups, before) {
  const left = [...before]
  return groups.map(([a, b]) => {
    const i = left.findIndex(g => g.a <= b && a <= g.b)
    return { id: i < 0 ? ++named : left.splice(i, 1)[0].id, a, b }
  })
}

/** The kind a duty is coloured as: a simulator is stored as 'training' with a SIM code. */
export const colorKind = (kind, code) => kind === 'training' && /^SIM/.test(code) ? 'sim' : kind
/** colorKind of a dayCell, by the duty that gave the cell its kind. */
export const cellColorKind = cell => colorKind(cell.kind, cell.duties.find(d => d.kind === cell.kind)?.code)

export const baseTzOf = r => zoneOfIata(r?.person?.base) ?? 'Asia/Kuala_Lumpur'
const startMs = d => Date.parse(d.report)
const endMs = d => Date.parse(d.release)
const timeOf = (iso, tz) => msToLocal(Date.parse(iso), tz).time

/** Every date of the roster's own period, 'YYYY-MM-DD'. */
export function periodDates(r) {
  const from = r.period?.from ?? r.days?.[0]?.date
  const to = r.period?.to ?? r.days?.[r.days.length - 1]?.date
  if (!from || !to) return []
  const out = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}

/** The dates the month table shows for these rosters: the first one's period, then on to the last day anyone's printed duties
 *  reach (a duty that runs past the last day of the month, or a flight home printed after it). */
export function tableDates(rosters, base = periodDates(rosters[0])) {
  const dates = [...base]
  if (!dates.length) return dates
  let last = dates[dates.length - 1]
  for (const r of rosters) {
    // only a roster of the same month: another month's is not a spill-over
    if (periodDates(r)[0] > last) continue
    for (const d of r.duties) {
      if (!BUSY_KINDS.has(d.kind)) continue
      const end = msToLocal(endMs(d) - 1, baseTzOf(r)).date
      if (end > last) last = end
    }
  }
  for (let d = addDays(dates[dates.length - 1], 1); d <= last; d = addDays(d, 1)) dates.push(d)
  return dates
}

/** 'KUL-CGK-KUL' for a duty's sectors. */
export const routeOf = duty => duty.sectors.length
  ? [duty.sectors[0].from, ...duty.sectors.map(s => s.to)].join('-')
  : ''

/** For a live card: 'KUL-CGK-KUL', or for more than four airports the first three and how many sectors, 'KUL-KBR-KUL… · 4'. */
export const routeShort = duty => (duty.sectors.length <= 3 ? routeOf(duty) : `${routeOf(duty).split('-').slice(0, 3).join('-')}… · ${duty.sectors.length}`)

/** What the roster says about one base-local day. */
export function dayCell(r, date) {
  const tz = baseTzOf(r)
  const from = localToMs(date, '00:00', tz)
  const to = localToMs(addDays(date, 1), '00:00', tz)
  const own = r.duties.filter(d => d.date === date)
  const busy = r.duties.filter(d => BUSY_KINDS.has(d.kind) && startMs(d) < to && endMs(d) > from)
  const carry = busy.filter(d => !own.includes(d)) // a duty from an earlier day still running
  const shown = [...own.filter(d => BUSY_KINDS.has(d.kind)), ...carry]
  if (shown.length) {
    const lead = shown.find(d => d.kind === 'flight') ?? shown[0]
    return { date, kind: lead.kind, busy: true, duties: shown, own: own.filter(d => BUSY_KINDS.has(d.kind)), carry }
  }
  const free = own.find(d => FREE_KINDS.has(d.kind))
  if (free) return { date, kind: free.kind, busy: false, duties: [free], own: [free], carry: [] }
  return { date, kind: 'none', busy: false, duties: [], own: [], carry: [] }
}

// further ahead than this, a missing flight home is more likely than a layover
const MAX_LAYOVER_DAYS = 7
// shorter than this on the ground away from base is a turnaround, not a night stop
const MIN_STAY_MS = 5 * 3600000

/**
 * A day off needs two local nights, each 8 hours free between 22:00 and 08:00. A date at base with no report, and nothing
 * printed for it, that misses one is a rest day. Gives { why } or null.
 */
export function restDay(r, date) {
  if (r.restDates?.includes(date)) return { why: 'rostered' } // the airline prints it (AirAsia REST / SRST): its word wins
  const tz = baseTzOf(r)
  const at = (day, time) => localToMs(day, time, tz)
  if (r.duties.some(d => d.date === date && (FREE_KINDS.has(d.kind) || d.kind === 'awol' || d.kind === 'other'))) return null
  const duties = r.duties.filter(d => d.kind === 'flight' || d.kind === 'standby' || d.kind === 'training').sort((a, b) => startMs(a) - startMs(b))
  if (duties.some(d => msToLocal(startMs(d), tz).date === date)) return null
  if (whereAt(r, at(addDays(date, 1), '00:00')) !== (r.person?.base ?? null)) return null // down route: a layover
  const night = day => {
    const end = at(day, '08:00')
    let free = at(addDays(day, -1), '22:00'), longest = 0
    for (const d of duties) {
      if (endMs(d) <= free || startMs(d) >= end) continue
      longest = Math.max(longest, startMs(d) - free)
      free = endMs(d)
    }
    return Math.max(longest, end - free) >= 8 * 3600000
  }
  if (night(date) && night(addDays(date, 1))) return null
  const ended = duties.filter(d => msToLocal(endMs(d), tz).date === date).pop()
  if (ended) {
    const sector = ended.sectors[ended.sectors.length - 1]
    return { why: sector ? `landed ${sector.to} ${timeOf(sector.arr, tz)}` : `${ended.kind === 'standby' ? 'standby' : 'duty'} ended ${timeOf(ended.release, tz)}` }
  }
  const next = duties.find(d => startMs(d) >= at(addDays(date, 1), '00:00'))
  return { why: next ? `next report ${timeOf(next.report, tz)}` : '' }
}

/**
 * What the month table shows on a date: dayCell, but a flight belongs to the date it DEPARTS (local, as the roster prints it),
 * so a night duty is not written out on both of its days. `legs` = that date's departures; kind 'layover' = no departure,
 * the person is away from base and their next flight leaves from there (`at`; `landed` = arrival time if they got in that day).
 * `stay` = a date with departures that ends in a night stop: the station they land at that day and leave from later.
 * `rest` = restDay, on top of whatever else the date shows.
 */
export function dayView(r, date) {
  const view = departures(r, date)
  const rest = restDay(r, date)
  return rest ? { ...view, rest } : view
}

function departures(r, date) {
  const cell = dayCell(r, date)
  const all = r.duties.filter(d => d.kind === 'flight')
    .flatMap(duty => duty.sectors.map((sector, i) => ({ duty, sector, first: i === 0, last: i === duty.sectors.length - 1 })))
    .sort((a, b) => a.sector.dep.localeCompare(b.sector.dep))
  const legs = all.filter(l => l.sector.depLocal.date === date)
  if (legs.length) {
    const duties = [...new Set([...cell.duties.filter(d => BUSY_KINDS.has(d.kind)), ...legs.map(l => l.duty)])]
    const end = legs[legs.length - 1]
    const out = all[all.indexOf(end) + 1]
    const stays = out && end.sector.to !== r.person?.base && end.sector.arrLocal.date === date && out.sector.from === end.sector.to
      && Date.parse(out.sector.dep) - Date.parse(end.sector.arr) >= MIN_STAY_MS && out.sector.depLocal.date <= addDays(date, MAX_LAYOVER_DAYS)
    return { ...cell, kind: 'flight', busy: true, duties, legs, ...(stays && { stay: end.sector.to }) }
  }
  // something of this date's own (standby, report before a midnight departure) comes before a layover
  if (cell.own.some(d => BUSY_KINDS.has(d.kind))) return cell
  const prev = all.filter(l => l.sector.arrLocal.date <= date).pop()
  const next = all.find(l => l.sector.depLocal.date > date)
  if (prev && next && prev.sector.to !== r.person?.base && next.sector.from === prev.sector.to && next.sector.depLocal.date <= addDays(date, MAX_LAYOVER_DAYS)) {
    const landed = prev.sector.arrLocal.date === date ? prev.sector.arrLocal.time : null
    return { ...cell, kind: 'layover', busy: true, at: prev.sector.to, landed }
  }
  return cell
}

/**
 * Every stay away from base between two flights that crosses midnight: [{ port, from, to, nights, open }].
 * `from` = the date of the flight in, `to` = the date of the flight out (both as they depart), so every date from `from` to `to`
 * belongs to one trip. `open` = the roster ends before a flight out: `to` is then the date they landed.
 */
export function stays(r) {
  const legs = r.duties.filter(d => d.kind === 'flight').flatMap(d => d.sectors).sort((a, b) => a.dep.localeCompare(b.dep))
  const end = periodDates(r).pop()
  const out = []
  legs.forEach((s, i) => {
    if (s.to === r.person?.base) return
    const next = legs[i + 1]
    const landed = s.arrLocal.date
    if (!next) {
      if (landed >= end) out.push({ port: s.to, from: s.depLocal.date, to: landed, nights: 1, open: true })
      return
    }
    const to = next.depLocal.date
    if (next.from !== s.to || to === s.depLocal.date || Date.parse(next.dep) - Date.parse(s.arr) < MIN_STAY_MS) return
    // as in dayView: only the last week before the flight out counts as the layover
    const earliest = addDays(to, -MAX_LAYOVER_DAYS)
    out.push({ port: s.to, from: landed < earliest ? earliest : s.depLocal.date, to, nights: Math.max(1, daysBetween(landed, to)), open: false })
  })
  return out
}
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)

/**
 * How the month table joins one person's days into trips. `views`: their dayView for each row, in order; `breaks`: dates with
 * something between them and the row above. Map of date -> { up, down, label }: `up` / `down` = 'join' (the trip runs on into that
 * row) or 'open' (it runs on, but that row is not there). `label` = { port, nights, place }, the station written once a stay:
 * 'mid' = in the middle of this row, 'seam' = on the line between this row and the next, 'end' = at the bottom of this row.
 */
export function tripRows(r, views, breaks = new Set()) {
  const at = new Map(views.map((v, i) => [v.date, i]))
  const rows = new Map()
  const put = (date, part) => { if (at.has(date)) rows.set(date, { ...rows.get(date), ...part }) }
  const joined = date => at.has(date) && at.has(addDays(date, 1)) && !breaks.has(addDays(date, 1))
  for (const s of stays(r)) {
    for (let d = s.from; d < s.to; d = addDays(d, 1)) {
      const how = joined(d) ? 'join' : 'open'
      put(d, { down: how })
      put(addDays(d, 1), { up: how })
    }
    if (s.open) put(s.to, { down: 'open' })
    const label = { port: s.port, nights: s.nights }
    // the full days away: one label in the middle of each unbroken run
    const away = views.filter(v => v.kind === 'layover' && v.date >= s.from && v.date < s.to).map(v => v.date)
    const runs = []
    for (const d of away) {
      if (runs.length && joined(addDays(d, -1)) && runs[runs.length - 1].at(-1) === addDays(d, -1)) runs[runs.length - 1].push(d)
      else runs.push([d])
    }
    for (const run of runs) put(run[(run.length - 1) >> 1], { label: { ...label, place: run.length % 2 ? 'mid' : 'seam' } })
    const night = s.open ? s.to : s.from
    if (!runs.length) put(night, { label: { ...label, place: joined(night) && !s.open ? 'seam' : 'end' } })
  }
  return rows
}

/** Where a flight duty goes: its last landing, or for a duty that ends at base the first place it lands. */
export function destOf(r, duty) {
  const last = duty.sectors[duty.sectors.length - 1]
  return last && (last.to === r.person?.base ? duty.sectors[0].to : last.to)
}

/** Local report and release times of a duty, in the owner's base zone. */
export function dutyTimes(r, duty) {
  const tz = baseTzOf(r)
  return { report: timeOf(duty.report, tz), release: timeOf(duty.release, tz) }
}

// a standby or ground duty names its station at the end of its printed text ("... - PER")
const labelPort = duty => /- ([A-Z]{3})$/.exec(duty.label ?? '')?.[1]
/** Stations a duty starts and ends at: first departure and last arrival, else the one it names (undefined: base). */
export const reportPort = duty => duty.sectors[0]?.from ?? labelPort(duty)
export const releasePort = duty => duty.sectors[duty.sectors.length - 1]?.to ?? labelPort(duty)
/** The zones the roster prints its report and release in (local station), else base. */
export const reportTz = (r, duty) => zoneOfIata(reportPort(duty)) ?? baseTzOf(r)
export const releaseTz = (r, duty) => zoneOfIata(releasePort(duty)) ?? baseTzOf(r)

/** Where the person is at instant ms: the last place they landed, else their base. */
export function whereAt(r, ms) {
  let at = r.person?.base ?? null
  let best = -Infinity
  for (const d of r.duties) for (const s of d.sectors) {
    const t = Date.parse(s.arr)
    if (t <= ms && t > best) { best = t; at = s.to }
  }
  return at
}

/** The next duty (flight, standby or training) that starts after ms. */
export function nextDuty(r, ms) {
  return r.duties.filter(d => BUSY_KINDS.has(d.kind) && startMs(d) > ms).sort((a, b) => startMs(a) - startMs(b))[0] ?? null
}

/**
 * Live status at instant ms.
 * state: 'flying' | 'duty' | 'standby' | 'training' | 'off' | 'layover' | 'leave' | 'check' | 'out'
 * ('layover' = off duty while the last landing was not at base; 'out' = the instant is outside this roster's period)
 */
export function liveStatus(r, ms) {
  const tz = baseTzOf(r)
  const where = whereAt(r, ms)
  const next = nextDuty(r, ms)
  const dates = periodDates(r)
  const today = msToLocal(ms, tz).date
  const duty = r.duties.find(d => BUSY_KINDS.has(d.kind) && startMs(d) <= ms && endMs(d) >= ms)
  // past the last day it still speaks for a duty that is running or a flight home that is printed
  if (dates.length && (today < dates[0] || (today > dates[dates.length - 1] && !duty && !next))) return { state: 'out', where, next, duty: null }
  if (duty) {
    if (duty.kind === 'flight') {
      const sector = duty.sectors.find(s => Date.parse(s.dep) <= ms && Date.parse(s.arr) >= ms)
      if (sector) return { state: 'flying', where, sector, duty, next }
      return { state: 'duty', where, duty, next }
    }
    return { state: duty.kind === 'standby' ? 'standby' : duty.kind === 'training' ? 'training' : 'check', where, duty, next }
  }
  const cell = dayCell(r, today)
  const base = r.person?.base
  const state = cell.kind === 'leave' ? 'leave' : where && base && where !== base ? 'layover' : 'off'
  return { state, where, duty: null, next, cell }
}

/** How far through a sector's rostered time the instant is, 0..100. */
export const flightProgress = (sector, ms) => {
  const from = Date.parse(sector.dep)
  return Math.min(100, Math.max(0, Math.round((ms - from) / (Date.parse(sector.arr) - from) * 100)))
}

/** True when the date lies inside the roster's own period (outside it the roster says nothing about the day). */
export const covers = (r, date) => {
  const dates = periodDates(r)
  return dates.length > 0 && date >= dates[0] && date <= dates[dates.length - 1]
}

/** 'AMIR RASHID BIN ABDUL RAHMAN' -> 'AR'; first two words that are not particles like BIN / BINTI. */
const PARTICLES = new Set(['BIN', 'BINTI', 'BT', 'B', 'A/L', 'A/P', 'AL', 'AP', 'ANAK', 'BINTE', 'D/O', 'S/O'])
export const nameWords = name => String(name || '').trim().split(/\s+/).filter(w => w && !PARTICLES.has(w.toUpperCase()))
export const initialsOf = name => nameWords(name).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'
export const firstName = name => {
  const w = nameWords(name)[0] ?? ''
  return w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : '?'
}
/** 'AMIR RASHID BIN ABDUL RAHMAN' -> 'Amir Rashid': the words before bin / binti / a/l and the like, three at most. */
export const shortName = name => {
  const words = String(name || '').trim().split(/\s+/)
  const at = words.findIndex((w, i) => i > 0 && PARTICLES.has(w.toUpperCase()))
  return words.slice(0, Math.min(at < 0 ? 3 : at, 3)).join(' ').toLowerCase().replace(/(^|[\s'-])\S/g, s => s.toUpperCase()) || '?'
}

/**
 * The row the roster table puts on top when it opens or jumps to today (null: today is not in it): two days before today, unless that cuts
 * one of the master's trips in two (`trips`: each column's tripRows; `master`: its column, -1 when not shown). Then the nearest row that
 * does not: towards today first, then back while today stays on screen (`fits(i)`). Other people's trips may be cut.
 */
export function topRow(dates, todayIso, trips = [], master = -1, fits = () => true) {
  const today = dates.indexOf(todayIso)
  if (today < 0) return null
  const start = Math.max(0, today - 2)
  const order = dates.map((_, i) => i).slice(start, today + 1)
  for (let i = start - 1; i >= 0 && fits(i); i--) order.push(i)
  return dates[order.find(i => trips[master]?.get(dates[i])?.up !== 'join') ?? start]
}

// Month table widths in app px: the date column plus its own padding, the narrowest column (with its gap) when every
// roster is shown, and the widths the list-open rule gives the master and each other roster.
const DATE_PX = 70
const MIN_COL_PX = 84
const MASTER_PX = 46 + 190
const OTHER_PX = 130

/** How many rosters sit beside the master. `full` (crew list hidden): all that fit. Else as many as fit comfortably, at least one. */
export function compareCount(width, others, { full = false } = {}) {
  if (full) return Math.max(0, Math.min(others, Math.floor((width - DATE_PX) / MIN_COL_PX) - 1))
  return Math.max(0, Math.min(others, Math.max(1, Math.floor((width - MASTER_PX) / OTHER_PX))))
}

const columnPx = (width, columns) => (width - DATE_PX) / columns - 4
/** Columns this narrow (under 130px) show three short lines a block. */
export const narrowColumns = (width, columns) => columnPx(width, columns) < 130
/** Columns under 170px have no room for the flight number beside the times. */
export const smallColumns = (width, columns) => columnPx(width, columns) < 170
