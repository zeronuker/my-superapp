import { describe, it, expect, vi, beforeEach } from 'vitest'

// A stand-in for Firestore: every document in one Map, keyed by its full path.
const fb = vi.hoisted(() => {
  const docs = new Map()
  const writes = []   // every write, so a test can check HOW a document was written
  const docRef = (path) => ({
    get: async () => { const d = docs.get(path); return { exists: d !== undefined, id: path.split('/').pop(), data: () => d } },
    set: async (v, opts) => { writes.push(['set', path, opts?.merge ? 'merge' : 'replace']); docs.set(path, opts?.merge ? { ...docs.get(path), ...v } : v) },
    update: async (v) => { writes.push(['update', path, Object.keys(v)]); if (!docs.has(path)) throw new Error('NOT_FOUND'); docs.set(path, { ...docs.get(path), ...v }) },
    delete: async () => { docs.delete(path) },
    collection: (name) => collRef(`${path}/${name}`),
  })
  const collRef = (path) => ({
    doc: (id) => docRef(`${path}/${id}`),
    count: () => ({
      get: async () => ({
        data: () => ({ count: [...docs.keys()].filter(p => p.startsWith(`${path}/`) && !p.slice(path.length + 1).includes('/')).length }),
      }),
    }),
    select: (...fields) => ({
      get: async () => ({
        docs: [...docs.entries()]
          .filter(([p]) => p.startsWith(`${path}/`) && !p.slice(path.length + 1).includes('/'))
          .map(([p, v]) => ({ id: p.split('/').pop(), data: () => Object.fromEntries(fields.map(f => [f, v[f]])) })),
      }),
    }),
  })
  return { docs, writes, db: { collection: (name) => collRef(name) } }
})
vi.mock('firebase-admin/app', () => ({ getApps: () => [{}], initializeApp: () => ({}), cert: (c) => c }))
vi.mock('firebase-admin/firestore', () => ({ getFirestore: () => fb.db }))

import handler from './dutylog-sync.js'

const CODE = 'ABCD-EFGH-JKMN'
const entry = (id, name = id) => ({ id, name, savedAt: 5, route: { pts: [[1, 2]] }, mapSnapshot: 'img' })

function call(method, { query = {}, body, origin } = {}) {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v }, status(c) { this.code = c; return this }, json(b) { this.body = b; return this }, end() { return this } }
  const req = { method, headers: { 'x-forwarded-for': `ip-${Math.random()}`, origin }, query: { code: CODE, kind: 'briefing', ...query }, body }
  return handler(req, res).then(() => res)
}

beforeEach(() => { fb.docs.clear(); fb.writes.length = 0 })

