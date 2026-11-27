import { describe, it, expect } from 'vitest'
import { lookupActual } from './actualLookup'

const CSV = (...codes) => 'No,FLIGHT CODE,FLIGHT NO,OFP REF CODE,TOTAL PAX\n' + codes.map((c, i) => `${i + 1},OD,${800 + i},${c},${100 + i}`).join('\n') + '\n'
const fake = (exports, listError) => ({
  list: async () => { if (listError) throw listError; return Object.entries(exports).map(([id, v]) => ({ id, sentAt: v.sentAt })).sort((a, b) => b.sentAt - a.sentAt) },
  fetch: async (_c, id) => exports[id].csv,
})

describe('lookupActual', () => {
  it('finds the flight by OFP number and says when it was sent and attached', async () => {
    const api = fake({ 'export-2026-11': { sentAt: 111, csv: CSV('198537', '198600') } })
    const r = await lookupActual('CODE', '198600', api)
    expect(r.ok).toBe(true)
    expect(r.actual).toMatchObject({ ofpNo: '198600', flight: 'OD801', pax: 101, sentAt: 111 })
    expect(r.actual.attachedAt).toBeGreaterThan(0)
  })

  it('looks in the older export when the newest does not hold it', async () => {
    const api = fake({ 'export-2026-11': { sentAt: 200, csv: CSV('1') }, 'export-2026-10': { sentAt: 100, csv: CSV('2', '3') } })
    expect((await lookupActual('C', '3', api)).actual.sentAt).toBe(100)
  })

  it('not in any export: says the report may not be submitted yet', async () => {
    const r = await lookupActual('C', '999', fake({ 'export-2026-11': { sentAt: 1, csv: CSV('1') } }))
    expect(r).toMatchObject({ ok: false, reason: 'not-found' })
    expect(r.message).toContain('999')
  })

  it('nothing sent at all', async () => {
    expect(await lookupActual('C', '1', fake({}))).toMatchObject({ ok: false, reason: 'nothing-sent' })
  })

  it('no OFP number: does not even ask the inbox', async () => {
    const api = { list: () => { throw new Error('should not be called') }, fetch: () => { throw new Error('no') } }
    expect(await lookupActual('C', null, api)).toMatchObject({ ok: false, reason: 'no-ofp' })
  })

  it('a network or server error is reported, not thrown', async () => {
    expect(await lookupActual('C', '1', fake({}, new Error('offline')))).toMatchObject({ ok: false, reason: 'error' })
    expect((await lookupActual('C', '1', fake({}, new Error('no backup found for this code')))).message).toMatch(/No backup/)
    const broken = { list: async () => [{ id: 'x', sentAt: 1 }], fetch: async () => { throw new Error('boom') } }
    expect(await lookupActual('C', '1', broken)).toMatchObject({ ok: false, reason: 'error', message: expect.stringContaining('boom') })
  })
})
