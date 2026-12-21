// Calendar file (.ics) for one roster (pure): one event per flight, standby or training duty, an all-day event for
// leave. Times are UTC, so every calendar app shows them in the phone's own zone.
import { BUSY_KINDS, routeOf } from './rosterCompare.js'
import { addDays } from './rosterTime.js'

const esc = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const stamp = iso => iso.replace(/[-:]/g, '').replace(/\.\d+/, '').replace(/Z?$/, 'Z')
const day = iso => iso.replace(/-/g, '')

// RFC 5545: lines are cut at 75 characters; the next line starts with one space
function fold(line) {
  const out = []
  let rest = line
  while (rest.length > 74) { out.push(rest.slice(0, 74)); rest = ` ${rest.slice(74)}` }
  out.push(rest)
  return out.join('\r\n')
}

const hhmm = iso => iso.slice(11, 16)

export function buildIcs(r, nowIso = new Date().toISOString()) {
  const who = r.person?.name ?? 'Roster'
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ClaudeBorne//Roster//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(`Roster ${who}`)}`]
  for (const d of r.duties) {
    const uid = `${r.airline}-${r.person?.staffNo ?? who}-${d.report}-${d.code}@claudeborne`.replace(/\s+/g, '')
    lines.push('BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${stamp(nowIso)}`)
    if (BUSY_KINDS.has(d.kind)) {
      const title = d.kind === 'flight' ? `${d.code} ${routeOf(d)}` : d.code
      const detail = [`Report ${hhmm(d.report)}Z, release ${hhmm(d.release)}Z`, ...d.sectors.map(s => `${s.flt} ${s.from}-${s.to} ${hhmm(s.dep)}Z-${hhmm(s.arr)}Z${s.dh ? ' (DH)' : ''}`)]
      if (d.crew?.length) detail.push('', 'Crew:', ...d.crew.map(c => `${c.name} (${c.rank}${c.pic ? ', PIC' : ''})`))
      lines.push(`DTSTART:${stamp(d.report)}`, `DTEND:${stamp(d.release)}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(detail.join('\n'))}`)
    } else if (d.kind === 'leave') {
      lines.push(`DTSTART;VALUE=DATE:${day(d.date)}`, `DTEND;VALUE=DATE:${day(addDays(d.date, 1))}`, `SUMMARY:${esc(d.label ?? 'Leave')}`)
    } else { lines.pop(); lines.pop(); lines.pop(); continue }
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}

export const icsName = r => `roster-${r.person?.staffNo ?? r.airline}-${r.month}.ics`