describe('briefing endpoints', () => {
  it('PUT creates the code with an owner, GET lists and fetches (nested arrays survive)', async () => {
    expect((await call('PUT', { query: { id: 'a' }, body: { deviceId: 'dev1', entry: entry('a', 'Alpha') } })).code).toBe(200)
    expect(fb.docs.get(`dutylogs/${CODE}`).ownerDeviceId).toBe('dev1')

    expect((await call('GET')).body).toEqual({ items: [{ id: 'a', name: 'Alpha', savedAt: 5, mapParts: 0, satParts: 0, windParts: 0, row: null }] })
    expect((await call('GET', { query: { id: 'a' } })).body.entry).toEqual(entry('a', 'Alpha'))
  })

  it('refuses a device that is not the owner', async () => {
    await call('PUT', { query: { id: 'a' }, body: { deviceId: 'dev1', entry: entry('a') } })
    expect((await call('PUT', { query: { id: 'b' }, body: { deviceId: 'dev2', entry: entry('b') } })).code).toBe(403)
    expect((await call('DELETE', { query: { id: 'a', deviceId: 'dev2' } })).code).toBe(403)
    expect(fb.docs.has(`dutylogs/${CODE}/briefings/a`)).toBe(true)
  })

  it('DELETE by the owner removes it; POST transfers ownership and lists', async () => {
    await call('PUT', { query: { id: 'a' }, body: { deviceId: 'dev1', entry: entry('a') } })
    await call('PUT', { query: { id: 'b' }, body: { deviceId: 'dev1', entry: entry('b') } })
    expect((await call('DELETE', { query: { id: 'a', deviceId: 'dev1' } })).code).toBe(200)

    const claim = await call('POST', { body: { deviceId: 'dev2' } })
    expect(claim.body.items.map(i => i.id)).toEqual(['b'])
    expect(fb.docs.get(`dutylogs/${CODE}`).ownerDeviceId).toBe('dev2')
  })

  it('shares the code with the duty logs without touching them', async () => {
    fb.docs.set(`dutylogs/${CODE}`, { logs: [{ id: 'L' }], updatedAt: 1, ownerDeviceId: 'dev1' })
    await call('PUT', { query: { id: 'a' }, body: { deviceId: 'dev1', entry: entry('a') } })
    expect(fb.docs.get(`dutylogs/${CODE}`).logs).toEqual([{ id: 'L' }])
  })

  it('keeps a map picture bigger than one document in pieces and gives it back whole', async () => {
    const pieces = ['a'.repeat(700_000), 'b'.repeat(700_000), 'c'.repeat(10)]
    for (const [n, data] of pieces.entries()) {
      expect((await call('PUT', { query: { id: 'a', part: String(n) }, body: { deviceId: 'dev1', data } })).code).toBe(200)
    }
    await call('PUT', { query: { id: 'a' }, body: { deviceId: 'dev1', mapParts: 3, entry: { ...entry('a'), mapSnapshot: null } } })

    expect((await call('GET')).body.items).toEqual([{ id: 'a', name: 'a', savedAt: 5, mapParts: 3, satParts: 0, windParts: 0, row: null }])
    const got = (await call('GET', { query: { id: 'a' } })).body
    expect(got.mapParts).toBe(3)
    const back = []
    for (let n = 0; n < got.mapParts; n++) back.push((await call('GET', { query: { id: 'a', part: String(n) } })).body.data)
    expect(back).toEqual(pieces)
  })

  it('deleting a briefing deletes its map pieces; pieces obey the owner and size rules', async () => {
    await call('PUT', { query: { id: 'a', part: '0' }, body: { deviceId: 'dev1', data: 'img' } })
    await call('PUT', { query: { id: 'a' }, body: { deviceId: 'dev1', mapParts: 1, entry: entry('a') } })
    expect((await call('PUT', { query: { id: 'a', part: '1' }, body: { deviceId: 'dev2', data: 'x' } })).code).toBe(403)
    expect((await call('PUT', { query: { id: 'a', part: '1' }, body: { deviceId: 'dev1', data: 'x'.repeat(950_000) } })).code).toBe(413)
    expect((await call('PUT', { query: { id: 'a', part: '99' }, body: { deviceId: 'dev1', data: 'x' } })).code).toBe(400)

    await call('DELETE', { query: { id: 'a', deviceId: 'dev1' } })
    expect([...fb.docs.keys()].filter(k => k.includes('/briefings/'))).toEqual([])
  })

  it('lists the row summary stored with each briefing, and refuses a bad one', async () => {
    const row = { flight: 'MH1', dep: 'WMKK', arr: 'WSSS', isOfp: true }
    await call('PUT', { query: { id: 'a' }, body: { deviceId: 'dev1', mapParts: 0, row, entry: entry('a', 'Alpha') } })
    expect((await call('GET')).body.items[0].row).toEqual(row)
    expect((await call('PUT', { query: { id: 'b' }, body: { deviceId: 'dev1', row: [1], entry: entry('b') } })).code).toBe(400)
    expect((await call('PUT', { query: { id: 'b' }, body: { deviceId: 'dev1', row: { x: 'y'.repeat(2500) }, entry: entry('b') } })).code).toBe(400)
  })

  it('rejects a mismatched entry, a bad id, an oversize briefing and an unknown code', async () => {
    expect((await call('PUT', { query: { id: 'a' }, body: { deviceId: 'd', entry: entry('zzz') } })).code).toBe(400)
    expect((await call('GET', { query: { id: '../x' } })).code).toBe(400)
    const big = { ...entry('a'), mapSnapshot: 'x'.repeat(950_000) }
    expect((await call('PUT', { query: { id: 'a' }, body: { deviceId: 'd', entry: big } })).code).toBe(413)
    expect((await call('GET')).code).toBe(404)
  })
})

