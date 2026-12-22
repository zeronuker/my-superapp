// Pure roster logic (no React/DOM): what a person is doing on a day or at an instant, and
// the days several people are free together. A roster is the object rosterParse.js returns.
// All "days" are the roster owner's own base-local days (the zone of person.base).
import { zoneOfIata, localToMs, msToLocal, addDays } from './rosterTime.js'

/** Kinds that take the day: flying, on call, training, or a roster mark we cannot place (AWOL, unknown). */
export const BUSY_KINDS = new Set(['flight', 'standby', 'training', 'awol', 'other'])
/** Kinds that count as free: day off, annual leave, Request Off. */
export const FREE_KINDS = new Set(['off', 'leave', 'ro'])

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

/** 'KUL-CGK-KUL' for a duty's sectors. */
export const routeOf = duty => duty.sectors.length
  ? [duty.sectors[0].from, ...duty.sectors.map(s => s.to)].join('-')
  : ''

/** Short form for a roster cell: 'KUL-CGK-KUL', or 'KUL…KUL · 4' for a long duty. */
export function routeShort(duty) {
  const n = duty.sectors.length
  return n <= 3 ? routeOf(duty) : `${duty.sectors[0].from}…${duty.sectors[n - 1].to} · ${n}`
}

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

/** Local report and release times of a duty, in the owner's base zone. */
export function dutyTimes(r, duty) {
  const tz = baseTzOf(r)
  return { report: timeOf(duty.report, tz), release: timeOf(duty.release, tz) }
}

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
 * state: 'flying' | 'duty' | 'standby' | 'training' | 'off' | 'leave' | 'check' | 'out'
 * ('out' = the instant is outside this roster's period)
 */
export function liveStatus(r, ms) {
  const tz = baseTzOf(r)
  const where = whereAt(r, ms)
  const next = nextDuty(r, ms)
  const dates = periodDates(r)
  const today = msToLocal(ms, tz).date
  if (dates.length && (today < dates[0] || today > dates[dates.length - 1])) return { state: 'out', where, next, duty: null }
  const duty = r.duties.find(d => BUSY_KINDS.has(d.kind) && startMs(d) <= ms && endMs(d) >= ms)
  if (duty) {
    if (duty.kind === 'flight') {
      const sector = duty.sectors.find(s => Date.parse(s.dep) <= ms && Date.parse(s.arr) >= ms)
      if (sector) return { state: 'flying', where, sector, duty, next }
      return { state: 'duty', where, duty, next }
    }
    return { state: duty.kind === 'standby' ? 'standby' : duty.kind === 'training' ? 'training' : 'check', where, duty, next }
  }
  const cell = dayCell(r, today)
  return { state: cell.kind === 'leave' ? 'leave' : 'off', where, duty: null, next, cell }
}

/** True when the date lies inside the roster's own period (outside it the roster says nothing about the day). */
export const covers = (r, date) => {
  const dates = periodDates(r)
  return dates.length > 0 && date >= dates[0] && date <= dates[dates.length - 1]
}

/** Dates (within the first roster's period) on which every roster covers the day and is free. */
export function freeTogether(rosters) {
  if (rosters.length < 2) return []
  return periodDates(rosters[0]).filter(d => rosters.every(r => covers(r, d) && !dayCell(r, d).busy))
}

/** 'AMIR RASHID BIN ABDUL RAHMAN' -> 'AR'; first two words that are not particles like BIN / BINTI. */
const PARTICLES = new Set(['BIN', 'BINTI', 'BT', 'B', 'A/L', 'A/P', 'AL', 'AP', 'ANAK', 'BINTE', 'D/O', 'S/O'])
export const nameWords = name => String(name || '').trim().split(/\s+/).filter(w => w && !PARTICLES.has(w.toUpperCase()))
export const initialsOf = name => nameWords(name).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'
export const firstName = name => {
  const w = nameWords(name)[0] ?? ''
  return w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : '?'
}

/** The date the roster table's jump button puts on top: two days before today (stopping at the first day), or null when today is outside the roster. */
export function jumpDate(dates, todayIso) {
  const at = dates.indexOf(todayIso)
  return at < 0 ? null : dates[Math.max(0, at - 2)]
}
