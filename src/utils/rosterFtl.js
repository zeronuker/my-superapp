// FTL check for one rostered flight duty, by the app's own CAAM CAD 1901 calculator (pure). Per duty only: it checks the
// planned FDP against the table maximum, assuming the person is acclimatised to their base and flies with a standard crew.
// Weekly / monthly / yearly limits and rest rules across duties are not checked.
import { computeFTL } from './ftlCalculator.js'
import { BUSY_KINDS, baseTzOf } from './rosterCompare.js'
import { msToLocal } from './rosterTime.js'

const CABIN = /^(ICC|FSS|CC|CCM|SCCM|PURSER)$/i
const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const TIGHT_MIN = 30

/** The busy duty (flight, standby, training) that ended last before this one starts, or null. */
export function previousDuty(r, duty) {
  const start = Date.parse(duty.report)
  let best = null
  for (const d of r.duties) {
    if (d === duty || !BUSY_KINDS.has(d.kind)) continue
    const end = Date.parse(d.release)
    if (end <= start && (!best || end > Date.parse(best.release))) best = d
  }
  return best
}

/**
 * { state: 'ok' | 'tight' | 'over' | 'error', maxMin, plannedMin, marginMin, restMin, table, band, notes, error }
 * or null when the duty is not a flight duty. 'tight' = within 30 minutes of the maximum.
 */
export function dutyFtl(r, duty) {
  if (duty.kind !== 'flight') return null
  const flown = duty.sectors.filter(s => !s.dh)
  if (!flown.length) return null
  const tz = baseTzOf(r)
  const report = msToLocal(Date.parse(duty.report), tz).time
  const cabin = CABIN.test(r.person?.rank ?? '')
  const prev = previousDuty(r, duty)
  const restMin = prev ? Math.round((Date.parse(duty.report) - Date.parse(prev.release)) / 60000) : null
  const res = computeFTL({
    reportTime: report, cabinReportTime: cabin ? report : undefined, sectors: flown.length, crewType: '2crew', acclimatised: true,
    isCabinCrew: cabin, precedingRestStr: restMin != null ? hhmm(restMin) : '',
  })
  if (res.error) return { state: 'error', error: res.error, restMin }
  const plannedMin = Math.round((Date.parse(duty.sectors[duty.sectors.length - 1].arr) - Date.parse(duty.report)) / 60000)
  const marginMin = res.fdp - plannedMin
  return {
    state: marginMin < 0 ? 'over' : marginMin <= TIGHT_MIN ? 'tight' : 'ok',
    maxMin: res.fdp, plannedMin, marginMin, restMin, table: res.tableLabel, band: res.bandLabel, notes: res.notes ?? [],
  }
}
