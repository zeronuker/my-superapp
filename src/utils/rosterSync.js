// What the Roster backup does with the cloud list (pure). A roster is stored under the sync code as base64 text, one
// entry per person-month, plus one 'roster-settings' entry (master, order, expiry list, deletions).
export const SETTINGS_ID = 'roster-settings'

/** Local roster id ('FY:5218:2026-12') -> a cloud entry id the server accepts (letters, digits and dashes, 64 at most). */
export const syncId = rosterId => String(rosterId).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64)

export function toB64(buffer) {
  const bytes = new Uint8Array(buffer)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

export function fromB64(text) {
  const s = atob(text)
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out.buffer
}

/** Settings from two devices: the newer one wins; deletions from both are kept (the later time per roster). */
export function mergeSettings(local, remote) {
  if (!remote) return local
  const removed = { ...(local.removed ?? {}) }
  for (const [k, t] of Object.entries(remote.removed ?? {})) removed[k] = Math.max(removed[k] ?? 0, t)
  const winner = (remote.at ?? 0) > (local.at ?? 0) ? remote : local
  return { ...winner, removed }
}

/** Local records that another device deleted after this one stored them. [rosterId] */
export const droppedByDeletion = (records, removed) =>
  Object.values(records).filter(r => (removed[syncId(r.id)] ?? 0) > r.addedAt).map(r => r.id)

/** Cloud entries this device lacks, or has an older copy of (imported again on another device), and nobody deleted since. [{ id, label, sentAt }] */
export function toPull(remoteItems, records, removed) {
  const have = new Map(Object.values(records).map(r => [syncId(r.id), r.addedAt]))
  return remoteItems.filter(i => i.id !== SETTINGS_ID && i.sentAt > (have.get(i.id) ?? 0) && (removed[i.id] ?? 0) < i.sentAt)
}

/** Local rosters the cloud lacks, or has an older copy of (imported again since). A pulled roster keeps the cloud's own sent time as its addedAt, so it is never sent back. [record] */
export function toPush(records, remoteItems, removed) {
  const sent = new Map(remoteItems.map(i => [i.id, i.sentAt]))
  return Object.values(records).filter(r => {
    const id = syncId(r.id)
    return (removed[id] ?? 0) < r.addedAt && (!sent.has(id) || r.addedAt > sent.get(id))
  })
}

/** Cloud entries a device deleted after they were sent: remove them there too. [id] */
export const staleRemote = (remoteItems, removed) =>
  remoteItems.filter(i => i.id !== SETTINGS_ID && (removed[i.id] ?? 0) >= i.sentAt).map(i => i.id)
