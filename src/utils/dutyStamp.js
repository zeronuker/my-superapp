// How a duty time is shown on the ACTUAL crew card (pure, no React/DOM).
// The duty report and end times themselves are read off each flight's report page by the CVR bookmark (public/cvr-send.js `crewDuty`):
// they are what the pilot filed, in UTC, ISO strings.

const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
/** An ISO UTC time as the crew card shows a duty time: "25 NOV 12:45", or "—" when there is none. */
export function dutyStamp(isoTime) {
  const m = /^\d{4}-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(isoTime ?? '')
  return m ? `${m[2]} ${MON[+m[1] - 1]} ${m[3]}` : '—'
}
