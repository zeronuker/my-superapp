import { describe, it, expect, vi } from 'vitest'
import { codeOf } from './countryFlag.js'
import { countryOfIata } from './rosterTime.js'

import AIRPORTS from '../data/airports.json'
import { hasFlag } from 'country-flag-icons'

describe('codeOf', () => {
  it('has a flag for every country an airport can be in', () => {
    const countries = [...new Set(Object.values(AIRPORTS).map(a => a.country).filter(Boolean))]
    expect(countries.length).toBeGreaterThan(150)
    expect(countries.filter(c => !hasFlag(codeOf(c) ?? ''))).toEqual([])
  })
  it('finds China where the browser calls it "China mainland" (Safari)', async () => {
    vi.resetModules()
    const real = Intl.DisplayNames.prototype.of
    vi.spyOn(Intl.DisplayNames.prototype, 'of').mockImplementation(function (c) { return c === 'CN' ? 'China mainland' : real.call(this, c) })
    const fresh = await import('./countryFlag.js')
    expect(fresh.codeOf('China')).toBe('CN')
    vi.restoreAllMocks()
  })
  it('flags the countries the rosters fly to', () => {
    expect(codeOf(countryOfIata('KUL'))).toBe('MY')
    expect(codeOf(countryOfIata('PER'))).toBe('AU')
    expect(codeOf(countryOfIata('HKG'))).toBe('HK')
    expect(codeOf('Nowhere')).toBeUndefined()
  })
})
