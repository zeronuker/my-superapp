import { describe, it, expect, beforeAll } from 'vitest'

// public/cvr-peek.js is a temporary read-only inspector run from a bookmark on the CVR site; with no document it only
// exposes its pure helpers: spotting a crew list and labelled times, outlining a JSON answer, turning HTML into text.
let P
beforeAll(async () => { await import('../../public/cvr-peek.js'); P = globalThis.__cbPeek })

describe('findCrew', () => {
  it('counts the people after each role word', () => {
    expect(P.findCrew('PIC TAN AH KOW  FO LEE MEI  CCM ALI AHMAD  CCM SITI NOR')).toEqual({ PIC: 1, FO: 1, CCM: 2 })
  })
  it('takes a long name whole and stops at the next role word', () => {
    expect(P.findCrew('PIC AMIR BIN ABDUL RAHMAN (5218) SIC WONG WING (7218)')).toEqual({ PIC: 1, SIC: 1 })
  })
  it('knows Title Case roles too', () => {
    expect(P.findCrew('Captain: Tan Ah Kow  First Officer Lee Mei')).toEqual({ CAPTAIN: 1, 'FIRST OFFICER': 1 })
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
  it('reads the roster row\'s "D: 14:00  A: 20:50"', () => {
    expect(P.findTimes('| D: 14:00 A: 20:50 9M-LRD').pairs).toEqual([{ label: 'D', time: '14:00' }, { label: 'A', time: '20:50' }])
  })
  it('says whether words for ACTUAL and SCHEDULED appear at all', () => {
    expect(P.findTimes('STD 0215 STA 0349')).toMatchObject({ actualWords: false, scheduledWords: true })
    expect(P.findTimes('Actual departure 0221')).toMatchObject({ actualWords: true, scheduledWords: false })
    expect(P.findTimes('nothing here')).toEqual({ pairs: [], actualWords: false, scheduledWords: false })
  })
})

describe('outline', () => {
  it('lists paths with types and samples, first array element only', () => {
    const lines = P.outline({ flight: 'OD1703', crew: [{ name: 'TAN AH KOW', position: 'CAPT' }, { name: 'LEE', position: 'FO' }], block: 94, extra: null })
    expect(lines).toContain('$.flight: string = OD1703')
    expect(lines).toContain('$.crew: array(2)')
    expect(lines).toContain('$.crew[0].name: string = TAN AH KOW')
    expect(lines).toContain('$.block: number = 94')
    expect(lines).toContain('$.extra: null = null')
    expect(lines.filter(l => l.includes('crew[1]'))).toEqual([])
  })
  it('stops at a sensible size', () => {
    const big = Object.fromEntries(Array.from({ length: 500 }, (_, i) => ['k' + i, i]))
    expect(P.outline(big).length).toBeLessThanOrEqual(141)
  })
})

describe('htmlText', () => {
  it('turns an HTML answer into plain text without scripts or styles', () => {
    expect(P.htmlText('<style>.a{}</style><div>Off&nbsp;Block</div><script>x()</script><td> 02:15 </td>')).toBe('Off Block 02:15')
    expect(P.htmlText(null)).toBe('')
  })
})
