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
    const broken = { list: async () => [{ id: 'export-x', sentAt: 1 }], fetch: async () => { throw new Error('boom') } }
    expect(await lookupActual('C', '1', broken)).toMatchObject({ ok: false, reason: 'error', message: expect.stringContaining('boom') })
  })

  it('a flight listed twice in the export: the row with times is the one used', async () => {
    const csv = 'No,FLIGHT CODE,FLIGHT NO,OFP REF CODE,ON BLOCK,TOTAL PAX\n1,OD,820,555,,0\n2,OD,820,555,25-Nov-2026 23:47:00,162\n'
    const r = await lookupActual('C', '555', fake({ 'export-2026-11': { sentAt: 1, csv } }))
    expect(r.actual).toMatchObject({ pax: 162, onBlock: '2026-11-25T23:47:00Z' })
  })
})

describe('lookupActual: duty times from the duty entry', () => {
  const CSV2 = 'No,FLIGHT CODE,FLIGHT NO,OFP REF CODE,ON BLOCK\n1,OD,223,195168,24-Nov-2026 16:20:00\n2,OD,224,195543,24-Nov-2026 21:05:00\n'
  const DUTY = JSON.stringify({ v: 1, flights: [
    { ofpNo: '195168', flight: 'OD223', report: '2026-11-24T11:00:00Z', end: '2026-11-24T21:20:00Z' },
    { ofpNo: '195543', flight: 'OD224', report: '2026-11-24T11:00:00Z', end: '2026-11-24T21:20:00Z' }] })
  const both = (duty) => fake({ 'export-2026-11': { sentAt: 20, csv: CSV2 }, 'duty-2026-11': { sentAt: 21, csv: duty } })

  it('the flight carries the report and end times its own report page showed', async () => {
    const r = await lookupActual('C', '195543', both(DUTY))
    expect(r.actual.duty).toEqual({ report: '2026-11-24T11:00:00Z', end: '2026-11-24T21:20:00Z' })
  })

  it('each flight gets its own times (a two-flight duty can show a different end on each report)', async () => {
    const d = JSON.stringify({ flights: [{ ofpNo: '195168', report: 'R', end: 'E1' }, { ofpNo: '195543', report: 'R', end: 'E2' }] })
    expect((await lookupActual('C', '195168', both(d))).actual.duty.end).toBe('E1')
    expect((await lookupActual('C', '195543', both(d))).actual.duty.end).toBe('E2')
  })

  it('the duty entry is never read as an export', async () => {
    expect((await lookupActual('C', '195543', fake({ 'duty-2026-11': { sentAt: 1, csv: DUTY } }))).reason).toBe('nothing-sent')
  })

  it('no duty entry, a flight not in it, or a broken one: the actual data still attaches, with no duty', async () => {
    expect((await lookupActual('C', '195543', fake({ 'export-2026-11': { sentAt: 1, csv: CSV2 } }))).actual.duty).toBeNull()
    expect((await lookupActual('C', '195543', both(JSON.stringify({ flights: [{ ofpNo: '1', report: 'R', end: 'E' }] })))).actual.duty).toBeNull()
    const r = await lookupActual('C', '195543', both('not json'))
    expect(r.ok).toBe(true)
    expect(r.actual.duty).toBeNull()
  })

  it('an end the pilot did not file is kept as null', async () => {
    const d = JSON.stringify({ flights: [{ ofpNo: '195543', report: 'R' }] })
    expect((await lookupActual('C', '195543', both(d))).actual.duty).toEqual({ report: 'R', end: null })
  })
})
