import { describe, it, expect, vi, beforeEach } from 'vitest'

// The default inbox calls are cached only while UPDATE ALL runs (memoizeLookups), so ATTACH / REFRESH always read the newest.
const calls = { list: 0, fetch: 0 }
vi.mock('./cvrInbox', () => ({
  listActuals: async () => { calls.list++; return [{ id: 'export-2026-11', sentAt: 1 }] },
  fetchInboxActual: async () => { calls.fetch++; return 'No,FLIGHT CODE,FLIGHT NO,OFP REF CODE,ON BLOCK\n1,OD,820,198537,25-Nov-2026 23:47:00\n2,OD,821,198600,25-Nov-2026 23:47:00\n' },
}))
const { lookupActual, memoizeLookups } = await import('./actualLookup')

beforeEach(() => { calls.list = 0; calls.fetch = 0; memoizeLookups(false) })

describe('memoizeLookups', () => {
  it('on: many briefings share one list call and one read of each export', async () => {
    memoizeLookups(true)
    for (const no of ['198537', '198600', '198537']) expect((await lookupActual('C', no)).ok).toBe(true)
    expect(calls).toEqual({ list: 1, fetch: 1 })
    memoizeLookups(false)
  })

  it('off (the normal case): every lookup reads the inbox again', async () => {
    await lookupActual('C', '198537'); await lookupActual('C', '198600')
    expect(calls).toEqual({ list: 2, fetch: 2 })
  })

  it('switching it on again starts with an empty cache', async () => {
    memoizeLookups(true); await lookupActual('C', '198537'); memoizeLookups(false)
    memoizeLookups(true); await lookupActual('C', '198537'); memoizeLookups(false)
    expect(calls).toEqual({ list: 2, fetch: 2 })
  })
})
