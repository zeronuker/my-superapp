import { describe, it, expect } from 'vitest'
import { daysLeft, band, yearShare, sortByDate, expiryError } from './expiry.js'

describe('expiry', () => {
  it('counts days and bands them', () => {
    expect(daysLeft('2027-01-20', '2026-12-21')).toBe(30)
    expect(daysLeft('2026-12-20', '2026-12-21')).toBe(-1)
    expect([200, 91, 90, 31, 30, 0, -1].map(band)).toEqual(['green', 'green', 'amber', 'amber', 'red', 'red', 'expired'])
  })
  it('keeps the bar between empty and full', () => {
    expect(yearShare(-5)).toBe(0)
    expect(yearShare(730)).toBe(1)
    expect(yearShare(182.5)).toBeCloseTo(0.5)
  })
  it('sorts by date and asks for both fields', () => {
    expect(sortByDate([{ text: 'b', date: '2027-02-01' }, { text: 'a', date: '2026-12-01' }]).map(e => e.text)).toEqual(['a', 'b'])
    expect(expiryError(' ', '2027-01-01')).toMatch(/what/)
    expect(expiryError('Medical', '')).toMatch(/date/)
    expect(expiryError('Medical', '2027-01-01')).toBe('')
    expect(expiryError('DIL Rated', '', true)).toBe('')
    expect(sortByDate([{ text: 'never', date: '' }, { text: 'soon', date: '2030-01-01' }]).map(e => e.text)).toEqual(['soon', 'never'])
  })
})
