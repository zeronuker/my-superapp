import { rosterDb } from './rosterStorage'
import { personKey, recordsOf, mergeMonths } from '../../../utils/rosterMonths'

// The master's months, put together, as stored on this device (no PDF parsing, so the Home widget stays light), or null.
export async function loadMasterRoster() {
  const [recs, order] = await Promise.all([rosterDb.getAll(), rosterDb.getMeta('order')])
  const rec = recs.find(r => r.id === order?.masterId) ?? recs[0]
  return rec ? mergeMonths(recordsOf(recs, personKey(rec.roster))) : null
}
