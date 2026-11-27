import { describe, it, expect, vi } from 'vitest'
import { runBulkUpdate } from './bulkUpdate'

// A saved briefing: with an OFP number (came from an XmlOFP) or manual (no flightDetails).
const xml = (id, ofpNo, name = `X${id}`) => ({ id, name, route: { dep: 'WMKK', arr: 'RKSI', flightDetails: { info: { ofpNo, std: '2026-11-25T17:00:00Z' } } }, savedAt: Date.parse('2026-11-25T10:00:00Z') })
const manual = (id, dep, arr, savedAt, name = `M${id}`) => ({ id, name, route: { dep, arr }, savedAt: Date.parse(savedAt) })
const ITEMS = [
  { id: 'cvr-1', label: 'OD1703 TWU-BKI 07-Nov-2026 · OFP 1', sentAt: 1 },
  { id: 'cvr-2', label: 'OD820 KUL-ICN 25-Nov-2026 · OFP 2', sentAt: 2 },
]
const deps = (over = {}) => ({
  lookupActual: vi.fn(async () => ({ ok: true, actual: { ofpNo: '198537', duty: { report: 'R', end: 'E' } } })),
  attachActual: vi.fn(async () => ({ ok: true })),
  listOfps: vi.fn(async () => ITEMS),
  fetchOfp: vi.fn(async () => '<xml/>'),
  readOfp: vi.fn(async () => ({ ok: true })),
  toFields: vi.fn(() => ({ dep: 'WBKW', arr: 'WBKK' })),
  attachWithMap: vi.fn(async () => ({ ok: true, actual: true })),
  tzOf: () => 'Asia/Kuching',
  ...over,
})

