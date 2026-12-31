// Expiry dates the user types in by hand (licence, medical, passport ...). Pure.
export const MS_DAY = 86400000

/** Whole days from today to the date; negative once it has passed. Both 'YYYY-MM-DD'. */
export const daysLeft = (date, today) => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / MS_DAY)

/** 'green' over 90 days, 'amber' 31 to 90, 'red' 30 or less, 'expired' once past. */
export const band = days => (days < 0 ? 'expired' : days <= 30 ? 'red' : days <= 90 ? 'amber' : 'green')

// No date = it never expires: listed last.
const at = e => e.date || '9999'
export const sortByDate = list => [...list].sort((a, b) => at(a).localeCompare(at(b)) || a.text.localeCompare(b.text))

/** '' when it has a name and a date (or never expires), else the message to show under the form. */
export function expiryError(text, date, noExpiry = false) {
  if (!String(text).trim()) return 'Enter what expires.'
  if (!date && !noExpiry) return 'Pick the expiry date, or choose Never.'
  return ''
}

/** Time to (or since) a date, as [number, unit]: days up to 90, then months, then years. */
export function leftText(days) {
  const n = Math.abs(days)
  const past = days < 0
  if (n <= 90) return [String(n), past ? 'AGO' : n === 1 ? 'DAY' : 'DAYS']
  if (n < 730) { const m = Math.floor(n / 30.44); return past ? [`${m}M`, 'AGO'] : [String(m), 'MTHS'] }
  const y = (n / 365).toFixed(1)
  return past ? [`${y}Y`, 'AGO'] : [y, 'YRS']
}

const WORDS = { DAY: 'day', DAYS: 'days', MTHS: 'months', YRS: 'years' }
/** The same time as a sentence, for the window: '3.4 years left', 'Expires today', 'Expired 13 days ago'. */
export function leftLine(days) {
  if (days === 0) return 'Expires today'
  const [n, unit] = leftText(Math.abs(days))
  return days < 0 ? `Expired ${n} ${WORDS[unit]} ago` : `${n} ${WORDS[unit]} left`
}

/** The same, short, for a row: '15 days', '6 months', 'today'; past: '10d ago', '6M ago'. */
export function leftShort(days) {
  if (days === 0) return 'today'
  const [n, unit] = leftText(days)
  if (days > 0) return `${n} ${WORDS[unit]}`
  return `${-days <= 90 ? `${n}d` : n} ago`
}

/** The 12 months of a year, January first, each with what expires in it, soonest first. */
export const yearMonths = (list, year) => Array.from({ length: 12 }, (_, i) => sortByDate(list).filter(e => e.date?.startsWith(`${year}-${String(i + 1).padStart(2, '0')}`)))

/** The years the calendar can show (from the earliest to the latest of today and the dates), and the one to open on: that of the earliest expiry, past ones included. */
export function calendarYears(list, today) {
  const dates = sortByDate(list).map(e => e.date).filter(Boolean)
  const all = [...dates, today].map(d => Number(d.slice(0, 4)))
  return { first: Math.min(...all), last: Math.max(...all), open: Number((dates[0] ?? today).slice(0, 4)) }
}

const monthAfter = (today, i) => new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + i, 1)).toISOString().slice(0, 7)

/** The Qualifications timeline: the two most urgent (`next`), what has `expired`, the 12 `months` from this one (each with
 *  everything dated in it, soonest first), what comes `later` and what `never` expires. */
export function timeline(list, today) {
  const sorted = sortByDate(list)
  const end = monthAfter(today, 12)
  return {
    next: sorted.filter(e => e.date).slice(0, 2),
    expired: sorted.filter(e => e.date && e.date < today),
    months: Array.from({ length: 12 }, (_, i) => {
      const key = monthAfter(today, i)
      return { key, items: sorted.filter(e => e.date?.startsWith(key)) }
    }),
    later: sorted.filter(e => e.date && e.date.slice(0, 7) >= end),
    never: sorted.filter(e => !e.date),
  }
}
