// The inboxes the CVR bookmark (public/cvr-send.js) fills under this device's sync code (/api/dutylog-sync):
// the OFP inbox (kind=ofp: XmlOFPs, they stay until the pilot removes them) and the actual-data inbox
// (kind=actual: the month's reports export as CSV, one entry a month).

import { fetchTimeout } from '../utils/fetchTimeout'

async function call(code, method, id, kind = 'ofp') {
  const params = new URLSearchParams({ code, kind })
  if (id) params.set('id', id)
  const res = await fetchTimeout(`/api/dutylog-sync?${params}`, { method })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `OFP inbox failed (${res.status})`)
  return data
}

export const listInbox = (code) => call(code, 'GET').then(d => d.items)   // [{ id, label, sentAt }]
export const fetchInboxOfp = (code, id) => call(code, 'GET', id).then(d => d.text)
export const removeInboxOfp = (code, id) => call(code, 'DELETE', id)

export const listActuals = (code) => call(code, 'GET', undefined, 'actual').then(d => d.items)   // [{ id, label, sentAt }], newest first
export const fetchInboxActual = (code, id) => call(code, 'GET', id, 'actual').then(d => d.text)   // the CSV
