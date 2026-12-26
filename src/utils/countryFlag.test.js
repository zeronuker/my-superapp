import { describe, it, expect } from 'vitest'
import { codeOf } from './countryFlag.js'
import { countryOfIata } from './rosterTime.js'

describe('codeOf', () => {
  it('flags the countries the rosters fly to', () => {
    expect(codeOf(countryOfIata('KUL'))).toBe('MY')
    expect(codeOf(countryOfIata('PER'))).toBe('AU')
    expect(codeOf(countryOfIata('HKG'))).toBe('HK')
    expect(codeOf('Nowhere')).toBeUndefined()
  })
})
