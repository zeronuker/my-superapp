import { describe, it, expect } from 'vitest'
import { recordsOf, mergeMonths, defaultMonth, overPeople, oldMonths, MAX_PEOPLE, monthWindow, windowDates } from './rosterMonths.js'

const rec = (name, month, duties = []) => ({
  id: `OD:${name}:${month}`,
  roster: { airline: 'OD', month, person: { staffNo: name }, period: { from: `${month}-01`, to: `${month}-28` }, duties, hotels: [] },
})

describe('months', () => {
  const duty = { code: 'SBY', report: '2026-12-31T20:00:00Z', release: '2027-01-01T04:00:00Z', sectors: [] }
  const all = [rec('A', '2027-01', [duty]), rec('B', '2026-12'), rec('A', '2026-12', [duty])]
  it('puts one person’s months together, a shared duty once', () => {
    const merged = mergeMonths(recordsOf(all, 'OD:A'))
    expect(merged.period).toEqual({ from: '2026-12-01', to: '2027-01-28' })
    expect(merged.duties).toHaveLength(1)
  })
  it('opens on this month, else the latest before, else the first after', () => {
    const months = ['2026-11', '2026-12', '2027-02']
    expect(defaultMonth(months, '2026-12')).toBe('2026-12')
    expect(defaultMonth(months, '2027-01')).toBe('2026-12')
    expect(defaultMonth(months, '2026-09')).toBe('2026-11')
    expect(defaultMonth([], '2026-12')).toBeNull()
  })
  it('limits people, not months', () => {
    const full = Array.from({ length: MAX_PEOPLE }, (_, i) => rec(`P${i}`, '2026-12'))
    expect(overPeople(full, rec('NEW', '2026-12').roster)).toBe(true)
    expect(overPeople(full, rec('P1', '2027-01').roster)).toBe(false)
  })
  it('keeps the newest twelve months', () => {
    const many = Array.from({ length: 14 }, (_, i) => rec('A', `${2026 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`))
    expect(oldMonths(many, 'OD:A')).toEqual(['OD:A:2026-01', 'OD:A:2026-02'])
  })
})

describe('continuous months', () => {
  it('runs over a year end and stays between 1 and 6', () => {
    expect(monthWindow('2026-11', 3)).toEqual(['2026-11', '2026-12', '2027-01'])
    expect(monthWindow('2026-11', undefined)).toEqual(['2026-11'])
    expect(monthWindow('2026-01', 99)).toHaveLength(6)
  })
  it('joins the dates of every roster once, in order', () => {
    const roster = (from, to) => ({ period: { from, to }, duties: [] })
    expect(windowDates([roster('2027-01-01', '2027-01-02'), roster('2026-12-31', '2026-12-31'), roster('2027-01-01', '2027-01-02')]))
      .toEqual(['2026-12-31', '2027-01-01', '2027-01-02'])
    expect(windowDates([])).toEqual([])
  })
})
