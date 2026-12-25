import { beforeEach, describe, expect, it, vi } from 'vitest'

// the device's storage and the cloud, both faked; a "PDF" here is its owner's staff number
const disk = new Map()
vi.mock('./rosterStorage', () => ({
  rosterDb: {
    getMeta: async k => structuredClone(disk.get(k) ?? null),
    putMeta: async (k, v) => { disk.set(k, structuredClone(v)) },
    removeMeta: async k => { disk.delete(k) },
  },
}))
vi.mock('../../../utils/rosterParse', () => ({
  PARSER_VERSION: 1,
  readRosterPdf: async buf => ({ airline: 'OD', month: '2026-12', person: { staffNo: new TextDecoder().decode(buf) }, duties: [] }),
}))
const CODE = 'AAAA-BBBB-CCCC'
let cloud, asked
const answer = (status, body) => ({ ok: status < 400, status, json: async () => body })
vi.mock('../../../utils/fetchTimeout', () => ({
  fetchTimeout: async url => {
    const id = new URL(url, 'http://x').searchParams.get('id')
    asked.push(id ?? 'list')
    if (!cloud) return answer(404, { error: 'no backup found for this code' })
    return id ? answer(200, { text: cloud[id].text }) : answer(200, { items: Object.entries(cloud).map(([key, v]) => ({ id: key, sentAt: v.sentAt })) })
  },
}))
// a fresh start of the app: memory gone, disk kept
const start = async () => { vi.resetModules(); asked = []; return import('./rosterViewCloud.js') }
const people = view => Object.keys(view.records).map(id => id.split(':')[1]).sort()

describe('a viewed code on this device', () => {
  beforeEach(() => {
    disk.clear()
    cloud = {
      a: { sentAt: 1, text: btoa('11') }, b: { sentAt: 2, text: btoa('22') },
      'roster-settings': { sentAt: 3, text: JSON.stringify({ masterId: 'OD:22:2026-12', order: [], expiry: [{ id: 'medical' }] }) },
    }
  })
  it('is there without the cloud after a restart, and without the owner\'s qualifications', async () => {
    await (await start()).fetchView(CODE)
    const app = await start()
    const view = await app.savedView(CODE)
    expect(people(view)).toEqual(['11', '22'])
    expect(view.masterId).toBe('OD:22:2026-12')
    expect(view.savedAt).toBeGreaterThan(0)
    expect(asked).toEqual([])
    expect(JSON.stringify([...disk.values()])).not.toContain('medical')
  })
  it('downloads only what changed, and drops what the owner deleted', async () => {
    await (await start()).fetchView(CODE)
    cloud.b.sentAt = 9
    cloud.c = { sentAt: 10, text: btoa('33') }
    delete cloud.a
    const app = await start()
    expect(people(await app.fetchView(CODE))).toEqual(['22', '33'])
    expect(asked.sort()).toEqual(['b', 'c', 'list', 'roster-settings'])
    expect(people(await (await start()).savedView(CODE))).toEqual(['22', '33'])
  })
  it('reads everything again after a parser fix, and shows the old copy until then', async () => {
    await (await start()).fetchView(CODE)
    disk.get(`view:${CODE}`).v = 0
    const app = await start()
    expect(people(await app.savedView(CODE))).toEqual(['11', '22'])
    await app.fetchView(CODE)
    expect(asked).toContain('a')
  })
  it('is deleted with its code, also while a refresh is under way', async () => {
    const app = await start()
    const busy = app.fetchView(CODE)
    await app.forgetView(CODE)
    await busy
    expect([disk.size, app.cachedView(CODE), await app.savedView(CODE)]).toEqual([0, null, null])
  })
  it('is deleted when the cloud has nothing under the code, but kept when it cannot be reached', async () => {
    await (await start()).fetchView(CODE)
    const kept = cloud
    cloud = { a: { get text() { throw new Error('no connection') }, sentAt: 50 } }
    await expect((await start()).fetchView(CODE)).rejects.toThrow('no connection')
    expect(disk.size).toBe(1)
    cloud = null
    await expect((await start()).fetchView(CODE)).rejects.toMatchObject({ gone: true })
    expect(disk.size).toBe(0)
    cloud = kept
    expect(people(await (await start()).fetchView(CODE))).toEqual(['11', '22'])
  })
})