describe('OFP inbox (kind=ofp)', () => {
  const CVR = 'https://cvr.batikair.com.my'
  const ofp = (method, query = {}, extra = {}) => call(method, { query: { kind: 'ofp', ...query }, ...extra })
  beforeEach(() => { fb.docs.set(`dutylogs/${CODE}`, { logs: [], updatedAt: 1, ownerDeviceId: 'dev1' }) })

  it('the CVR site posts an OFP; the app lists it (newest first), fetches it and deletes it', async () => {
    const sent = await ofp('POST', { id: 'OD1703-2026-11-07-TWU-BKI', label: 'OD1703 TWU-BKI 07NOV' }, { body: '<FlightPlan/>', origin: CVR })
    expect(sent.code).toBe(200)
    expect(sent.headers['Access-Control-Allow-Origin']).toBe(CVR)
    await new Promise(r => setTimeout(r, 2))
    await ofp('POST', { id: 'OD1704', label: 'OD1704' }, { body: 'x' })

    const items = (await ofp('GET')).body.items
    expect(items.map(i => i.id)).toEqual(['OD1704', 'OD1703-2026-11-07-TWU-BKI'])
    expect(items[1]).toEqual({ id: 'OD1703-2026-11-07-TWU-BKI', label: 'OD1703 TWU-BKI 07NOV', sentAt: expect.any(Number) })
    expect((await ofp('GET', { id: 'OD1703-2026-11-07-TWU-BKI' })).body.text).toBe('<FlightPlan/>')

    expect((await ofp('DELETE', { id: 'OD1704' })).code).toBe(200)
    expect((await ofp('GET')).body.items.map(i => i.id)).toEqual(['OD1703-2026-11-07-TWU-BKI'])
  })

  it('leaves the duty logs and briefings alone, and gives the CVR site no access to anything else', async () => {
    await ofp('POST', { id: 'a' }, { body: 'x' })
    expect(fb.docs.get(`dutylogs/${CODE}`).logs).toEqual([])
    expect((await call('GET', { origin: CVR })).headers['Access-Control-Allow-Origin']).toBeUndefined()
  })

  it('refuses an unknown code, a missing or bad id, an empty or oversize OFP', async () => {
    fb.docs.clear()
    expect((await ofp('POST', { id: 'a' }, { body: 'x' })).code).toBe(404)
    fb.docs.set(`dutylogs/${CODE}`, { logs: [] })
    expect((await ofp('POST', {}, { body: 'x' })).code).toBe(400)
    expect((await ofp('POST', { id: '../x' }, { body: 'x' })).code).toBe(400)
    expect((await ofp('POST', { id: 'a' }, { body: '' })).code).toBe(400)
    expect((await ofp('POST', { id: 'a' }, { body: 'x'.repeat(4_100_000) })).code).toBe(413)
    expect((await ofp('GET', { id: 'nope' })).code).toBe(404)
  })

  it('stores an OFP gzipped, so one bigger than a document still fits and comes back whole', async () => {
    const big = '<FlightPlan>' + Array.from({ length: 30_000 }, (_, n) => `<Waypoint id="${n}" name="FIX${n}"/>`).join('') + 'é</FlightPlan>'
    expect(big.length).toBeGreaterThan(1_000_000)
    expect((await ofp('POST', { id: 'long' }, { body: big })).code).toBe(200)
    expect(fb.docs.get(`dutylogs/${CODE}/ofps/long`).gz.length).toBeLessThan(900_000)
    expect((await ofp('GET', { id: 'long' })).body.text).toBe(big)
  })

  it('still reads an OFP stored before they were gzipped', async () => {
    fb.docs.set(`dutylogs/${CODE}/ofps/old`, { text: '<FlightPlan/>', label: 'OD1', sentAt: 1 })
    expect((await ofp('GET', { id: 'old' })).body.text).toBe('<FlightPlan/>')
  })
})

