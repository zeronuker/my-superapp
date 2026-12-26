// Records are one per person per month. These put a person's months together (pure).
import { periodDates, tableDates } from './rosterCompare.js'

export const MAX_PEOPLE = 10
export const KEEP_MONTHS = 12

export const personKey = r => `${r.airline}:${r.person?.staffNo || r.person?.name || '?'}`

/** The records of one person, oldest month first. */
export const recordsOf = (records, key) => records.filter(r => personKey(r.roster) === key).sort((a, b) => a.roster.month.localeCompare(b.roster.month))

/** One roster out of a person's months (oldest first): for "what are they doing now" and "next duty". */
export function mergeMonths(recs) {
  const last = recs[recs.length - 1].roster
  if (recs.length === 1) return last
  const duties = new Map() // a duty running over a month end is printed in both
  for (const { roster } of recs) for (const d of roster.duties) duties.set(`${d.report}|${d.release}|${d.code}`, d)
  const dates = recs.flatMap(r => periodDates(r.roster)).sort()
  return {
    ...last,
    period: { from: dates[0], to: dates[dates.length - 1] },
    duties: [...duties.values()].sort((a, b) => a.report.localeCompare(b.report)),
    hotels: recs.flatMap(r => r.roster.hotels ?? []),
    restDates: recs.flatMap(r => r.roster.restDates ?? []),
  }
}

/** The month to open on: this one if there, else the latest before it, else the first after. `months` sorted. */
export const defaultMonth = (months, thisMonth) => months.filter(m => m <= thisMonth).pop() ?? months[0] ?? null

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** The month to show after picking another year: the same month there, else the nearest one. `months` sorted 'YYYY-MM'. */
export function pickYear(months, month, year) {
  const off = m => Math.abs(Number(m.slice(5)) - Number(month.slice(5)))
  return months.filter(m => m.startsWith(year)).sort((a, b) => off(a) - off(b))[0] ?? month
}

/** True when storing this roster would add one person too many. */
export function overPeople(records, roster) {
  const keys = new Set(records.map(r => personKey(r.roster)))
  return !keys.has(personKey(roster)) && keys.size >= MAX_PEOPLE
}

/** Ids of a person's months beyond the newest KEEP_MONTHS. */
export const oldMonths = (records, key) => recordsOf(records, key).slice(0, -KEEP_MONTHS).map(r => r.id)

export const MAX_SPAN = 6

/** The `span` calendar months from `month` ('YYYY-MM'), oldest first. */
export function monthWindow(month, span) {
  const [y, m] = month.split('-').map(Number)
  const n = Math.min(MAX_SPAN, Math.max(1, Math.floor(span) || 1))
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y, m - 1 + i, 1)).toISOString().slice(0, 7))
}

/** The dates of one long table over these rosters (every person, every month shown), then on to the last printed duty. */
export function windowDates(rosters) {
  const all = [...new Set(rosters.flatMap(periodDates))].sort()
  return all.length ? tableDates(rosters, all) : all
}
