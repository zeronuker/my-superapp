import { describe, it, expect, vi, beforeEach } from 'vitest'

// A fake cloud under one sync code: id -> { text, sentAt }. `during` runs while a request is on its way.
const { cloud, hooks } = vi.hoisted(() => ({ cloud: new Map(), hooks: { during: null } }))

vi.mock('../../../utils/fetchTimeout', () => ({
  fetchTimeout: async (url, { method, body }) => {
    const id = new URLSearchParams(url.split('?')[1]).get('id')
    await hooks.during?.(method, id)
    let data = {}
    if (method === 'GET' && !id) data = { items: [...cloud].map(([key, v]) => ({ id: key, sentAt: v.sentAt })) }
    else if (method === 'GET') data = { text: cloud.get(id).text }
    else if (method === 'DELETE') cloud.delete(id)
    else { data = { sentAt: Date.now() + 1 }; cloud.set(id, { text: body, sentAt: data.sentAt }) } // the server's time, later than anything before
    return { ok: true, json: async () => data }
  },
}))
vi.mock('./rosterStorage', () => ({ rosterDb: Object.fromEntries(['put', 'remove', 'putMeta', 'removeMeta'].map(k => [k, () => Promise.resolve()])) }))
vi.mock('../../dutylog/store/dutylogStore', () => ({ default: { getState: () => ({ syncCode: 'AAAA-BBBB-CCCC' }) } }))
// a "PDF" here is just the roster as JSON
vi.mock('../../../utils/rosterParse', () => ({ PARSER_VERSION: 1, readRosterPdf: async buf => JSON.parse(new TextDecoder().decode(buf)) }))

import { syncRosters } from './rosterCloud.js'
import { useRosterStore, rosterId } from '../store/rosterStore.js'
import { syncId, toB64, SETTINGS_ID } from '../../../utils/rosterSync.js'

const record = (staffNo, addedAt = 100) => {
  const roster = { airline: 'OD', month: '2026-12', person: { staffNo, name: `P${staffNo}` }, duties: [] }
  return { id: rosterId(roster), roster, pdf: new TextEncoder().encode(JSON.stringify(roster)).buffer, v: 1, addedAt, color: Number(staffNo) }
}
const [me, a, b, c] = ['1', '2', '3', '4'].map(n => record(n))
const upload = (rec, sentAt = 100) => cloud.set(syncId(rec.id), { text: toB64(rec.pdf), sentAt })
const here = () => Object.keys(useRosterStore.getState().records)
const inCloud = rec => cloud.has(syncId(rec.id))

// what the module does on a tap: delete, then ask for a backup pass
const remove = async rec => { await useRosterStore.getState().remove(rec.id); syncRosters() }
// delete `rec` while the first request matching method and id is on its way
const removeDuring = (method, id, rec) => {
  hooks.during = async (m, i) => {
    if (m !== method || i !== id) return
    hooks.during = null
    await remove(rec)
  }
}
const expectGone = rec => {
  expect(here()).not.toContain(rec.id)
  expect(inCloud(rec)).toBe(false)
  expect(JSON.parse(cloud.get(SETTINGS_ID).text).removed[syncId(rec.id)]).toBeGreaterThan(0)
}

describe('a roster deleted while a backup pass is running stays deleted', () => {
  beforeEach(() => {
    cloud.clear()
    hooks.during = null
    useRosterStore.setState({ records: { [me.id]: me, [a.id]: a, [b.id]: b }, masterId: me.id, order: [a.id, b.id], expiry: [], files: {}, settingsAt: 1, removed: {} })
    for (const rec of [me, a, b]) upload(rec)
  })

  it('while the one before it is being deleted from the cloud', async () => {
    removeDuring('DELETE', syncId(a.id), b)
    await remove(a)
    await syncRosters()
    expectGone(a)
    expectGone(b)
  })

  it('while another roster is downloading', async () => {
    upload(c)
    removeDuring('GET', syncId(c.id), b)
    await syncRosters()
    expect(here()).toContain(c.id)
    expectGone(b)
  })

  it('while a newer copy of it is downloading', async () => {
    upload(b, 200)
    removeDuring('GET', syncId(b.id), b)
    await syncRosters()
    expectGone(b)
  })

  it('while it is uploading', async () => {
    cloud.delete(syncId(b.id))
    removeDuring('POST', syncId(b.id), b)
    await syncRosters()
    expectGone(b)
  })
})
