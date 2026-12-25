// Read-only: fetches the rosters backed up under a sync code and reads them on this device. It only ever GETs.
// What was read is kept on the device (rosterStorage's meta, 'view:<code>'), apart from its own rosters and never backed up,
// so the code opens at once and offline; a refresh downloads only what is new or changed.
import { fetchTimeout } from '../../../utils/fetchTimeout'
import { readRosterPdf, PARSER_VERSION } from '../../../utils/rosterParse'
import { SETTINGS_ID, fromB64 } from '../../../utils/rosterSync'
import { buildView } from '../../../utils/rosterView'
import { rosterDb } from './rosterStorage'

const AT_ONCE = 5 // downloads side by side
const seen = new Map() // code/id/time -> roster: saves reading again what has not changed
const running = new Map() // code -> the fetch under way, shared by all who ask
const views = new Map() // code -> its last view, with `savedAt`: when it was last checked against the cloud
const forgotten = new Set() // codes removed here: a fetch still under way must not save them again
const keyOf = code => `view:${code}`
const seenKey = (code, item) => `${code}/${item.id}/${item.sentAt}`
export const cachedView = code => views.get(code) ?? null

/** The copy kept on this device, or null. */
export async function savedView(code) {
  const kept = await rosterDb.getMeta(keyOf(code)).catch(() => null)
  if (!kept || views.has(code) || forgotten.has(code)) return cachedView(code)
  // read by an older parser: still shown, but downloaded again at the next refresh
  if (kept.v === PARSER_VERSION) for (const item of kept.items) seen.set(seenKey(code, item), item.roster)
  views.set(code, { ...buildView(kept.items, kept.settings), savedAt: kept.savedAt })
  return views.get(code)
}

/** Drops a code's copy from this device. */
export function forgetView(code) {
  forgotten.add(code)
  views.delete(code)
  for (const key of seen.keys()) if (key.startsWith(`${code}/`)) seen.delete(key)
  return rosterDb.removeMeta(keyOf(code)).catch(() => {})
}

// The cloud says there is nothing (any more) under this code: its copy goes too.
async function gone(code, message) {
  await forgetView(code)
  throw Object.assign(new Error(message), { gone: true })
}

async function get(code, id) {
  const params = new URLSearchParams({ code, kind: 'roster' })
  if (id) params.set('id', id)
  let res = await fetchTimeout(`/api/dutylog-sync?${params}`)
  if (res.status === 429) { // too many requests a minute: wait once
    await new Promise(r => setTimeout(r, 61000))
    res = await fetchTimeout(`/api/dutylog-sync?${params}`)
  }
  const data = await res.json().catch(() => ({}))
  if (res.status === 404 && !id) await gone(code, data.error || 'No backup found for this code')
  if (!res.ok) throw new Error(data.error || `Could not load this code (${res.status})`)
  return data
}

/** The view for a code. */
export function fetchView(code) {
  forgotten.delete(code)
  if (!running.has(code)) running.set(code, readView(code).finally(() => running.delete(code)))
  return running.get(code)
}

async function readView(code) {
  await savedView(code) // so what is on the device already is not downloaded again
  const { items } = await get(code)
  const rosters = items.filter(i => i.id !== SETTINGS_ID)
  if (!rosters.length) await gone(code, 'No rosters are backed up under this code yet.')
  const todo = rosters.filter(i => !seen.has(seenKey(code, i)))
  const download = async () => {
    for (let item = todo.shift(); item; item = todo.shift()) {
      const roster = await readRosterPdf(fromB64((await get(code, item.id)).text))
      if (!roster.error) seen.set(seenKey(code, item), roster)
    }
  }
  const readSettings = async () => {
    if (!items.some(i => i.id === SETTINGS_ID)) return null
    const { masterId, order, removed } = JSON.parse((await get(code, SETTINGS_ID)).text) // not the owner's qualifications
    return { masterId, order, removed }
  }
  const [settings] = await Promise.all([readSettings(), ...Array.from({ length: AT_ONCE }, download)])
  const read = rosters.filter(i => seen.has(seenKey(code, i))).map(i => ({ id: i.id, sentAt: i.sentAt, roster: seen.get(seenKey(code, i)) }))
  if (!read.length) throw new Error('The rosters under this code could not be read.')
  const savedAt = Date.now()
  const view = { ...buildView(read, settings), savedAt }
  if (!forgotten.has(code)) {
    views.set(code, view)
    await rosterDb.putMeta(keyOf(code), { v: PARSER_VERSION, savedAt, items: read, settings }).catch(() => {}) // no room: this visit only
  }
  return view
}
