import { describe, it, expect } from 'vitest'
import { syncId, toB64, fromB64, mergeSettings, droppedByDeletion, toPull, toPush, staleRemote, SETTINGS_ID } from './rosterSync.js'

const rec = (id, addedAt) => ({ id, addedAt })

describe('rosterSync', () => {
  it('makes server-safe ids', () => {
    expect(syncId('FY:5218:2026-12')).toBe('FY-5218-2026-12')
    expect(syncId('OD:AMIR RASHID BIN ABDUL RAHMAN:2026-12')).toMatch(/^[A-Za-z0-9-]{1,64}$/)
    expect(syncId('x'.repeat(200))).toHaveLength(64)
  })
  it('round-trips bytes through base64, including a big buffer', () => {
    const bytes = Uint8Array.from({ length: 200_000 }, (_, i) => (i * 7) % 256)
    expect(new Uint8Array(fromB64(toB64(bytes.buffer)))).toEqual(bytes)
  })
  it('keeps the newer settings and every deletion', () => {
    const local = { at: 5, masterSid: 'a', removed: { x: 10 } }
    const remote = { at: 9, masterSid: 'b', removed: { x: 20, y: 3 } }
    expect(mergeSettings(local, remote)).toEqual({ at: 9, masterSid: 'b', removed: { x: 20, y: 3 } })
    expect(mergeSettings({ at: 9, masterSid: 'a', removed: {} }, { at: 5, masterSid: 'b', removed: {} }).masterSid).toBe('a')
    expect(mergeSettings(local, null)).toBe(local)
  })
  it('drops what another device deleted later, but not what was imported again after', () => {
    const records = { A: rec('A', 100), B: rec('B', 300) }
    expect(droppedByDeletion(records, { A: 200, B: 200 })).toEqual(['A'])
  })
  it('pulls what is missing and not deleted, pushes what the cloud lacks', () => {
    const records = { 'FY:1:2026-12': rec('FY:1:2026-12', 100), 'OD:2:2026-12': rec('OD:2:2026-12', 100) }
    const remote = [{ id: 'FY-1-2026-12', sentAt: 100 }, { id: 'OD-9-2026-12', sentAt: 50 }, { id: 'OD-8-2026-12', sentAt: 50 }, { id: SETTINGS_ID, sentAt: 90 }]
    expect(toPull(remote, records, { 'OD-8-2026-12': 60 }).map(i => i.id)).toEqual(['OD-9-2026-12'])
    expect(toPush(records, remote, {}).map(r => r.id)).toEqual(['OD:2:2026-12'])
    expect(toPush(records, remote, { 'OD-2-2026-12': 500 })).toEqual([])
  })
  it('pulls a roster again when another device sent a newer copy', () => {
    const records = { 'FY:1:2026-12': rec('FY:1:2026-12', 100) }
    expect(toPull([{ id: 'FY-1-2026-12', sentAt: 200 }], records, {}).length).toBe(1)
    expect(toPull([{ id: 'FY-1-2026-12', sentAt: 100 }], records, {})).toEqual([])
  })
  it('sends a roster again when it was imported after the cloud copy, and clears what was deleted later', () => {
    const records = { 'FY:1:2026-12': rec('FY:1:2026-12', 100) }
    expect(toPush(records, [{ id: 'FY-1-2026-12', sentAt: 50 }], {}).length).toBe(1)
    expect(toPush(records, [{ id: 'FY-1-2026-12', sentAt: 100 }], {})).toEqual([])
    expect(staleRemote([{ id: 'a', sentAt: 5 }, { id: 'b', sentAt: 50 }, { id: SETTINGS_ID, sentAt: 1 }], { a: 9, b: 9, [SETTINGS_ID]: 9 })).toEqual(['a'])
  })
})
