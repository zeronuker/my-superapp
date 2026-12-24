// Read-only: fetches the rosters backed up under a sync code and reads them on this device. It only ever GETs,
// and stores nothing but the list of codes and the one being viewed (localStorage).
import { fetchTimeout } from '../../../utils/fetchTimeout'
import { readRosterPdf } from '../../../utils/rosterParse'
import { SETTINGS_ID, fromB64 } from '../../../utils/rosterSync'
import { buildView } from '../../../utils/rosterView'

const KEY = 'cp_roster_view_codes'
export const loadCodes = () => { try { return JSON.parse(localStorage.getItem(KEY)) || [] } catch (_) { return [] } }
export const saveCodes = list => { try { localStorage.setItem(KEY, JSON.stringify(list)) } catch (_) { /* private mode: for this visit only */ } }

const OPEN_KEY = 'cp_roster_view_open'
export const loadOpen = () => { try { return localStorage.getItem(OPEN_KEY) } catch (_) { return null } }
export const saveOpen = code => { try { code ? localStorage.setItem(OPEN_KEY, code) : localStorage.removeItem(OPEN_KEY) } catch (_) { /* private mode */ } }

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

/** The view for a code. `seen` (id -> item) saves reading again what has not changed. */
export async function fetchView(code, seen = new Map()) {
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
  return buildView(read, settings)
}
