import { describe, it, expect, vi } from 'vitest'

const { putMeta } = vi.hoisted(() => ({ putMeta: vi.fn(() => Promise.resolve()) }))
vi.mock('../services/rosterStorage', () => ({ rosterDb: { putMeta } }))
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
