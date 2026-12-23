import { describe, it, expect } from 'vitest'
import { flagOf } from './countryFlag.js'
import { countryOfIata } from './rosterTime.js'

describe('flagOf', () => {
  it('flags the countries the rosters fly to', () => {
    expect(flagOf(countryOfIata('KUL'))).toBe('🇲🇾')
    expect(flagOf(countryOfIata('PER'))).toBe('🇦🇺')
    expect(flagOf(countryOfIata('HKG'))).toBe('🇭🇰')
    expect(flagOf('Nowhere')).toBe('🏳️')
  })
})
