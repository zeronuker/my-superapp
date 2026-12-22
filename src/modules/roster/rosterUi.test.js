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