describe('Actual-data inbox (kind=actual)', () => {
  const CVR = 'https://cvr.batikair.com.my'
  const act = (method, query = {}, extra = {}) => call(method, { query: { kind: 'actual', ...query }, ...extra })
  const CSV = 'No,Flight Date,OFP REF CODE\n1,25/Nov/2026,198537\n'
  beforeEach(() => { fb.docs.set(`dutylogs/${CODE}`, { logs: [], updatedAt: 1, ownerDeviceId: 'dev1' }) })

  it('the CVR site posts the month\'s export; the app lists it, fetches it whole and deletes it', async () => {
    const sent = await act('POST', { id: 'export-2026-11', label: 'REPORTS 2026-11' }, { body: CSV, origin: CVR })
    expect(sent.code).toBe(200)
    expect(sent.headers['Access-Control-Allow-Origin']).toBe(CVR)
    expect((await act('GET')).body.items).toEqual([{ id: 'export-2026-11', label: 'REPORTS 2026-11', sentAt: expect.any(Number) }])
    expect((await act('GET', { id: 'export-2026-11' })).body.text).toBe(CSV)
    expect(fb.docs.get(`dutylogs/${CODE}/actuals/export-2026-11`).gz).toBeTruthy()
    expect((await act('DELETE', { id: 'export-2026-11' })).code).toBe(200)
    expect((await act('GET')).body.items).toEqual([])
  })

  it('a second run replaces the month\'s entry instead of adding another', async () => {
    await act('POST', { id: 'export-2026-11' }, { body: CSV })
    await act('POST', { id: 'export-2026-11' }, { body: CSV + '2,26/Nov/2026,198600\n' })
    expect((await act('GET')).body.items).toHaveLength(1)
    expect((await act('GET', { id: 'export-2026-11' })).body.text).toContain('198600')
  })

  it('keeps it apart from the OFP inbox and the logs, and gives the CVR site nothing else', async () => {
    await act('POST', { id: 'export-2026-11' }, { body: CSV })
    expect((await call('GET', { query: { kind: 'ofp' } })).body.items).toEqual([])
    expect(fb.docs.get(`dutylogs/${CODE}`).logs).toEqual([])
    expect((await call('GET', { origin: CVR })).headers['Access-Control-Allow-Origin']).toBeUndefined()
  })

  it('refuses an unknown code, a missing or bad id, an empty or oversize export', async () => {
    fb.docs.clear()
    expect((await act('POST', { id: 'a' }, { body: CSV })).code).toBe(404)
    fb.docs.set(`dutylogs/${CODE}`, { logs: [] })
    expect((await act('POST', {}, { body: CSV })).code).toBe(400)
    expect((await act('POST', { id: '../x' }, { body: CSV })).code).toBe(400)
    expect((await act('POST', { id: 'a' }, { body: '' })).code).toBe(400)
    expect((await act('POST', { id: 'a' }, { body: 'x'.repeat(4_100_000) })).code).toBe(413)
    expect((await act('GET', { id: 'nope' })).code).toBe(404)
  })
})

