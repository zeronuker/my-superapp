import { describe, it, expect } from 'vitest'
import { pixelFace, pixelRuns, rankShape } from './pixelAvatar.js'

const key = g => g.flat().join('|')

describe('pixelFace', () => {
  const who = (rank, staffNo = '5218') => key(pixelFace({ rank, staffNo }, 'red'))
  it('draws one picture a rank group, whoever it is', () => {
    expect(who('CPT', '1')).toBe(who('CAPT', '2'))
    expect(new Set(['CPT', 'FO', 'ICC', 'CC'].map(r => who(r))).size).toBe(4)
  })
  it('gives an unknown rank one of ten ground roles, the same one every time', () => {
    expect(who(null)).toBe(who(undefined))
    expect(new Set(Array.from({ length: 200 }, (_, i) => who(null, `crew-${i}`))).size).toBe(10)
  })
  it('dyes the clothes in the person\'s colour', () => {
    expect(who('CPT')).toContain('red')
    expect(who('CPT')).not.toBe(key(pixelFace({ rank: 'CPT' }, 'blue')))
  })
  it('is 16 by 16 and has a head and shoulders', () => {
    const g = pixelFace({ name: 'x' }, 'red')
    expect(g).toHaveLength(16)
    expect(g.every(r => r.length === 16)).toBe(true)
    expect(g[7][6]).toBeTruthy()
    expect(g[14][8]).toBeTruthy()
  })
  it('turns a face into runs that cover every coloured pixel', () => {
    const g = pixelFace({ rank: 'FO' }, 'red')
    expect(pixelRuns(g).reduce((n, r) => n + r.w, 0)).toBe(g.flat().filter(Boolean).length)
  })
})

describe('rankShape', () => {
  it('gives each rank group its own shape', () => {
    expect(rankShape('CPT')).toBe(rankShape('CAPT'))
    expect(rankShape('IFS')).toBe(rankShape('ICC'))
    expect(rankShape('SC')).toBe(rankShape('ICC'))
    expect(rankShape('FSS')).toBe(rankShape('CC'))
    expect(new Set(['CPT', 'FO', 'IFS', 'CC', null].map(rankShape)).size).toBe(5)
  })
  it('is a circle for a rank it does not know', () => {
    expect(rankShape('XYZ')).toBe('circle(50%)')
    expect(rankShape(undefined)).toBe('circle(50%)')
  })
})
