// Finds a saved briefing's flight in the actual-data inbox (the month's CVR reports export the bookmark sent) by OFP number.
// Used by the OFP attach (together with the OFP) and by the Flight Details tab's ATTACH / REFRESH.

import { listActuals, fetchInboxActual } from './cvrInbox'
import { findActual } from '../utils/cvrActual'

const LOOK_IN = 4   // the newest exports to read: a flight is in the month it flew, and the bookmark sends the current month

/**
 * -> { ok: true, actual } with the figures plus sentAt (when the bookmark sent that export) and attachedAt (now),
 *    or { ok: false, reason: 'no-ofp' | 'nothing-sent' | 'not-found' | 'error', message }.
 * `api` is injectable for tests.
 */
export async function lookupActual(code, ofpNo, api = { list: listActuals, fetch: fetchInboxActual }) {
  if (!ofpNo) return { ok: false, reason: 'no-ofp', message: 'This briefing has no OFP number to look the flight up by.' }
  let items
  try { items = await api.list(code) } catch (e) {
    return { ok: false, reason: 'error', message: /no backup/i.test(e.message) ? 'No backup found for this sync code.' : `Could not reach the actual-data inbox: ${e.message}` }
  }
  if (!items.length) return { ok: false, reason: 'nothing-sent', message: 'Nothing sent from CVR yet. On the Voyage Reports page, tap the SuperApp bookmark.' }
  for (const item of items.slice(0, LOOK_IN)) {
    let csv
    try { csv = await api.fetch(code, item.id) } catch (e) { return { ok: false, reason: 'error', message: `Could not read the CVR export: ${e.message}` } }
    const actual = findActual(csv, ofpNo)
    if (actual) return { ok: true, actual: { ...actual, sentAt: item.sentAt, attachedAt: Date.now() } }
  }
  return { ok: false, reason: 'not-found', message: `Flight with OFP ${ofpNo} is not in the CVR export yet. Its report may not be submitted: run the bookmark again after it is.` }
}