describe('picture pieces: map, cloud (sat) and winds (wind)', () => {
  const put = (query, body) => call('PUT', { query: { id: 'a', ...query }, body: { deviceId: 'dev1', ...body } })

  it('keeps each picture in its own pieces and gives all three back whole', async () => {
    const maps = ['m'.repeat(700_000), 'M'.repeat(5)]
    const sats = ['s'.repeat(700_000), 'S'.repeat(300_000)]
    const winds = ['w'.repeat(300_000)]
    for (const [n, data] of maps.entries()) expect((await put({ part: String(n) }, { data })).code).toBe(200)
    for (const [n, data] of sats.entries()) expect((await put({ part: String(n), what: 'sat' }, { data })).code).toBe(200)
    for (const [n, data] of winds.entries()) expect((await put({ part: String(n), what: 'wind' }, { data })).code).toBe(200)
    expect((await put({}, { mapParts: 2, satParts: 2, windParts: 1, entry: { ...entry('a'), mapSnapshot: null } })).code).toBe(200)

    expect((await call('GET')).body.items).toEqual([{ id: 'a', name: 'a', savedAt: 5, mapParts: 2, satParts: 2, windParts: 1, row: null }])
    const got = (await call('GET', { query: { id: 'a' } })).body
    expect([got.mapParts, got.satParts, got.windParts]).toEqual([2, 2, 1])
    const piece = async (what, n) => (await call('GET', { query: { id: 'a', part: String(n), ...(what ? { what } : {}) } })).body.data
    expect([await piece(undefined, 0), await piece(undefined, 1)]).toEqual(maps)
    expect([await piece('sat', 0), await piece('sat', 1)]).toEqual(sats)
    expect([await piece('wind', 0)]).toEqual(winds)
  })

  it('stores map pieces where they always were, and the others under their own names', async () => {
    await put({ part: '0' }, { data: 'm' })
    await put({ part: '0', what: 'sat' }, { data: 's' })
    await put({ part: '0', what: 'wind' }, { data: 'w' })
    const base = `dutylogs/${CODE}/briefings/a/parts`
    expect([...fb.docs.keys()].filter(k => k.startsWith(base)).sort()).toEqual([`${base}/0`, `${base}/sat-0`, `${base}/wind-0`])
  })

  it('refuses a picture kind it does not know, a piece number past the limit, and the wrong owner', async () => {
    expect((await put({ part: '0', what: 'sky' }, { data: 'x' })).code).toBe(400)
    expect((await put({ part: '10', what: 'sat' }, { data: 'x' })).code).toBe(400)
    expect((await put({ part: '10', what: 'wind' }, { data: 'x' })).code).toBe(400)
    expect((await put({ part: '49' }, { data: 'x' })).code).toBe(200)
    expect((await call('PUT', { query: { id: 'a', part: '0', what: 'sat' }, body: { deviceId: 'dev2', data: 'x' } })).code).toBe(403)
    expect((await put({ part: '0', what: 'sat' }, { data: 'x'.repeat(950_000) })).code).toBe(413)
  })

  it('refuses counts that are out of range', async () => {
    expect((await put({}, { satParts: 11, entry: entry('a') })).code).toBe(400)
    expect((await put({}, { windParts: -1, entry: entry('a') })).code).toBe(400)
    expect((await put({}, { mapParts: 51, entry: entry('a') })).code).toBe(400)
  })

  it('deletes every kind of piece with the briefing', async () => {
    await put({ part: '0' }, { data: 'm' })
    await put({ part: '0', what: 'sat' }, { data: 's' })
    await put({ part: '0', what: 'wind' }, { data: 'w' })
    await put({}, { mapParts: 1, satParts: 1, windParts: 1, entry: entry('a') })
    expect((await call('DELETE', { query: { id: 'a', deviceId: 'dev1' } })).code).toBe(200)
    expect([...fb.docs.keys()].filter(k => k.includes('/briefings/'))).toEqual([])
  })

  it('still reads a briefing stored before pictures had pieces (counts default to 0)', async () => {
    fb.docs.set(`dutylogs/${CODE}`, { logs: [], updatedAt: 1, ownerDeviceId: 'dev1' })
    fb.docs.set(`dutylogs/${CODE}/briefings/old`, { name: 'Old', savedAt: 1, json: JSON.stringify(entry('old', 'Old')), mapParts: 1, row: null })
    const got = (await call('GET', { query: { id: 'old' } })).body
    expect([got.mapParts, got.satParts, got.windParts]).toEqual([1, 0, 0])
    expect(got.entry.id).toBe('old')
  })
})

