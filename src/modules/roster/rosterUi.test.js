import { describe, it, expect } from 'vitest'
import { blockText } from './rosterUi'
import { dayView } from '../../utils/rosterCompare'

const sec = (flt, from, to, depDate, depT, arrDate, arrT) => ({
  flt, from, to, dep: `${depDate}T${depT}:00Z`, arr: `${arrDate}T${arrT}:00Z`,
  depLocal: { date: depDate, time: depT }, arrLocal: { date: arrDate, time: arrT },
})
const flight = {
  date: '2026-12-21', kind: 'flight', code: 'OD171', report: '2026-12-21T08:00:00Z', release: '2026-12-21T22:45:00Z',
  sectors: [sec('OD171', 'KUL', 'DPS', '2026-12-21', '17:00', '2026-12-21', '20:00'), sec('OD171', 'DPS', 'SYD', '2026-12-21', '21:00', '2026-12-22', '08:00')],
}
const rec = { roster: { person: { base: 'KUL' }, duties: [flight] } }

describe('blockText', () => {
  it('joins flight and route when wide, splits them when narrow', () => {
    const cell = dayView(rec.roster, '2026-12-21')
    expect(blockText(rec, cell)).toEqual(['OD171 KUL-DPS-SYD', '16:00–09:45 ⁺¹'])
    expect(blockText(rec, cell, true)).toEqual(['OD171', 'KUL-DPS-SYD', '16:00–09:45 ⁺¹'])
  })
  it('names deadhead legs on their own line, whether all or some are', () => {
    const dayOf = dhs => ({ roster: { person: { base: 'KUL' }, duties: [{ ...flight, sectors: flight.sectors.map((s, i) => ({ ...s, dh: dhs[i] })) }] } })
    const text = dhs => blockText(dayOf(dhs), dayView(dayOf(dhs).roster, '2026-12-21'))
    expect(text([true, true])).toEqual(['OD171 KUL-DPS-SYD', '16:00–09:45 ⁺¹', 'DH KUL-DPS, DPS-SYD'])
    expect(text([false, true])).toEqual(['OD171 KUL-DPS-SYD', '16:00–09:45 ⁺¹', 'DH DPS-SYD'])
  })
  it('shows only the landing on a day with no departure', () => {
    expect(blockText(rec, dayView(rec.roster, '2026-12-22'))).toEqual(['↓ OD171', 'lands SYD 08:00'])
  })
  it('gives one line for a day with nothing to add', () => {
    expect(blockText(rec, dayView(rec.roster, '2026-12-25'))).toEqual(['—'])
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
