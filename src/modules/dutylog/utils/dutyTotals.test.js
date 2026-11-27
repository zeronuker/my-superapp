import { describe, it, expect } from 'vitest'
import { parseTime, minutesBetween, parseKg, sectorFigures, dutyBlock, formatHM, formatKg } from './dutyTotals'

const sector = (o = {}) => ({ offBlk: '', takeoff: '', ldg: '', onBlk: '', fuelOff: '', fuelOn: '', ...o })
const full = { offBlk: '0215', takeoff: '0228', ldg: '0341', onBlk: '0349', fuelOff: '7200', fuelOn: '3900' }

describe('parseTime', () => {
  it('reads 4 digits, with or without the colon', () => {
    expect(parseTime('0215')).toBe(135)
    expect(parseTime('02:15')).toBe(135)
    expect(parseTime('2359')).toBe(1439)
  })
  it('refuses anything that is not a full, real time', () => {
    for (const v of ['', null, undefined, '02', '021', '2400', '0260', 'abcd']) expect(parseTime(v)).toBeNull()
  })
})

describe('minutesBetween', () => {
  it('counts the minutes from one time to the next', () => {
    expect(minutesBetween('0215', '0349')).toBe(94)
    expect(minutesBetween('0215', '0215')).toBe(0)
  })
  it('goes past midnight', () => {
    expect(minutesBetween('2350', '0010')).toBe(20)
    expect(minutesBetween('23:00', '02:30')).toBe(210)
  })
  it('is null when either time is missing', () => {
    expect(minutesBetween('', '0349')).toBeNull()
    expect(minutesBetween('0215', '03')).toBeNull()
  })
})

describe('parseKg', () => {
  it('reads plain and comma-grouped numbers', () => {
    expect(parseKg('7200')).toBe(7200)
    expect(parseKg('7,200')).toBe(7200)
    expect(parseKg(' 7 200 ')).toBe(7200)
  })
  it('is null for empty or non-numbers', () => {
    for (const v of ['', null, undefined, 'abc', '12KG', '-5']) expect(parseKg(v)).toBeNull()
  })
})

describe('sectorFigures', () => {
  it('works out block time, flight time and burn', () => {
    expect(sectorFigures(sector(full))).toEqual({ block: 94, flight: 73, burn: 3300 })
  })
  it('leaves out what is not filled in', () => {
    expect(sectorFigures(sector({ offBlk: '0215', onBlk: '0349' }))).toEqual({ block: 94, flight: null, burn: null })
    expect(sectorFigures(sector())).toEqual({ block: null, flight: null, burn: null })
  })
  it('does not count a burn with more fuel on block than off block', () => {
    expect(sectorFigures(sector({ fuelOff: '3900', fuelOn: '7200' })).burn).toBeNull()
    expect(sectorFigures(sector({ fuelOff: '3900', fuelOn: '3900' })).burn).toBe(0)
  })
})

describe('dutyBlock', () => {
  it('adds up the block time of every sector that has one', () => {
    const r = dutyBlock([sector(full), sector({ offBlk: '0455', onBlk: '0629' })])
    expect(r).toEqual({ minutes: 94 + 94, counted: 2, total: 2 })
  })
  it('skips sectors with no block time and says how many it counted', () => {
    expect(dutyBlock([sector(full), sector(), sector({ offBlk: '0800' })])).toEqual({ minutes: 94, counted: 1, total: 3 })
  })
  it('is null when no sector has a block time', () => {
    expect(dutyBlock([sector(), sector()])).toEqual({ minutes: null, counted: 0, total: 2 })
    expect(dutyBlock([])).toEqual({ minutes: null, counted: 0, total: 0 })
  })
  it('adds sectors that cross midnight correctly', () => {
    expect(dutyBlock([sector({ offBlk: '2300', onBlk: '0030' }), sector({ offBlk: '0100', onBlk: '0200' })]).minutes).toBe(150)
  })
})

describe('formatters', () => {
  it('shows hours and two-digit minutes, or a dash', () => {
    expect(formatHM(94)).toBe('1:34')
    expect(formatHM(0)).toBe('0:00')
    expect(formatHM(605)).toBe('10:05')
    expect(formatHM(null)).toBe('—')
  })
  it('groups kilograms, or a dash', () => {
    expect(formatKg(3300)).toBe('3,300')
    expect(formatKg(0)).toBe('0')
    expect(formatKg(null)).toBe('—')
  })
})
