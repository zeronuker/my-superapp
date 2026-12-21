import { rosterDb } from './rosterStorage'

// The master roster as stored on this device (no PDF parsing, so the Home widget stays light), or null.
export async function loadMasterRoster() {
  const [recs, order] = await Promise.all([rosterDb.getAll(), rosterDb.getMeta('order')])
  const rec = recs.find(r => r.id === order?.masterId) ?? recs[0]
  return rec?.roster ?? null
}
