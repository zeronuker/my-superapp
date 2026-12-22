import { describe, it, expect } from 'vitest'
import { blockText } from './rosterUi'
import { dayCell } from '../../utils/rosterCompare'

const flight = {
  date: '2026-12-21', kind: 'flight', code: 'OD171', report: '2026-12-21T08:00:00Z', release: '2026-12-21T22:45:00Z',
  sectors: [{ from: 'KUL', to: 'DPS' }, { from: 'DPS', to: 'SYD' }],
}
const rec = { roster: { person: { base: 'KUL' }, duties: [flight] } }

describe('blockText', () => {
  it('joins flight and route when wide, splits them when narrow', () => {
    const cell = dayCell(rec.roster, '2026-12-21')
    expect(blockText(rec, cell)).toEqual(['OD171 KUL-DPS-SYD', '16:00–09:45 ⁺¹'])
    expect(blockText(rec, cell, true)).toEqual(['OD171', 'KUL-DPS-SYD', '16:00–09:45 ⁺¹'])
  })
  it('drops "until" from a carried-over day when narrow', () => {
    const cell = dayCell(rec.roster, '2026-12-22')
    expect(blockText(rec, cell)[1]).toBe('↓ until 09:45')
    expect(blockText(rec, cell, true)[2]).toBe('↓ 09:45')
  })
  it('gives one line for a day with nothing to add', () => {
    expect(blockText(rec, dayCell(rec.roster, '2026-12-25'))).toEqual(['—'])
  })
})

describe('giveColors', () => {
  it('gives the lowest free number in list order, keeps the ones given, and one person one colour', async () => {
    const { giveColors } = await import('./rosterUi.js')
    const first = giveColors([{ id: 'OD:1:2026-12' }, { id: 'OD:2:2026-12' }, { id: 'FY:3:2026-12' }])
    expect(first.map(r => r.color)).toEqual([0, 1, 2])
    const swapped = giveColors([first[2], first[0], { id: 'OD:4:2026-12' }, { id: 'FY:3:2027-01' }])
    expect(swapped.map(r => r.color)).toEqual([2, 0, 1, 2]) // 1 is free again, and FY:3 keeps 2 next month
  })
})
