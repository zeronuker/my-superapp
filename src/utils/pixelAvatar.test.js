import { describe, it, expect } from 'vitest'
import { pixelFace, pixelRuns, rankShape } from './pixelAvatar.js'

const key = g => g.flat().join('|')

describe('pixelFace', () => {
  it('gives the same face for the same seed', () => {
    expect(key(pixelFace('5218'))).toBe(key(pixelFace('5218')))
  })
  it('gives different faces for different people', () => {
    const faces = new Set(Array.from({ length: 200 }, (_, i) => key(pixelFace(`crew-${i}`))))
    expect(faces.size).toBeGreaterThanOrEqual(195)
  })
  it('is 16 by 16 and has a head and shoulders', () => {
    const g = pixelFace('x')
    expect(g).toHaveLength(16)
    expect(g.every(r => r.length === 16)).toBe(true)
    expect(g[7][6]).toBeTruthy()
    expect(g[14][8]).toBeTruthy()
  })
  it('turns a face into runs that cover every coloured pixel', () => {
    const g = pixelFace('NCK')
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
