import { describe, it, expect } from 'vitest'
import { ALL_ON, hideColumn, showColumn, frontColumn, forgetColumn, hiddenOf, columnsOf } from './rosterColumns'

const list = ['a', 'b', 'c', 'd', 'e']
// the crew list after someone is hidden or shown: they go to the bottom
const toEnd = (keys, k) => [...keys.filter(x => x !== k), k]
const table = (keys, count, c) => columnsOf(keys.filter(k => !c.off.includes(k)), count, c.kept)

describe('roster columns', () => {
  it('shows the first of the list, as many as fit', () => {
    expect(table(list, 3, ALL_ON)).toEqual(['a', 'b', 'c'])
    expect(table(list, 9, ALL_ON)).toEqual(list)
    expect(columnsOf(list, 0, ['a'])).toEqual([])
  })
  it('hiding lets the next person in', () => {
    expect(table(toEnd(list, 'b'), 3, hideColumn(ALL_ON, 'b'))).toEqual(['a', 'c', 'd'])
  })
  it('someone brought back is the last column, and the one there before makes way', () => {
    const c = showColumn(hideColumn(ALL_ON, 'b'), 'b')
    expect(table(toEnd(list, 'b'), 3, c)).toEqual(['a', 'c', 'b'])
  })
  it('two brought back both stay, the latest last', () => {
    const c = showColumn(showColumn(hideColumn(hideColumn(ALL_ON, 'a'), 'b'), 'b'), 'a')
    expect(table(toEnd(toEnd(list, 'b'), 'a'), 3, c)).toEqual(['c', 'b', 'a'])
  })
  it('a tap in the crew list always gets a column', () => {
    const full = { off: ['e'], kept: ['a', 'b', 'c'] }
    const c = frontColumn(full, 'e', 3)
    expect(c).toEqual({ off: [], kept: ['b', 'c'] })
    expect(table(['e', 'd', 'a', 'b', 'c'], 3, c)).toEqual(['e', 'b', 'c'])
    expect(frontColumn(full, 'e', 1).kept).toEqual([])
  })
  it('never leaves the table empty', () => {
    expect(hiddenOf({ off: ['a'], kept: [] }, ['a'])).toEqual([])
    expect(hiddenOf({ off: ['a'], kept: [] }, ['a', 'b'])).toEqual(['a'])
  })
  it('forgets a removed person', () => {
    expect(forgetColumn({ off: ['a'], kept: ['b'] }, 'a')).toEqual({ off: [], kept: ['b'] })
  })
})