describe('duty-log endpoints: ownership writes', () => {
  const logsCall = (method, extra = {}) => call(method, { query: { kind: undefined }, ...extra })
  beforeEach(() => { fb.docs.set(`dutylogs/${CODE}`, { logs: [{ id: 'L' }], updatedAt: 1, ownerDeviceId: 'dev1' }) })

  it('GET does not hand out the owner tag', async () => {
    const res = await logsCall('GET')
    expect(res.code).toBe(200)
    expect(res.body).toEqual({ logs: [{ id: 'L' }], updatedAt: 1 })
  })

  it('a claim changes only the owner field, so it cannot write back an older copy of the logs', async () => {
    const res = await logsCall('POST', { body: { deviceId: 'dev2' } })
    expect(res.code).toBe(200)
    expect(res.body.logs).toEqual([{ id: 'L' }])
    expect(fb.writes.filter(([, p]) => p === `dutylogs/${CODE}`)).toEqual([['update', `dutylogs/${CODE}`, ['ownerDeviceId']]])
    expect(fb.docs.get(`dutylogs/${CODE}`).ownerDeviceId).toBe('dev2')
  })

  it('a briefing-side claim also changes only the owner field', async () => {
    const res = await call('POST', { body: { deviceId: 'dev2' } })
    expect(res.code).toBe(200)
    expect(fb.writes.filter(([, p]) => p === `dutylogs/${CODE}`)).toEqual([['update', `dutylogs/${CODE}`, ['ownerDeviceId']]])
  })

  it("the owner's push leaves the owner field alone (merge), and a first push sets it", async () => {
    await logsCall('PUT', { body: { deviceId: 'dev1', logs: [{ id: 'N' }] } })
    expect(fb.writes.at(-1)).toEqual(['set', `dutylogs/${CODE}`, 'merge'])
    expect(fb.docs.get(`dutylogs/${CODE}`)).toMatchObject({ logs: [{ id: 'N' }], ownerDeviceId: 'dev1' })

    fb.docs.delete(`dutylogs/${CODE}`)
    await logsCall('PUT', { body: { deviceId: 'dev9', logs: [] } })
    expect(fb.docs.get(`dutylogs/${CODE}`).ownerDeviceId).toBe('dev9')
  })

  it("DELETE drops just that log, for the owner only", async () => {
    fb.docs.set(`dutylogs/${CODE}`, { logs: [{ id: 'A' }, { id: 'B' }], updatedAt: 1, ownerDeviceId: 'dev1' })
    const del = (deviceId) => call('DELETE', { query: { kind: undefined, logId: 'A', deviceId } })
    expect((await del('dev2')).code).toBe(403)
    expect(fb.docs.get(`dutylogs/${CODE}`).logs).toHaveLength(2)
    expect((await del('dev1')).code).toBe(200)
    expect(fb.docs.get(`dutylogs/${CODE}`)).toMatchObject({ logs: [{ id: 'B' }], ownerDeviceId: 'dev1' })
  })

  describe('one log (?logId=)', () => {
    const putOne = (log, deviceId = 'dev1', logId = log?.id) => logsCall('PUT', { query: { kind: undefined, logId }, body: { log, deviceId } })
    beforeEach(() => { fb.docs.set(`dutylogs/${CODE}`, { logs: [{ id: 'A', v: 1 }, { id: 'B', v: 1 }], updatedAt: 1, ownerDeviceId: 'dev1' }) })

    it('replaces just that log and leaves the others as they are', async () => {
      expect((await putOne({ id: 'B', v: 2 })).code).toBe(200)
      expect(fb.docs.get(`dutylogs/${CODE}`).logs).toEqual([{ id: 'A', v: 1 }, { id: 'B', v: 2 }])
    })

    it('adds a log the cloud does not have yet', async () => {
      await putOne({ id: 'C', v: 1 })
      expect(fb.docs.get(`dutylogs/${CODE}`).logs.map(l => l.id)).toEqual(['A', 'B', 'C'])
    })

    it('starts a new code with its first log and makes the sender the owner', async () => {
      fb.docs.delete(`dutylogs/${CODE}`)
      await putOne({ id: 'A' }, 'dev9')
      expect(fb.docs.get(`dutylogs/${CODE}`)).toMatchObject({ logs: [{ id: 'A' }], ownerDeviceId: 'dev9' })
    })

    it('refuses another device, a log whose id does not match, and a result over the size limit', async () => {
      expect((await putOne({ id: 'A', v: 2 }, 'dev2')).code).toBe(403)
      expect((await putOne({ id: 'A' }, 'dev1', 'B')).code).toBe(400)
      expect((await putOne(undefined, 'dev1', 'A')).code).toBe(400)
      expect((await putOne({ id: 'A', big: 'x'.repeat(2_000_000) })).code).toBe(413)
      expect(fb.docs.get(`dutylogs/${CODE}`).logs).toEqual([{ id: 'A', v: 1 }, { id: 'B', v: 1 }])
    })
  })
})

