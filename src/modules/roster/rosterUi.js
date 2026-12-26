// Small shared bits for the Roster screens: colours per kind, per person, and time/date wording.
import { nameWords, baseTzOf, reportTz, releaseTz, routeOf } from '../../utils/rosterCompare'
import { msToLocal, zoneOfIata } from '../../utils/rosterTime'
import { sectorRowColors, aircraftStripeColors } from '../dutylog/utils/sectorColors'

export const KIND_COLOR = {
  flight: 'var(--cb-blue)', standby: 'var(--cp-orange)', sim: 'var(--cp-duty-sim)', training: 'var(--cp-duty-ground)',
  layover: 'var(--cp-away)', off: 'var(--cb-ink-dim)', ro: 'var(--cb-ink-dim)', leave: 'var(--cb-ink-dim)',
  awol: 'var(--cb-danger)', other: 'var(--cb-danger)', none: 'var(--cp-border2)',
}
export const KIND_LABEL = { flight: 'FLIGHT', standby: 'STANDBY', training: 'TRAINING', sim: 'SIMULATOR', layover: 'LAYOVER', off: 'OFF', ro: 'RO', leave: 'LEAVE', awol: 'AWOL', other: 'TO CHECK', none: '—' }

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

/** '25 DEC 19:30', in this device's own time. */
export const stamp = ms => new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).replace(',', '').toUpperCase()

export const hm = (iso, tz) => msToLocal(Date.parse(iso), tz).time

/** '2h 05m' / '3 days' until an instant (rounded down). */
export function untilText(ms, nowMs) {
  const m = Math.max(0, Math.round((ms - nowMs) / 60000))
  if (m < 60) return `${m} min`
  if (m < 48 * 60) return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
  return `${Math.floor(m / 1440)} days`
}

const routeThrough = legs => legs.reduce((all, l) => (all[all.length - 1] === l.sector.from ? [...all, l.sector.to] : [...all, l.sector.from, l.sector.to]), []).join('-')

/** Two separate duties departing on one date -> [{ route, time }] for each, else null. `time` = its report time, or, for a
 *  duty that reported the day before, when its first flight of this date departs. */
export function dayBars(r, cell) {
  const duties = [...new Set((cell.legs ?? []).map(l => l.duty))]
  if (duties.length < 2) return null
  return duties.map(duty => {
    const legs = cell.legs.filter(l => l.duty === duty)
    const today = msToLocal(Date.parse(duty.report), reportTz(r, duty)).date === cell.date
    return { route: routeThrough(legs), time: today ? hm(duty.report, reportTz(r, duty)) : legs[0].sector.depLocal.time }
  })
}

// the flights departing on the date: the route, then report (or departure) to release (or arrival) and the flight number
function legText(r, cell, narrow) {
  const first = cell.legs[0]
  const last = cell.legs[cell.legs.length - 1]
  const [startIso, startTz] = first.first ? [first.duty.report, reportTz(r, first.duty)] : [first.sector.dep, zoneOfIata(first.sector.from) ?? baseTzOf(r)]
  const [endIso, endTz] = last.last ? [last.duty.release, releaseTz(r, last.duty)] : [last.sector.arr, zoneOfIata(last.sector.to) ?? baseTzOf(r)]
  const route = routeThrough(cell.legs)
  const times = `${hm(startIso, startTz)}–${hm(endIso, endTz)}${msToLocal(Date.parse(endIso), endTz).date > cell.date ? '⁺¹' : ''}`
  const lines = narrow ? [route, times, first.sector.flt] : [route, `${times} · ${first.sector.flt}`]
  const dh = cell.legs.filter(l => l.sector.dh)
  return dh.length ? [...lines, `DH ${dh.map(l => `${l.sector.from}-${l.sector.to}`).join(', ')}`] : lines
}

/** A duty's start and end, '17:00–03:00⁺¹'; ⁺¹ = it ends after `date`, the day it is written on. */
export const dutyTimes = (r, d, date = d.date) =>
  `${hm(d.report, reportTz(r, d))}–${hm(d.release, releaseTz(r, d))}${msToLocal(Date.parse(d.release), releaseTz(r, d)).date > date ? '⁺¹' : ''}`

const FREE_TEXT = { off: 'Off', leave: 'Leave', ro: 'Request off', none: '—' }

/** True when nothing starts or departs that day: written as plain text, not as a tile. */
export const isQuiet = cell => !cell.legs && !(cell.busy && cell.own.length > 0)

/** What one month-table day says, as lines. Times are local station times, as the roster prints them.
 *  `narrow`: shorter words, and a flight's number gets a line of its own. A layover day says nothing: its trip names the city. */
export function blockText(rec, cell, narrow = false) {
  const r = rec.roster
  if (cell.kind === 'layover') return []
  if (cell.legs) return legText(r, cell, narrow)
  const lead = cell.own[0] ?? cell.carry[0]
  if (!cell.busy) return [FREE_TEXT[cell.kind]]
  const end = hm(lead.release, releaseTz(r, lead))
  if (!cell.own.length) {
    // an earlier day's duty ends today: free from then, unless a flight only brought them to another station
    const last = lead.sectors[lead.sectors.length - 1]
    if (last && last.to !== r.person?.base) return [`${narrow ? '↓' : 'Lands'} ${last.to} ${last.arrLocal.time}`]
    return [narrow ? `Off ${end}` : `Off after ${end}`]
  }
  const start = hm(lead.report, reportTz(r, lead))
  // the report is today and it leaves after midnight
  if (lead.kind === 'flight') return narrow ? [routeOf(lead), `report ${start}`, lead.code] : [routeOf(lead), `report ${start} · ${lead.code}`]
  if (lead.kind === 'awol' || lead.kind === 'other') return [lead.code, 'to check']
  return [lead.kind === 'standby' ? lead.code.split(' ')[0] : lead.code, dutyTimes(r, lead, cell.date)]
}

export { nameWords, baseTzOf }
