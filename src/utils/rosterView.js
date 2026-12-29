// Looking at the rosters under another sync code (pure): the codes remembered on this device, and what to show
// from what was read. Nothing here is stored but the codes.
import { giveColors } from '../modules/roster/rosterUi.js'
import { SETTINGS_ID } from './rosterSync.js'

export const MAX_VIEW_CODES = 5

/** The codes list with this one in it: a code already there keeps its place (and takes the new name).
 *  [{ code, name, color, seed, rank }] (seed and rank draw the owner's face) */
export function rememberCode(list, code, name, seed, rank) {
  if (list.some(c => c.code === code)) return list.map(c => (c.code === code ? { ...c, name, seed, rank } : c))
  return [...list, { code, name, seed, rank }].slice(-MAX_VIEW_CODES)
}

/** Each code with a colour number for good, as people have (giveColors): the lowest no other code and not you (`mine`) have. */
export function colorCodes(list, mine) {
  const used = new Set([mine, ...list.map(c => c.color)])
  return list.map(c => {
    if (c.color !== undefined) return c
    let color = 0
    while (used.has(color)) color++
    used.add(color)
    return { ...c, color }
  })
}

/** 'CAPT' for its chip; two codes of the same owner are told apart by the code's last four. */
export const chipName = (list, c) =>
  list.filter(x => x.name === c.name).length > 1 ? `${c.name} · ${c.code.slice(-4)}` : c.name

/** The rosters read from a code, with its owner's master and order. `items`: [{ id, sentAt, roster }]. */
export function buildView(items, settings) {
  const removed = settings?.removed ?? {}
  const recs = items
    .filter(i => i.id !== SETTINGS_ID && (removed[i.id] ?? 0) < i.sentAt)
    .map(i => {
      const r = i.roster
      return { id: `${r.airline}:${r.person?.staffNo || r.person?.name || '?'}:${r.month}`, roster: r, addedAt: i.sentAt }
    })
  const byId = new Map(recs.map(r => [r.id, r]))
  const masterId = byId.has(settings?.masterId) ? settings.masterId : (recs[0]?.id ?? null)
  const wanted = (settings?.order ?? []).filter(id => byId.has(id) && id !== masterId)
  const order = [...wanted, ...recs.map(r => r.id).filter(id => id !== masterId && !wanted.includes(id))]
  const coloured = giveColors([masterId, ...order].filter(Boolean).map(id => byId.get(id)))
  return { records: Object.fromEntries(coloured.map(r => [r.id, r])), masterId, order }
}

/** True when `got` brings nothing the view on screen lacks. Its `cloudOrder` is the order it came with, before any tapping. */
export function sameView(shown, got) {
  const ids = Object.keys(got.records)
  return shown.masterId === got.masterId && String(shown.cloudOrder) === String(got.order) &&
    ids.length === Object.keys(shown.records).length && ids.every(id => shown.records[id]?.roster === got.records[id].roster)
}
