import { describe, it, expect } from 'vitest'
import { blockText, dayBars, dutyTimes, isQuiet } from './rosterUi'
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
  const free = (date, kind) => ({ date, kind, code: kind.toUpperCase(), report: `${date}T00:00:00Z`, release: `${date}T10:00:00Z`, sectors: [] })
  it('puts the route first, then times and flight; the flight gets its own line when narrow', () => {
    const cell = dayView(rec.roster, '2026-12-21')
    expect(blockText(rec, cell)).toEqual(['KUL-DPS-SYD', '16:00–09:45⁺¹ · OD171'])
    expect(blockText(rec, cell, true)).toEqual(['KUL-DPS-SYD', '16:00–09:45⁺¹', 'OD171'])
    expect(isQuiet(cell)).toBe(false)
  })
  it('names deadhead legs on their own line, whether all or some are', () => {
    const dayOf = dhs => ({ roster: { person: { base: 'KUL' }, duties: [{ ...flight, sectors: flight.sectors.map((s, i) => ({ ...s, dh: dhs[i] })) }] } })
    const text = dhs => blockText(dayOf(dhs), dayView(dayOf(dhs).roster, '2026-12-21')).at(-1)
    expect(text([true, true])).toBe('DH KUL-DPS, DPS-SYD')
    expect(text([false, true])).toBe('DH DPS-SYD')
  })
  it('a day an earlier duty only ends on is quiet: off after it, or where they landed', () => {
    const day = roster => { const cell = dayView(roster, '2026-12-22'); return [isQuiet(cell), blockText({ roster }, cell)] }
    expect(day(rec.roster)).toEqual([true, ['Lands SYD 08:00']])
    expect(blockText(rec, dayView(rec.roster, '2026-12-22'), true)).toEqual(['↓ SYD 08:00'])
    const night = { person: { base: 'KUL' }, duties: [{ ...free('2026-12-21', 'standby'), report: '2026-12-21T09:00:00Z', release: '2026-12-21T19:00:00Z' }, free('2026-12-22', 'off')] }
    expect(day(night)).toEqual([true, ['Off after 03:00']])
    expect(dutyTimes(night, night.duties[0])).toBe('17:00–03:00⁺¹')
    expect(blockText({ roster: night }, dayView(night, '2026-12-21'))).toEqual(['STANDBY', '17:00–03:00⁺¹'])
    expect(blockText({ roster: night }, dayView(night, '2026-12-22'), true)).toEqual(['Off 03:00'])
  })
  it('gives one word for a free day', () => {
    const say = kind => { const roster = { person: { base: 'KUL' }, duties: [free('2026-12-25', kind)] }; return blockText({ roster }, dayView(roster, '2026-12-25')) }
    expect(['off', 'leave', 'ro'].map(say)).toEqual([['Off'], ['Leave'], ['Request off']])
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

describe('dayBars', () => {
  const duty = (date, report, ...sectors) => ({ date, kind: 'flight', code: sectors[0].flt, report, release: sectors.at(-1).arr, sectors })
  // flies home after midnight, then reports again that evening (times UTC, Kuala Lumpur is +8)
  const home = duty('2026-12-25', '2026-12-25T09:55:00Z', sec('AK5114', 'KUL', 'BKI', '2026-12-25', '20:49', '2026-12-25', '23:45'), sec('AK5115', 'BKI', 'KUL', '2026-12-26', '00:10', '2026-12-26', '02:42'))
  const next = duty('2026-12-26', '2026-12-26T12:30:00Z', sec('AK13', 'KUL', 'MAA', '2026-12-26', '21:45', '2026-12-26', '22:59'))
  const r = { person: { base: 'KUL' }, duties: [home, next] }

  it('gives each duty of a date its own route and time', () => {
    expect(dayBars(r, dayView(r, '2026-12-26'))).toEqual([{ route: 'BKI-KUL', time: '00:10' }, { route: 'KUL-MAA', time: '20:30' }])
  })
  it('is null for a date with one duty', () => {
    expect(dayBars(r, dayView(r, '2026-12-25'))).toBe(null)
  })
})
