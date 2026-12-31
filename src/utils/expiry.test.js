import { describe, it, expect } from 'vitest'
import { daysLeft, band, sortByDate, expiryError, leftText, leftLine, leftShort, timeline, yearMonths, calendarYears } from './expiry.js'

describe('expiry', () => {
  it('counts days and bands them', () => {
    expect(daysLeft('2027-01-20', '2026-12-21')).toBe(30)
    expect(daysLeft('2026-12-20', '2026-12-21')).toBe(-1)
    expect([200, 91, 90, 31, 30, 0, -1].map(band)).toEqual(['green', 'green', 'amber', 'amber', 'red', 'red', 'expired'])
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

describe('time wording', () => {
  it('uses days, then months, then years', () => {
    expect(leftText(1)).toEqual(['1', 'DAY'])
    expect(leftText(90)).toEqual(['90', 'DAYS'])
    expect(leftText(189)).toEqual(['6', 'MTHS'])
    expect(leftText(1328)).toEqual(['3.6', 'YRS'])
    expect(leftText(-13)).toEqual(['13', 'AGO'])
    expect(leftText(-200)).toEqual(['6M', 'AGO'])
  })
})

describe('timeline', () => {
  const today = '2026-12-23'
  const list = [{ text: 'b', date: '2027-01-20' }, { text: 'a', date: '2027-01-15' }, { text: 'old', date: '2026-12-10' }, { text: 'last', date: '2027-11-30' }, { text: 'p', date: '2027-12-01' }, { text: 'c', date: '' }]
  const t = timeline(list, today)
  const names = items => items.map(e => e.text)
  it('runs 12 months from this one, soonest first', () => {
    expect(t.months.map(m => m.key)).toEqual(['2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06', '2027-07', '2027-08', '2027-09', '2027-10', '2027-11'])
    expect(names(t.months[0].items)).toEqual(['old'])
    expect(names(t.months[1].items)).toEqual(['a', 'b'])
    expect(names(t.months[11].items)).toEqual(['last'])
  })
  it('splits off the two most urgent, the expired, what is later and what never expires', () => {
    expect(names(t.next)).toEqual(['old', 'a'])
    expect(names(t.expired)).toEqual(['old'])
    expect(names(t.later)).toEqual(['p'])
    expect(names(t.never)).toEqual(['c'])
    expect(timeline([{ text: 'c', date: '' }], today).next).toEqual([])
  })
  it('says the time left in a few words', () => {
    expect([15, 189, 1, 0, -10, -200].map(leftShort)).toEqual(['15 days', '6 months', '1 day', 'today', '10d ago', '6M ago'])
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
