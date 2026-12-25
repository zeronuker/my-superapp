// Read-only: fetches the rosters backed up under a sync code and reads them on this device. It only ever GETs,
// and stores nothing: what was read stays in memory for this visit.
import { fetchTimeout } from '../../../utils/fetchTimeout'
import { readRosterPdf } from '../../../utils/rosterParse'
import { SETTINGS_ID, fromB64 } from '../../../utils/rosterSync'
import { buildView } from '../../../utils/rosterView'

const seen = new Map() // code/id/time -> roster: saves reading again what has not changed
const running = new Map() // code -> the fetch under way, shared by all who ask
const views = new Map() // code -> its last view
export const cachedView = code => views.get(code) ?? null

async function get(code, id) {
  const params = new URLSearchParams({ code, kind: 'roster' })
  if (id) params.set('id', id)
  let res = await fetchTimeout(`/api/dutylog-sync?${params}`)
  if (res.status === 429) { // too many requests a minute: wait once
    await new Promise(r => setTimeout(r, 61000))
    res = await fetchTimeout(`/api/dutylog-sync?${params}`)
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Could not load this code (${res.status})`)
  return data
}

/** The view for a code. */
export function fetchView(code) {
  if (!running.has(code)) running.set(code, readView(code).finally(() => running.delete(code)))
  return running.get(code)
}

async function readView(code) {
  const { items } = await get(code)
  const settings = items.some(i => i.id === SETTINGS_ID) ? JSON.parse((await get(code, SETTINGS_ID)).text) : null
  const read = []
  for (const item of items) {
    if (item.id === SETTINGS_ID) continue
    const key = `${code}/${item.id}/${item.sentAt}`
    if (!seen.has(key)) {
      const roster = await readRosterPdf(fromB64((await get(code, item.id)).text))
      if (roster.error) continue
      seen.set(key, roster)
    }
    read.push({ id: item.id, sentAt: item.sentAt, roster: seen.get(key) })
  }
  if (!read.length) throw new Error('No rosters are backed up under this code yet.')
  const view = buildView(read, settings)
  views.set(code, view)
  return view
}
