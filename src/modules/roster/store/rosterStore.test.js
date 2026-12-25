import { describe, it, expect, vi } from 'vitest'

const { putMeta, removeMeta } = vi.hoisted(() => ({ putMeta: vi.fn(() => Promise.resolve()), removeMeta: vi.fn(() => Promise.resolve()) }))
vi.mock('../services/rosterStorage', () => ({ rosterDb: { putMeta, removeMeta } }))
import { useRosterStore } from './rosterStore.js'

describe('updateExpiry', () => {
  it('changes only the edited qualification, saves it and marks the settings as newer', () => {
    const other = { id: 'b', text: 'Passport', date: '2030-01-01', item: 'PASS' }
    useRosterStore.setState({ expiry: [{ id: 'a', text: 'Medical', date: '2027-01-01', item: 'MED_OD' }, other], settingsAt: 0 })
    useRosterStore.getState().updateExpiry('a', ' DIL Rated ', '', undefined)
    const { expiry, settingsAt } = useRosterStore.getState()
    expect(expiry).toEqual([{ id: 'a', text: 'DIL Rated', date: '' }, other])
    expect(settingsAt).toBeGreaterThan(0)
    expect(putMeta).toHaveBeenCalledWith('expiry', { list: expiry })
  })
})

describe('attached files', () => {
  const file = { type: 'application/pdf', data: new ArrayBuffer(4) }
  const tick = () => new Promise(r => setTimeout(r, 0))
  const start = () => useRosterStore.setState({ expiry: [{ id: 'a', text: 'Medical', date: '' }, { id: 'b', text: 'Passport', date: '' }], files: { a: true, b: true }, records: {}, settingsAt: 1 })

  it('stores a file under its qualification and keeps it out of what is backed up', async () => {
    start()
    useRosterStore.setState({ files: {} })
    await useRosterStore.getState().setFile('a', file)
    expect(putMeta).toHaveBeenCalledWith('file:a', file)
    expect(useRosterStore.getState().files).toEqual({ a: true })
    expect(useRosterStore.getState().expiry[0]).toEqual({ id: 'a', text: 'Medical', date: '' })
  })
  it('does not claim a file the device could not store', async () => {
    start()
    useRosterStore.setState({ files: {} })
    putMeta.mockRejectedValueOnce(new Error('full'))
    await expect(useRosterStore.getState().setFile('a', file)).rejects.toThrow('full')
    expect(useRosterStore.getState().files).toEqual({})
  })
  it('deletes the file with its qualification, here or on another device, and no other', async () => {
    start()
    useRosterStore.getState().removeExpiry('a')
    await tick()
    expect(removeMeta).toHaveBeenLastCalledWith('file:a')
    expect(useRosterStore.getState().files).toEqual({ b: true })
    useRosterStore.getState().applySettings({ at: 5, expiry: [{ id: 'b', text: 'Passport', date: '' }] })
    await tick()
    expect(useRosterStore.getState().files).toEqual({ b: true })
    useRosterStore.getState().applySettings({ at: 6, expiry: [] })
    await tick()
    expect(useRosterStore.getState().files).toEqual({})
  })
})
