// UPDATE ALL (temporary, run once after the CVR backfill bookmark): goes through the saved briefings one at a time and brings each up to date.
//   - a briefing that already has an OFP number (it came from an XmlOFP): its actual data and duty times are looked up and attached;
//   - a manual briefing: the CVR flight with the same route AND date is found in the OFP inbox; if exactly one, that OFP is attached (Flight
//     Details, waypoints, the map redrawn: the same path as OFP → From CVR, which also attaches the actual data);
//   - anything it cannot do beyond doubt is listed for the pilot, with the reason.
// All the real work (storage, the map, the inbox) comes in through `deps`, so the plan is testable on its own.

import { briefingDates, exactMatches } from '../utils/cvrRank'
import { ofpMismatch } from '../utils/ofpAttach'

const ofpNoOf = save => save.route?.flightDetails?.info?.ofpNo ?? null
const REASON = {
  'not-found': 'Not in the CVR export yet (its report may not be submitted, or the backfill did not reach it).',
  'nothing-sent': 'Nothing sent from CVR yet: run the backfill bookmark first.',
}

/**
 * deps: lookupActual(ofpNo) -> { ok, actual } | { ok: false, reason, message }; attachActual(id, actual) -> { ok };
 *       listOfps() -> [{ id, label, sentAt }]; fetchOfp(id) -> text; readOfp(text) -> ofpParse result; toFields(result) -> fields;
 *       attachWithMap(id, fields) -> { ok, actual, note } (opens the briefing, redraws the map, attaches);
 *       tzOf(icao) -> time zone or null.
 * -> { updated: [{ id, name, what }], needsYou: [{ id, name, reason }], stopped, done, total }
 */
export async function runBulkUpdate(saves, deps, { onProgress, shouldStop } = {}) {
  const updated = [], needsYou = []
  let inbox = null
  const total = saves.length

  async function one(save) {
    const ofpNo = ofpNoOf(save)
    if (ofpNo) {
      const r = await deps.lookupActual(ofpNo)
      if (!r.ok) return needsYou.push({ id: save.id, name: save.name, reason: REASON[r.reason] ?? r.message })
      const res = await deps.attachActual(save.id, r.actual)
      if (!res.ok) return needsYou.push({ id: save.id, name: save.name, reason: 'Could not store it on this device.' })
      return updated.push({ id: save.id, name: save.name, what: ['actual data', r.actual.duty ? 'duty times' : null].filter(Boolean).join(' + ') })
    }
    inbox ??= await deps.listOfps()
    const dep = save.route?.dep, arr = save.route?.arr
    const found = exactMatches(inbox, { dep, arr, dates: briefingDates(save, deps.tzOf(dep)) })
    if (!found.length) return needsYou.push({ id: save.id, name: save.name, reason: 'No flight plan on CVR for this route and date.' })
    if (found.length > 1) return needsYou.push({ id: save.id, name: save.name, reason: 'More than one CVR flight on this route and date: add its OFP by hand (OFP → From CVR).' })
    const read = await deps.readOfp(await deps.fetchOfp(found[0].id))
    if (!read.ok) return needsYou.push({ id: save.id, name: save.name, reason: `The flight plan could not be read: ${read.error}` })
    const f = deps.toFields(read)
    if (ofpMismatch(save.route, f)) return needsYou.push({ id: save.id, name: save.name, reason: 'The OFP on CVR is for other airports.' })
    let out = await deps.attachWithMap(save.id, f)
    if (!out.ok && /redraw/i.test(out.note || '')) out = await deps.attachWithMap(save.id, f)   // the map was not ready: once more
    if (!out.ok) return needsYou.push({ id: save.id, name: save.name, reason: out.note || 'The OFP could not be added.' })
    updated.push({ id: save.id, name: save.name, what: `OFP, flight details and map${out.actual ? ' + actual data' : ' (no actual data on CVR for it yet)'}` })
  }

  for (let i = 0; i < total; i++) {
    if (shouldStop?.()) return { updated, needsYou, stopped: true, done: i, total }
    onProgress?.({ i, total, name: saves[i].name })
    try { await one(saves[i]) } catch (e) { needsYou.push({ id: saves[i].id, name: saves[i].name, reason: `Something went wrong: ${e.message}` }) }
  }
  onProgress?.({ i: total, total, name: '' })
  return { updated, needsYou, stopped: false, done: total, total }
}
