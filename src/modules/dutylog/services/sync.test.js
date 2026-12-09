import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const net = vi.hoisted(() => ({ replies: [], calls: 0 }))
vi.mock('../../../utils/fetchTimeout', () => ({
  fetchTimeout: async () => {
    net.calls++
    const status = net.replies.shift() ?? 200
    return { ok: status < 400, status, headers: { get: () => '2' }, json: async () => (status === 429 ? { error: 'rate limited' } : {}) }
  },
}))

import { pushLog } from './sync'

describe('pushLog on a busy server (429)', () => {
  beforeEach(() => { vi.useFakeTimers(); net.replies = []; net.calls = 0 })
  afterEach(() => { vi.useRealTimers() })

  it('waits the Retry-After time once and sends again', async () => {
    net.replies = [429, 200]
    const p = pushLog('CODE', { id: 'a' }, 'dev')
    await vi.advanceTimersByTimeAsync(2000)
    await expect(p).resolves.toBeUndefined()
    expect(net.calls).toBe(2)
  })

  it('gives up after the second 429, with the status on the error', async () => {
    net.replies = [429, 429]
    const p = pushLog('CODE', { id: 'a' }, 'dev')
    const check = expect(p).rejects.toMatchObject({ status: 429 })
    await vi.advanceTimersByTimeAsync(2000)
    await check
    expect(net.calls).toBe(2)
  })

  it('does not retry other failures', async () => {
    net.replies = [500]
    await expect(pushLog('CODE', { id: 'a' }, 'dev')).rejects.toMatchObject({ status: 500 })
    expect(net.calls).toBe(1)
  })
})