describe('limits per code', () => {
  const fill = (coll, n) => { for (let i = 0; i < n; i++) fb.docs.set(`dutylogs/${CODE}/${coll}/x${i}`, { name: `x${i}`, gz: 'x', sentAt: i }) }
  beforeEach(() => { fb.docs.set(`dutylogs/${CODE}`, { logs: [], updatedAt: 1, ownerDeviceId: 'dev1' }) })

  it('refuses a 101st briefing (its entry and its pieces), but still updates one that exists', async () => {
    fill('briefings', 100)
    const body = { deviceId: 'dev1', entry: entry('new') }
    expect((await call('PUT', { query: { id: 'new' }, body })).code).toBe(409)
    expect((await call('PUT', { query: { id: 'new', part: '0' }, body: { deviceId: 'dev1', data: 'abc' } })).code).toBe(409)
    expect(fb.docs.has(`dutylogs/${CODE}/briefings/new`)).toBe(false)

    expect((await call('PUT', { query: { id: 'x5' }, body: { deviceId: 'dev1', entry: entry('x5') } })).code).toBe(200)
    expect((await call('PUT', { query: { id: 'x5', part: '0' }, body: { deviceId: 'dev1', data: 'abc' } })).code).toBe(200)
  })

  it('allows the 100th briefing', async () => {
    fill('briefings', 99)
    expect((await call('PUT', { query: { id: 'last' }, body: { deviceId: 'dev1', entry: entry('last') } })).code).toBe(200)
  })

  it('refuses an OFP inbox item over 500, but a resent one (same id) replaces its entry', async () => {
    fill('ofps', 500)
    expect((await call('POST', { query: { kind: 'ofp', id: 'cvr-new', label: 'L' }, body: '<xml>ofp</xml>' })).code).toBe(409)
    expect((await call('POST', { query: { kind: 'ofp', id: 'x3', label: 'L' }, body: '<xml>ofp</xml>' })).code).toBe(200)
  })
})


describe('Roster inbox (kind=roster)', () => {
  const CVR = 'https://cvr.batikair.com.my'
  const ros = (method, query = {}, extra = {}) => call(method, { query: { kind: 'roster', ...query }, ...extra })
  beforeEach(() => { fb.docs.set(`dutylogs/${CODE}`, { logs: [], updatedAt: 1, ownerDeviceId: 'dev1' }) })

  it('the app stores a roster PDF (base64) and its settings, lists, fetches and deletes them', async () => {
    const pdf = Buffer.from('%PDF-1.4 fake roster').toString('base64')
    expect((await ros('POST', { id: 'OD-5218-2026-12', label: 'AMIR RASHID · 2026-12' }, { body: pdf })).code).toBe(200)
    expect((await ros('POST', { id: 'roster-settings' }, { body: JSON.stringify({ v: 1, at: 5 }) })).code).toBe(200)
    expect((await ros('GET')).body.items.map(i => i.id).sort()).toEqual(['OD-5218-2026-12', 'roster-settings'])
    expect((await ros('GET', { id: 'OD-5218-2026-12' })).body.text).toBe(pdf)
    expect((await ros('DELETE', { id: 'OD-5218-2026-12' })).code).toBe(200)
    expect((await ros('GET')).body.items.map(i => i.id)).toEqual(['roster-settings'])
  })

  it('is closed to the CVR site and stays apart from the OFP inbox', async () => {
    const res = await ros('POST', { id: 'a' }, { body: 'x', origin: CVR })
    expect(res.headers['Access-Control-Allow-Origin']).toBeUndefined()
    expect((await call('GET', { query: { kind: 'ofp' } })).body.items).toEqual([])
  })

  it('holds at most 240 entries and refuses an unknown code', async () => {
    for (let n = 0; n < 240; n++) fb.docs.set(`dutylogs/${CODE}/rosters/r${n}`, { gz: 'x', label: '', sentAt: n })
    expect((await ros('POST', { id: 'one-more' }, { body: 'x' })).code).toBe(409)
    expect((await ros('POST', { id: 'r5' }, { body: 'x' })).code).toBe(200)
    fb.docs.clear()
    expect((await ros('POST', { id: 'a' }, { body: 'x' })).code).toBe(404)
  })
})
