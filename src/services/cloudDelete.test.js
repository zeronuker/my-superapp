import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../modules/dutylog/services/sync', () => ({ deleteLogCopy: vi.fn(), pushLog: vi.fn() }))

import useDutyLogStore from '../modules/dutylog/store/dutylogStore'
import { deleteLogCopy } from '../modules/dutylog/services/sync'
import { sendDelete } from './cloudDelete'

const state = () => useDutyLogStore.getState()

beforeEach(() => {
  deleteLogCopy.mockReset()
  useDutyLogStore.setState({ logs: [{ id: 'A' }], syncCode: 'CODE', deviceId: 'dev1', pendingDeletes: [] })
})

describe('deleting removes the cloud copy', () => {
  it('a deleted log waits until the server answers, then is forgotten', async () => {
    state().deleteLog('A')
    expect(state().pendingDeletes).toEqual([{ kind: 'log', id: 'A', code: 'CODE' }])

    deleteLogCopy.mockRejectedValueOnce(new Error('offline'))
    await expect(sendDelete(state().pendingDeletes[0])).rejects.toThrow('offline')
    expect(state().pendingDeletes).toHaveLength(1)

    await sendDelete(state().pendingDeletes[0])
    expect(deleteLogCopy).toHaveBeenLastCalledWith('CODE', 'A', 'dev1')
    expect(state().pendingDeletes).toEqual([])
  })

  it('nothing is queued without a sync code', () => {
    useDutyLogStore.setState({ syncCode: null })
    state().deleteLog('A')
    expect(state().pendingDeletes).toEqual([])
  })

  it('a log that is back on the device keeps its cloud copy', async () => {
    await sendDelete({ kind: 'log', id: 'A', code: 'CODE' })
    expect(deleteLogCopy).not.toHaveBeenCalled()
  })

  it('a code another device owns now is given up on', async () => {
    state().deleteLog('A')
    deleteLogCopy.mockRejectedValueOnce(Object.assign(new Error('owned'), { status: 403 }))
    await expect(sendDelete(state().pendingDeletes[0])).rejects.toThrow('owned')
    expect(state().pendingDeletes).toEqual([])
  })
})
