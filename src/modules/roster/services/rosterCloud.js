// Roster backup under the user's sync code (/api/dutylog-sync?kind=roster, the same code as the Duty Log and briefings).
// Each roster PDF goes up as base64, one entry per person-month, plus one 'roster-settings' entry (master, order, expiry list,
// deletions). Opening the module (and coming back to the app) lists the cloud, pulls what this device lacks, drops what another
// device deleted, sends what the cloud lacks and merges the settings. No sync code = device only.
import { fetchTimeout } from '../../../utils/fetchTimeout'
import useDutyLogStore from '../../dutylog/store/dutylogStore'
import { readRosterPdf, PARSER_VERSION } from '../../../utils/rosterParse'
import { useRosterStore, rosterId } from '../store/rosterStore'
import { overPeople } from '../../../utils/rosterMonths'
import { SETTINGS_ID, syncId, toB64, fromB64, mergeSettings, droppedByDeletion, toPull, toPush, staleRemote } from '../../../utils/rosterSync'

async function call(code, method, id, body, label) {
  const params = new URLSearchParams({ code, kind: 'roster' })
  if (id) params.set('id', id)
  if (label) params.set('label', label)
  const res = await fetchTimeout(`/api/dutylog-sync?${params}`, { method, body })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Roster sync failed (${res.status})`)
  return data
}

const label = rec => `${rec.roster.person?.name ?? ''} · ${rec.roster.month}`.slice(0, 60)

let running = null
let again = false

/** One pass, and one more if asked for meanwhile. Resolves { state: 'off' | 'done', pulled, pushed } or throws with a message to show. Passes never overlap. */
export function syncRosters() {
  // a change made while a pass runs may have been missed by it
  if (running) { again = true; return running }
  const passes = async () => {
    let result
    do { again = false; result = await pass() } while (again)
    return result
  }
  running = passes().finally(() => { running = null })
  return running
}

async function pass() {
  const code = useDutyLogStore.getState().syncCode
  if (!code) return { state: 'off' }
  const store = useRosterStore.getState

  let items = (await call(code, 'GET')).items
  const hasSettings = items.some(i => i.id === SETTINGS_ID)
  const remote = hasSettings ? JSON.parse((await call(code, 'GET', SETTINGS_ID)).text) : null
  const local = () => ({ at: store().settingsAt, removed: store().removed, masterId: store().masterId, order: store().order, expiry: store().expiry })
  // deletions from both devices always add up; master, order and expiry list follow the newer copy
  const merged = mergeSettings(local(), remote)
  store().applySettings(merged)

  for (const id of droppedByDeletion(store().records, store().removed)) await store().remove(id)
  const stamp = store().settingsAt // moves if anything is changed here from now on
  const stale = staleRemote(items, store().removed)
  for (const id of stale) await call(code, 'DELETE', id)
  items = items.filter(i => !stale.includes(i.id))

  let pulled = 0
  for (const item of toPull(items, store().records, store().removed)) {
    try {
      const pdf = fromB64((await call(code, 'GET', item.id)).text)
      const roster = await readRosterPdf(pdf.slice(0))
      if (roster.error || overPeople(Object.values(store().records), roster)) continue
      const id = rosterId(roster)
      if (store().records[id]?.addedAt >= item.sentAt || store().removed[item.id] >= item.sentAt) continue // imported or deleted here while this was downloading
      await store().storeRecord({ id, roster, pdf, v: PARSER_VERSION, addedAt: item.sentAt })
      pulled++
    } catch (_) { /* one bad entry must not stop the others */ }
  }
  // the settings may name rosters this device only has now; not over a change made here meanwhile
  if (pulled && store().settingsAt === stamp) store().applySettings({ ...merged, removed: store().removed })

  let pushed = 0
  for (const rec of toPush(store().records, items, store().removed)) {
    if (!store().records[rec.id]) continue // deleted while the ones before it were going up
    const { sentAt } = await call(code, 'POST', syncId(rec.id), toB64(rec.pdf), label(rec))
    // deleted while it was going up: the cloud's copy would be newer than the deletion, and come back
    if (!store().records[rec.id]) { await call(code, 'DELETE', syncId(rec.id)); continue }
    // keep the cloud's time, so this device does not pull its own upload back
    if (sentAt && store().records[rec.id] === rec) await store().storeRecord({ ...rec, addedAt: sentAt })
    pushed++
  }
  const now = local()
  const newDeletions = Object.keys(now.removed).length > Object.keys(remote?.removed ?? {}).length
  if (!remote || now.at > (remote.at ?? 0) || newDeletions) {
    await call(code, 'POST', SETTINGS_ID, JSON.stringify({ v: 1, ...now }))
  }
  return { state: 'done', pulled, pushed }
}
