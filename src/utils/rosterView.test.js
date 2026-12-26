import { describe, it, expect } from 'vitest'
import { rememberCode, colorCodes, chipName, buildView, sameView, MAX_VIEW_CODES } from './rosterView.js'

const item = (staffNo, sentAt = 100) => ({ id: `OD-${staffNo}-2026-12`, sentAt, roster: { airline: 'OD', month: '2026-12', person: { staffNo, name: 'X' } } })

describe('rosterView', () => {
  it('adds a code without dropping the others, and keeps five', () => {
    const two = rememberCode(rememberCode([], 'A', 'ONE'), 'B', 'TWO')
    expect(two.map(c => c.code)).toEqual(['A', 'B'])
    expect(rememberCode(two, 'A', 'NEW')).toEqual([{ code: 'A', name: 'NEW' }, { code: 'B', name: 'TWO' }])
    expect(rememberCode(two, 'A', 'ONE', '1002')[0]).toEqual({ code: 'A', name: 'ONE', seed: '1002' }) // whose face its button shows
    let many = []
    for (const c of 'ABCDEFG') many = rememberCode(many, c, c)
    expect(many).toHaveLength(MAX_VIEW_CODES)
  })
  it('gives each code its own colour, not yours, and keeps it', () => {
    const three = colorCodes([{ code: 'A', name: 'ONE' }, { code: 'B', name: 'TWO' }, { code: 'C', name: 'THREE' }], 1)
    expect(three.map(c => c.color)).toEqual([0, 2, 3])
    const later = colorCodes(rememberCode(rememberCode(three.slice(1), 'B', 'NEW'), 'D', 'FOUR'), 1)
    expect(later.map(c => [c.code, c.color])).toEqual([['B', 2], ['C', 3], ['D', 0]])
  })
  it('tells two codes of one owner apart', () => {
    const list = [{ code: 'AAAA-1111', name: 'CAPT' }, { code: 'BBBB-2222', name: 'CAPT' }]
    expect(chipName(list, list[1])).toBe('CAPT · 2222')
    expect(chipName([list[0]], list[0])).toBe('CAPT')
  })
  it('follows the owner’s master and order and leaves out deleted rosters', () => {
    const view = buildView([item('1'), item('2'), item('3'), item('4', 10)], {
      masterId: 'OD:2:2026-12', order: ['OD:3:2026-12'], removed: { 'OD-4-2026-12': 50 },
    })
    expect(view.masterId).toBe('OD:2:2026-12')
    expect(view.order).toEqual(['OD:3:2026-12', 'OD:1:2026-12'])
    expect(Object.keys(view.records)).toHaveLength(3)
  })
  it('works without a settings entry', () => {
    expect(buildView([item('1')], null).masterId).toBe('OD:1:2026-12')
  })
  it('knows a refresh that brings nothing new, whoever was tapped to the front meanwhile', () => {
    const items = [item('1'), item('2'), item('3')]
    const got = buildView(items, null)
    const shown = { ...got, cloudOrder: got.order, order: [...got.order].reverse() }
    expect(sameView(shown, buildView(items, null))).toBe(true)
    expect(sameView(shown, buildView(items.slice(1), null))).toBe(false)
    expect(sameView(shown, buildView([item('1'), ...items.slice(1)], null))).toBe(false) // read again
    expect(sameView(shown, buildView(items, { order: ['OD:3:2026-12'] }))).toBe(false)
  })
})
