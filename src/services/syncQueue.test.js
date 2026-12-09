import { describe, it, expect, vi } from 'vitest'
import { createSyncQueue } from './syncQueue'

// A job whose send the test finishes by hand, logging when it starts and ends.
function gate(log, key) {
  let finish, fail
  const done = new Promise((res, rej) => { finish = res; fail = rej })
  return {
    run: () => { log.push(`start ${key}`); return done.then(() => log.push(`end ${key}`)) },
    finish: () => finish(),
    fail: (e) => fail(e),
  }
}
const tick = () => new Promise(r => setTimeout(r, 0))

describe('createSyncQueue', () => {
  it('sends one at a time, in the order tapped', async () => {
    const q = createSyncQueue(), log = []
    const a = gate(log, 'a'), b = gate(log, 'b'), c = gate(log, 'c')
    q.enqueue({ key: 'a', kind: 'log', run: a.run })
    q.enqueue({ key: 'b', kind: 'briefing', run: b.run })
    q.enqueue({ key: 'c', kind: 'log', run: c.run })
    expect(q.getState()).toMatchObject({ running: 'a', waiting: ['b', 'c'] })
    expect(log).toEqual(['start a'])
    a.finish(); await tick()
    expect(q.getState()).toMatchObject({ running: 'b', waiting: ['c'] })
    b.finish(); await tick()
    c.finish(); await tick()
    expect(log).toEqual(['start a', 'end a', 'start b', 'end b', 'start c', 'end c'])
    expect(q.getState()).toMatchObject({ running: null, waiting: [] })
  })

  it('ignores a second tap on a row already running or waiting', async () => {
    const q = createSyncQueue(), log = []
    const a = gate(log, 'a'), b = gate(log, 'b')
    const runB = vi.fn(b.run)
    q.enqueue({ key: 'a', kind: 'log', run: a.run })
    q.enqueue({ key: 'a', kind: 'log', run: a.run })
    q.enqueue({ key: 'b', kind: 'log', run: runB })
    q.enqueue({ key: 'b', kind: 'log', run: runB })
    expect(q.getState().waiting).toEqual(['b'])
    a.finish(); await tick(); b.finish(); await tick()
    expect(runB).toHaveBeenCalledTimes(1)
  })

  it('cancel takes a waiting row out of the line and leaves the running one', async () => {
    const q = createSyncQueue(), log = []
    const a = gate(log, 'a'), b = gate(log, 'b'), c = gate(log, 'c')
    q.enqueue({ key: 'a', kind: 'log', run: a.run })
    q.enqueue({ key: 'b', kind: 'log', run: b.run })
    q.enqueue({ key: 'c', kind: 'log', run: c.run })
    q.cancel('b')
    q.cancel('a')
    expect(q.getState()).toMatchObject({ running: 'a', waiting: ['c'] })
    a.finish(); await tick(); c.finish(); await tick()
    expect(log).toEqual(['start a', 'end a', 'start c', 'end c'])
  })

  it('a failure is recorded for its kind and the next row still goes', async () => {
    const q = createSyncQueue(), log = []
    const a = gate(log, 'a'), b = gate(log, 'b')
    q.enqueue({ key: 'a', kind: 'briefing', run: a.run })
    q.enqueue({ key: 'b', kind: 'log', run: b.run })
    a.fail(new Error('offline')); await tick()
    expect(q.getState().error).toMatchObject({ briefing: 'offline', log: '' })
    expect(q.getState().running).toBe('b')
    b.finish(); await tick()
    expect(log).toEqual(['start a', 'start b', 'end b'])
  })

  it('a new tap of that kind clears its old error', async () => {
    const q = createSyncQueue(), log = []
    const a = gate(log, 'a')
    q.enqueue({ key: 'a', kind: 'log', run: a.run })
    a.fail(new Error('nope')); await tick()
    expect(q.getState().error.log).toBe('nope')
    q.enqueue({ key: 'b', kind: 'log', run: gate(log, 'b').run })
    expect(q.getState().error.log).toBe('')
  })

  it('a 403 (code owned by another device) drops everything still waiting', async () => {
    const q = createSyncQueue(), log = []
    const a = gate(log, 'a')
    q.enqueue({ key: 'a', kind: 'log', run: a.run })
    q.enqueue({ key: 'b', kind: 'log', run: gate(log, 'b').run })
    q.enqueue({ key: 'c', kind: 'briefing', run: gate(log, 'c').run })
    a.fail(Object.assign(new Error('not owner'), { status: 403 })); await tick()
    expect(q.getState()).toMatchObject({ running: null, waiting: [] })
    expect(log).toEqual(['start a'])
  })

  it('tells subscribers about every change, with a new state object each time', async () => {
    const q = createSyncQueue(), log = []
    const a = gate(log, 'a')
    const seen = []
    const off = q.subscribe(() => seen.push(q.getState()))
    const before = q.getState()
    q.enqueue({ key: 'a', kind: 'log', run: a.run })
    a.finish(); await tick()
    off()
    q.enqueue({ key: 'b', kind: 'log', run: gate(log, 'b').run })
    expect(seen.length).toBeGreaterThanOrEqual(2)
    expect(seen[0]).not.toBe(before)
    expect(seen.at(-1)).toMatchObject({ running: null, waiting: [] })
    expect(q.getState()).toBe(q.getState())   // stable between changes
  })
})
