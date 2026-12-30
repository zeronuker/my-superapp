import { describe, it, expect } from 'vitest'
import { placeOfIata } from './rosterTime.js'

describe('placeOfIata', () => {
  it('writes city then country', () => {
    expect(placeOfIata('BKI')).toBe('Kota Kinabalu, Malaysia')
    expect(placeOfIata('KUL')).toBe('Kuala Lumpur, Malaysia')
    expect(placeOfIata('SYD')).toBe('Sydney, Australia')
    expect(placeOfIata('NRT')).toBe('Narita, Japan')
  })
  it('falls back to the code for an airport it does not know', () => {
    expect(placeOfIata('ZZZ')).toBe('ZZZ')
  })
})