describe('runBulkUpdate', () => {
  it('an XmlOFP briefing gets its actual data and duty times by OFP number', async () => {
    const d = deps()
    const r = await runBulkUpdate([xml('a', '198537')], d)
    expect(d.lookupActual).toHaveBeenCalledWith('198537')
    expect(d.attachActual).toHaveBeenCalledWith('a', expect.objectContaining({ ofpNo: '198537' }))
    expect(r.updated).toEqual([{ id: 'a', name: 'Xa', what: 'actual data + duty times' }])
    expect(r.needsYou).toEqual([])
  })

  it('without duty times it says only actual data; a flight not in the export goes to the list, with CVR\'s reason', async () => {
    const r1 = await runBulkUpdate([xml('a', '1')], deps({ lookupActual: async () => ({ ok: true, actual: { duty: null } }) }))
    expect(r1.updated[0].what).toBe('actual data')
    const r2 = await runBulkUpdate([xml('a', '1')], deps({ lookupActual: async () => ({ ok: false, reason: 'not-found', message: 'x' }) }))
    expect(r2.updated).toEqual([])
    expect(r2.needsYou[0].reason).toMatch(/Not in the CVR export/)
    expect((await runBulkUpdate([xml('a', '1')], deps({ lookupActual: async () => ({ ok: false, reason: 'nothing-sent', message: 'x' }) }))).needsYou[0].reason).toMatch(/backfill/)
  })

  it('a manual briefing with exactly one CVR flight on its route and date gets the OFP with the map redrawn', async () => {
    const d = deps()
    const r = await runBulkUpdate([manual('m', 'WBKW', 'WBKK', '2026-11-07T01:00:00Z')], d)
    expect(d.fetchOfp).toHaveBeenCalledWith('cvr-1')
    expect(d.attachWithMap).toHaveBeenCalledWith('m', { dep: 'WBKW', arr: 'WBKK' })
    expect(r.updated).toEqual([{ id: 'm', name: 'Mm', what: 'OFP, flight details and map + actual data' }])
  })

  it('says so when the OFP went on but CVR has no actual data for it yet', async () => {
    const r = await runBulkUpdate([manual('m', 'WBKW', 'WBKK', '2026-11-07T01:00:00Z')], deps({ attachWithMap: async () => ({ ok: true, actual: false }) }))
    expect(r.updated[0].what).toMatch(/no actual data on CVR/)
  })

  it('no CVR flight on that route and date, or several: nothing is guessed, the briefing is listed', async () => {
    const none = await runBulkUpdate([manual('m', 'WBKW', 'WBKK', '2026-11-20T01:00:00Z')], deps())
    expect(none.needsYou[0].reason).toMatch(/No flight plan on CVR/)
    const dup = [...ITEMS, { id: 'cvr-3', label: 'OD1704 TWU-BKI 07-Nov-2026 · OFP 3', sentAt: 3 }]
    const d = deps({ listOfps: async () => dup })
    const two = await runBulkUpdate([manual('m', 'WBKW', 'WBKK', '2026-11-07T01:00:00Z')], d)
    expect(two.needsYou[0].reason).toMatch(/More than one/)
    expect(d.attachWithMap).not.toHaveBeenCalled()
  })

  it('an OFP for other airports, or one that cannot be read, is not attached', async () => {
    const mis = await runBulkUpdate([manual('m', 'WBKW', 'WBKK', '2026-11-07T01:00:00Z')], deps({ toFields: () => ({ dep: 'WMKK', arr: 'RKSI' }) }))
    expect(mis.needsYou[0].reason).toMatch(/other airports/)
    const bad = await runBulkUpdate([manual('m', 'WBKW', 'WBKK', '2026-11-07T01:00:00Z')], deps({ readOfp: async () => ({ ok: false, error: 'bad file' }) }))
    expect(bad.needsYou[0].reason).toMatch(/bad file/)
  })

  it('a map that was not ready is tried once more; a second failure is listed with its reason', async () => {
    let n = 0
    const retry = deps({ attachWithMap: vi.fn(async () => (++n === 1 ? { ok: false, note: "Couldn't redraw the map" } : { ok: true, actual: true })) })
    expect((await runBulkUpdate([manual('m', 'WBKW', 'WBKK', '2026-11-07T01:00:00Z')], retry)).updated).toHaveLength(1)
    expect(retry.attachWithMap).toHaveBeenCalledTimes(2)
    const fail = deps({ attachWithMap: async () => ({ ok: false, note: "Couldn't redraw the map" }) })
    expect((await runBulkUpdate([manual('m', 'WBKW', 'WBKK', '2026-11-07T01:00:00Z')], fail)).needsYou[0].reason).toMatch(/redraw/)
  })

  it('an error on one briefing is listed and the rest go on; the inbox is listed only once', async () => {
    const d = deps({ lookupActual: vi.fn(async (no) => { if (no === 'bad') throw new Error('boom'); return { ok: true, actual: {} } }) })
    const r = await runBulkUpdate([xml('a', 'bad'), xml('b', 'ok'), manual('m1', 'WBKW', 'WBKK', '2026-11-07T01:00:00Z'), manual('m2', 'WBKW', 'WBKK', '2026-11-07T01:00:00Z')], d)
    expect(r.needsYou[0]).toMatchObject({ id: 'a', reason: 'Something went wrong: boom' })
    expect(r.updated.map(u => u.id)).toEqual(['b', 'm1', 'm2'])
    expect(d.listOfps).toHaveBeenCalledTimes(1)
  })

  it('reports progress, and STOP ends it cleanly after the current briefing', async () => {
    const seen = []
    let stop = false
    const d = deps({ attachActual: async () => { stop = true; return { ok: true } } })
    const r = await runBulkUpdate([xml('a', '1'), xml('b', '2'), xml('c', '3')], d, { onProgress: p => seen.push(p.i), shouldStop: () => stop })
    expect(r).toMatchObject({ stopped: true, done: 1, total: 3 })
    expect(r.updated).toHaveLength(1)
    expect(seen).toEqual([0])
  })

  it('an empty list does nothing', async () => {
    expect(await runBulkUpdate([], deps())).toMatchObject({ updated: [], needsYou: [], stopped: false, total: 0 })
  })
})
