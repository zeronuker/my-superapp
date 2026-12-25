import { describe, it, expect } from 'vitest'
import { daysLeft, band, yearShare, sortByDate, expiryError, leftText, leftLine, yearMonths, calendarYears } from './expiry.js'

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

describe('dial wording', () => {
  it('uses days, then months, then years', () => {
    expect(leftText(1)).toEqual(['1', 'DAY'])
    expect(leftText(90)).toEqual(['90', 'DAYS'])
    expect(leftText(189)).toEqual(['6', 'MTHS'])
    expect(leftText(1328)).toEqual(['3.6', 'YRS'])
    expect(leftText(-13)).toEqual(['13', 'AGO'])
    expect(leftText(-200)).toEqual(['6M', 'AGO'])
  })
})

describe('year calendar', () => {
  const today = '2026-12-23'
  const list = [{ text: 'b', date: '2027-01-20' }, { text: 'a', date: '2027-01-15' }, { text: 'old', date: '2026-12-10' }, { text: 'p', date: '2030-08-12' }, { text: 'c', date: '' }]
  it('puts each dated item in its month, soonest first', () => {
    const m = yearMonths(list, 2027)
    expect(m).toHaveLength(12)
    expect(m[0].map(e => e.text)).toEqual(['a', 'b'])
    expect(m.flat()).toHaveLength(2)
  })
  it('opens on the year of the earliest expiry', () => {
    expect(calendarYears(list, today)).toEqual({ first: 2026, last: 2030, open: 2026 })
    expect(calendarYears([], today)).toEqual({ first: 2026, last: 2026, open: 2026 })
  })
})

describe('leftLine', () => {
  it('says the time left, or since, in words', () => {
    expect(leftLine(1241)).toBe('3.4 years left')
    expect(leftLine(189)).toBe('6 months left')
    expect(leftLine(1)).toBe('1 day left')
    expect(leftLine(0)).toBe('Expires today')
    expect(leftLine(-1)).toBe('Expired 1 day ago')
    expect(leftLine(-200)).toBe('Expired 6 months ago')
  })
})
