// What the Home "Next duty" card says about the master roster at an instant (pure).
import { liveStatus, routeShort } from './rosterCompare.js'

/** '2D 5H' / '5H 31M' / '31M' until a time. */
export function countdown(ms, nowMs) {
  const m = Math.max(0, Math.floor((ms - nowMs) / 60000))
  if (m >= 1440) return `${Math.floor(m / 1440)}D ${Math.floor((m % 1440) / 60)}H`
  if (m >= 60) return `${Math.floor(m / 60)}H ${m % 60}M`
  return `${m}M`
}

/** { label, big, sub, live } or null when the roster has nothing to say (no duty ahead). */
export function widgetInfo(r, nowMs) {
  const s = liveStatus(r, nowMs)
  if (s.state === 'flying') return { label: 'IN FLIGHT', big: s.sector.flt, sub: `${s.sector.from}→${s.sector.to}`, live: true }
  if (s.state === 'duty') return { label: 'ON DUTY', big: s.duty.code, sub: routeShort(s.duty), live: true }
  if (s.state === 'standby' || s.state === 'training') return { label: s.state.toUpperCase(), big: s.duty.code.split(' ')[0], sub: '', live: true }
  if (!s.next) return null
  const n = s.next
  return { label: 'NEXT DUTY', big: countdown(Date.parse(n.report), nowMs), sub: `${n.kind === 'flight' ? n.code : n.code.split(' ')[0]}${n.kind === 'flight' ? ` ${routeShort(n)}` : ''}`, live: false }
}
