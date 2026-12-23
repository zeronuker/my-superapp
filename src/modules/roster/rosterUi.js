// Small shared bits for the Roster screens: colours per kind, per person, and time/date wording.
import { nameWords, baseTzOf, routeShort, reportTz, releaseTz } from '../../utils/rosterCompare'
import { msToLocal } from '../../utils/rosterTime'
import { sectorRowColors, aircraftStripeColors } from '../dutylog/utils/sectorColors'

export const KIND_COLOR = {
  flight: 'var(--cb-blue)', standby: 'var(--cp-orange)', sim: 'var(--cp-duty-sim)', training: 'var(--cp-duty-ground)',
  off: 'var(--cb-ink-dim)', ro: 'var(--cb-ink-dim)', leave: 'var(--cb-ink-dim)',
  awol: 'var(--cb-danger)', other: 'var(--cb-danger)', none: 'var(--cp-border2)',
}
/** The chip around the master's name. */
export const masterChip = color => ({ display: 'inline-block', verticalAlign: 'top', lineHeight: 1.35, padding: '0 6px', borderRadius: 4, border: `1px solid ${color}`, background: `color-mix(in srgb, ${color} 20%, var(--cp-bg2))` })

export const KIND_LABEL = { flight: 'FLIGHT', standby: 'STANDBY', training: 'TRAINING', sim: 'SIMULATOR', off: 'OFF', ro: 'RO', leave: 'LEAVE', awol: 'AWOL', other: 'TO CHECK', none: '—' }

// The Duty Log's eight sector colours, then grey and brown for a ninth and tenth person.
const PEOPLE = [...sectorRowColors, 'var(--cb-ink-2)', aircraftStripeColors[0]]
/** A person's colour, by the number stored on their record (giveColors). */
export const personColor = (index) => PEOPLE[index % PEOPLE.length]
const personOf = id => id.split(':').slice(0, 2).join(':') // the record id without its month
/** The records, each with a fixed colour number: kept if it has one, shared by one person's months, else the lowest free one, in list order. */
export function giveColors(recs) {
  const taken = new Map(recs.filter(r => r.color !== undefined).map(r => [personOf(r.id), r.color]))
  return recs.map(r => {
    if (r.color !== undefined) return r
    const who = personOf(r.id)
    if (!taken.has(who)) {
      const used = new Set(taken.values())
      let n = 0
      while (used.has(n)) n++
      taken.set(who, n)
    }
    return { ...r, color: taken.get(who) }
  })
}

export const AIRLINE = { OD: 'Batik', FY: 'Firefly' }
export const FORMAT_LABEL = { 'batik-list': 'Batik · list', 'batik-grid': 'Batik · calendar', firefly: 'Firefly' }

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const dowOf = iso => DAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()]
export const dayNum = iso => Number(iso.slice(8))
export const monthLabel = month => (month ? `${MON[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}` : '')
export const shortDate = iso => `${dayNum(iso)} ${MON[Number(iso.slice(5, 7)) - 1]}`

export const hm = (iso, tz) => msToLocal(Date.parse(iso), tz).time
export const utcHm = iso => `${iso.slice(11, 16)}Z`

/** '2h 05m' / '3 days' until an instant (rounded down). */
export function untilText(ms, nowMs) {
  const m = Math.max(0, Math.round((ms - nowMs) / 60000))
  if (m < 60) return `${m} min`
  if (m < 48 * 60) return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
  return `${Math.floor(m / 1440)} days`
}

/** What one month-table block says, as lines. Times are local station times, as the roster prints them.
 *  `narrow`: a flight's route gets a line of its own and "↓ until" loses its word. */
export function blockText(rec, cell, narrow = false) {
  const r = rec.roster
  const lead = cell.own[0] ?? cell.carry[0]
  const plain = [KIND_LABEL[cell.kind], cell.kind === 'ro' ? 'Request off' : '']
  const lines = (...l) => l.filter(Boolean)
  if (cell.kind === 'none' || !lead) return lines(...plain)
  const start = reportTz(r, lead)
  const end = releaseTz(r, lead)
  const until = `${narrow ? '↓' : '↓ until'} ${hm(lead.release, end)}`
  const span = `${hm(lead.report, start)}–${hm(lead.release, end)}`
  if (lead.kind === 'flight') {
    const carryAfter = cell.own[0] && msToLocal(Date.parse(lead.release), end).date > cell.date
    const times = cell.own.length ? `${span}${carryAfter ? ' ⁺¹' : ''}` : until
    return narrow ? lines(lead.code, routeShort(lead), times) : [`${lead.code} ${routeShort(lead)}`, times]
  }
  if (lead.kind === 'standby') return [lead.code.split(' ')[0], cell.own.length ? span : until]
  if (lead.kind === 'training') return [lead.code, span]
  if (lead.kind === 'awol' || lead.kind === 'other') return [lead.code, 'to check']
  return lines(...plain)
}

export { nameWords, baseTzOf }
