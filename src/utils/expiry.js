// Expiry dates the user types in by hand (licence, medical, passport ...). Pure.
export const MS_DAY = 86400000

/** Whole days from today to the date; negative once it has passed. Both 'YYYY-MM-DD'. */
export const daysLeft = (date, today) => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / MS_DAY)

/** 'green' over 90 days, 'amber' 31 to 90, 'red' 30 or less, 'expired' once past. */
export const band = days => (days < 0 ? 'expired' : days <= 30 ? 'red' : days <= 90 ? 'amber' : 'green')

/** Share of a year left, 0 to 1, for the bar. */
export const yearShare = days => Math.max(0, Math.min(1, days / 365))

// No date = it never expires: listed last.
const at = e => e.date || '9999'
export const sortByDate = list => [...list].sort((a, b) => at(a).localeCompare(at(b)) || a.text.localeCompare(b.text))

/** '' when it has a name and a date (or never expires), else the message to show under the form. */
export function expiryError(text, date, noExpiry = false) {
  if (!String(text).trim()) return 'Enter what expires.'
  if (!date && !noExpiry) return 'Pick the expiry date, or choose No expiry.'
  return ''
}
