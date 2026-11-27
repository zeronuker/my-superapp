// Finds a saved briefing's flight in the actual-data inbox (the month's CVR reports export the bookmark sent) by OFP number.
// Used by the OFP attach (together with the OFP) and by the Flight Details tab's ATTACH / REFRESH.

import { listActuals, fetchInboxActual } from './cvrInbox'
import { actualsFromCsv } from '../utils/cvrActual'

// UPDATE ALL looks up dozens of briefings in a row, all in the same few export files: while it runs (`memoizeLookups(true)`) each inbox call is made
// once, so the server's 60-calls-a-minute allowance is not used up. Off otherwise, so ATTACH / REFRESH always read the newest.
let memo = null
export function memoizeLookups(on) { memo = on ? new Map() : null }
const once = (key, fn) => {
  if (!memo) return fn()
  if (!memo.has(key)) memo.set(key, fn().catch(e => { memo?.delete(key); throw e }))
  return memo.get(key)
}
const inboxApi = { list: code => once(`list:${code}`, () => listActuals(code)), fetch: (code, id) => once(`${code}:${id}`, () => fetchInboxActual(code, id)) }

const LOOK_IN = 14   // the newest exports to read: a flight is in the month it flew (the bookmark sends the current month, a backfill all months since a date)

/**
 * The inbox holds two kinds of entry per month: `export-YYYY-MM` (CVR's reports export, CSV) and `duty-YYYY-MM` (the duty report and end
 * times read off each flight's report page, JSON, by OFP number: public/cvr-send.js).
 * -> { ok: true, actual } with the figures plus duty ({ report, end }, ISO UTC, or null), sentAt (when the bookmark sent that export) and attachedAt (now),
 *    or { ok: false, reason: 'no-ofp' | 'nothing-sent' | 'not-found' | 'error', message }.
 * `api` is injectable for tests.
 */
export async function lookupActual(code, ofpNo, api = inboxApi) {
  if (!ofpNo) return { ok: false, reason: 'no-ofp', message: 'This briefing has no OFP number to look the flight up by.' }
  let items
  try { items = await api.list(code) } catch (e) {
    return { ok: false, reason: 'error', message: /no backup/i.test(e.message) ? 'No backup found for this sync code.' : `Could not reach the actual-data inbox: ${e.message}` }
  }
  const exports = items.filter(i => i.id.startsWith('export-')), duties = items.filter(i => i.id.startsWith('duty-'))
  if (!exports.length) return { ok: false, reason: 'nothing-sent', message: 'Nothing sent from CVR yet. On the Voyage Reports page, tap the SuperApp bookmark.' }
  for (const item of exports.slice(0, LOOK_IN)) {
    let csv
    try { csv = await api.fetch(code, item.id) } catch (e) { return { ok: false, reason: 'error', message: `Could not read the CVR export: ${e.message}` } }
    const want = String(ofpNo).trim(), flights = actualsFromCsv(csv)
    const actual = flights.find(a => a.ofpNo === want && a.onBlock) ?? flights.find(a => a.ofpNo === want)
    if (actual) return { ok: true, actual: { ...actual, duty: await dutyFor(code, duties, want, api), sentAt: item.sentAt, attachedAt: Date.now() } }
  }
  return { ok: false, reason: 'not-found', message: `Flight with OFP ${ofpNo} is not in the CVR export yet. Its report may not be submitted: run the bookmark again after it is.` }
}

// The duty report and end times the bookmark read off this flight's report page, or null. A missing or unreadable entry only means no
// duty times: it never stops the attach.
async function dutyFor(code, duties, ofpNo, api) {
  for (const item of duties.slice(0, LOOK_IN)) {
    try {
      const f = (JSON.parse(await api.fetch(code, item.id)).flights ?? []).find(x => String(x.ofpNo) === ofpNo)
      if (f?.report) return { report: f.report, end: f.end ?? null }
    } catch (_) { /* try the next one */ }
  }
  return null
}
