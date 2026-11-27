import { describe, it, expect } from 'vitest'
import { registerRunner, runInBriefing } from './bulkBridge'

const FAST = { waitMs: 60, settleMs: 5, runMs: 60 }

describe('bulkBridge', () => {
  it('runs the open briefing\'s job and returns what it says', async () => {
    const un = registerRunner({ id: 'a', run: async f => ({ ok: true, actual: true, note: f.x }) })
    expect(await runInBriefing('a', { x: 'hi' }, FAST)).toEqual({ ok: true, actual: true, note: 'hi' })
    un()
  })

  it('waits for the briefing to open', async () => {
    const p = runInBriefing('b', {}, { ...FAST, waitMs: 500 })
    setTimeout(() => registerRunner({ id: 'b', run: async () => ({ ok: true }) }), 20)
    expect(await p).toEqual({ ok: true })
  })

  it('a briefing that never opens, or another one that is open: not attached, with a reason', async () => {
    expect(await runInBriefing('none', {}, FAST)).toMatchObject({ ok: false, note: 'The briefing did not open.' })
    const un = registerRunner({ id: 'other', run: async () => ({ ok: true }) })
    expect(await runInBriefing('c', {}, FAST)).toMatchObject({ ok: false })
    un()
  })

  it('a job that hangs is given up on; one that throws is reported', async () => {
    let un = registerRunner({ id: 'd', run: () => new Promise(() => {}) })
    expect(await runInBriefing('d', {}, FAST)).toMatchObject({ ok: false, note: expect.stringContaining('too long') })
    un()
    un = registerRunner({ id: 'e', run: async () => { throw new Error('boom') } })
    expect(await runInBriefing('e', {}, FAST)).toMatchObject({ ok: false, note: 'Something went wrong: boom' })
    un()
  })

  it('a briefing that closes while its map settles is not run', async () => {
    const un = registerRunner({ id: 'f', run: async () => ({ ok: true }) })
    const p = runInBriefing('f', {}, { ...FAST, settleMs: 40 })
    setTimeout(un, 10)
    expect(await p).toMatchObject({ ok: false, note: expect.stringContaining('closed') })
  })
})
