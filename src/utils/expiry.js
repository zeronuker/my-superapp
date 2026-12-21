// Expiry dates the user types in by hand (licence, medical, passport ...). Pure.
export const MS_DAY = 86400000

/** Whole days from today to the date; negative once it has passed. Both 'YYYY-MM-DD'. */
export const daysLeft = (date, today) => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / MS_DAY)

/** 'green' over 90 days, 'amber' 31 to 90, 'red' 30 or less, 'expired' once past. */
export const band = days => (days < 0 ? 'expired' : days <= 30 ? 'red' : days <= 90 ? 'amber' : 'green')

/** Share of a year left, 0 to 1, for the bar. */
export const yearShare = days => Math.max(0, Math.min(1, days / 365))

export const sortByDate = list => [...list].sort((a, b) => a.date.localeCompare(b.date) || a.text.localeCompare(b.text))

/** '' when both fields are filled, else the message to show under the form. */
export function expiryError(text, date) {
  if (!String(text).trim()) return 'Enter what expires.'
  if (!date) return 'Pick the expiry date.'
  return ''
}
