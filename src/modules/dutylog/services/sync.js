import { fetchTimeout } from '../../../utils/fetchTimeout'

// Anonymous backup/restore for duty logs via /api/dutylog-sync (Firestore-backed).
// The sync code is the only credential — no accounts involved.

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no 0/O, 1/I/L — avoids visual ambiguity

// Matches the XXXX-XXXX-XXXX shape generateSyncCode() produces — used to tell
// a genuine scanned sync code apart from an unrelated QR code's contents.
export const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{4}-[${CODE_ALPHABET}]{4}-[${CODE_ALPHABET}]{4}$`)

export function generateSyncCode() {
  const groups = []
  for (let g = 0; g < 3; g++) {
    let group = ''
    for (let i = 0; i < 4; i++) {
      group += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
    }
    groups.push(group)
  }
  return groups.join('-')
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

async function request(method, url, body) {
  const send = () => fetchTimeout(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  let res = await send()
  // The server allows 20 duty-log requests a minute and a line of row SYNCs can reach it: wait, once.
  if (res.status === 429) {
    await sleep(Math.min(60, Number(res.headers?.get?.('Retry-After')) || 5) * 1000)
    res = await send()
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    const err = new Error(data.error || `sync failed (${res.status})`)
    err.status = res.status
    throw err
  }
}

const put = (url, body) => request('PUT', url, body)

export const deleteLogCopy = (code, logId, deviceId) =>
  request('DELETE', `/api/dutylog-sync?code=${encodeURIComponent(code)}&logId=${encodeURIComponent(logId)}&deviceId=${encodeURIComponent(deviceId)}`)

// Every duty log, as a set: the cloud copy becomes exactly these.
export const pushLogs = (code, logs, deviceId) =>
  put(`/api/dutylog-sync?code=${encodeURIComponent(code)}`, { logs, deviceId })

// Just this one log: the cloud replaces (or adds) it and leaves the others alone.
export const pushLog = (code, log, deviceId) =>
  put(`/api/dutylog-sync?code=${encodeURIComponent(code)}&logId=${encodeURIComponent(log.id)}`, { log, deviceId })

// Read-only — no ownership check, no side effects on either device.
export async function viewLogs(code) {
  const res = await fetchTimeout(`/api/dutylog-sync?code=${encodeURIComponent(code)}`)
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    const err = new Error(data.error || `view failed (${res.status})`)
    err.status = res.status
    throw err
  }
  const data = await res.json()
  return data.logs ?? []
}

// Force-claims ownership of the code for this device, then returns its logs.
export async function claimAndRestore(code, deviceId) {
  const res = await fetchTimeout(`/api/dutylog-sync?code=${encodeURIComponent(code)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deviceId }),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    const err = new Error(data.error || `restore failed (${res.status})`)
    err.status = res.status
    throw err
  }
  const data = await res.json()
  return data.logs ?? []
}
