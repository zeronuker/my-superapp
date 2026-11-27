import { describe, it, expect, beforeAll } from 'vitest'

// public/cvr-peek.js is a temporary read-only inspector run from a bookmark on the CVR site; with no document it only
// exposes its pure helpers: masking names, spotting a crew list and labelled times, and outlining a JSON answer.
let P
beforeAll(async () => { await import('../../public/cvr-peek.js'); P = globalThis.__cbPeek })

describe('maskName', () => {
  it('keeps only each word\'s first letter', () => {
    expect(P.maskName('AMIR RASHID')).toBe('A*** R***')
    expect(P.maskName('  Lee   Mei Ling ')).toBe('L*** M*** L***')
  })
})

describe('maskText', () => {
  it('masks the names after a role word and keeps the role', () => {
    expect(P.maskText('PIC AMIR RASHID | 9M-LNQ 140706')).toBe('PIC A*** R*** | 9M-LNQ 140706')
    expect(P.maskText('Captain: Amir Rashid  F/O Lee Mei')).toContain('Captain A*** R***')
    expect(P.maskText('Captain: Amir Rashid  F/O Lee Mei')).toContain('F/O L*** M***')
  })
  it('masks e-mail addresses and long phone numbers', () => {
    expect(P.maskText('mail a.b@batikair.com.my')).toBe('mail [email]')
    expect(P.maskText('call +60 12-345 6789')).toBe('call [number]')
  })
  it('leaves text with no names alone', () => {
    expect(P.maskText('OD1703 | TWU BKI | 07-Nov-2026 | Submitted')).toBe('OD1703 | TWU BKI | 07-Nov-2026 | Submitted')
    expect(P.maskText(null)).toBe('')
  })
})

describe('findCrew', () => {
  it('counts the people after each role word', () => {
    expect(P.findCrew('PIC AMIR RASHID  FO LEE MEI  CCM ALI AHMAD  CCM SITI NOR')).toEqual({ PIC: 1, FO: 1, CCM: 2 })
  })
  it('is empty when there is no role followed by a name', () => {
    expect(P.findCrew('OD1703 | TWU BKI | Submitted')).toEqual({})
    expect(P.findCrew(undefined)).toEqual({})
  })
})

describe('findTimes', () => {
  it('pairs labels with times, with or without a colon', () => {
    const t = P.findTimes('STD 02:15  STA 0349  Off Block: 02:20  ATD 0221')
    expect(t.pairs).toEqual([
      { label: 'STD', time: '02:15' }, { label: 'STA', time: '0349' },
      { label: 'OFF BLOCK', time: '02:20' }, { label: 'ATD', time: '0221' },
    ])
  })
  it('says whether words for ACTUAL and SCHEDULED appear at all', () => {
    expect(P.findTimes('STD 0215 STA 0349')).toMatchObject({ actualWords: false, scheduledWords: true })
    expect(P.findTimes('Actual departure 0221')).toMatchObject({ actualWords: true, scheduledWords: false })
    expect(P.findTimes('nothing here')).toEqual({ pairs: [], actualWords: false, scheduledWords: false })
  })
})

describe('outline', () => {
  it('lists paths with types and samples, first array element only', () => {
    const lines = P.outline({ flight: 'OD1703', crew: [{ name: 'AMIR RASHID', position: 'CAPT' }, { name: 'LEE', position: 'FO' }], block: 94 })
    expect(lines).toContain('$.flight: string = OD1703')
    expect(lines).toContain('$.crew: array(2)')
    expect(lines).toContain('$.crew[0].position: string = CAPT')
    expect(lines).toContain('$.block: number = 94')
    expect(lines.filter(l => l.includes('crew[1]'))).toEqual([])
  })
  it('masks values under name-like keys', () => {
    const lines = P.outline({ crew: [{ name: 'AMIR RASHID', staffNo: '123456', email: 'a@b.com' }] }).join('\n')
    expect(lines).toContain('$.crew[0].name: string = A*** R***')
    expect(lines).toContain('$.crew[0].staffNo: string = 1***')
    expect(lines).not.toContain('AMIR')
  })
  it('shows null and stops at a sensible size', () => {
    expect(P.outline({ a: null })).toContain('$.a: null = null')
    expect(P.outline(Array.from({ length: 500 }, (_, i) => ({ ['k' + i]: i })).reduce((a, o) => ({ ...a, ...o }), {})).length).toBeLessThanOrEqual(141)
  })
})
