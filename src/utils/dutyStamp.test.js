import { describe, it, expect } from 'vitest'
import { dutyStamp } from './dutyStamp'

describe('dutyStamp', () => {
  it('day, month and UTC time; a dash for nothing', () => {
    expect(dutyStamp('2026-11-26T00:02:00Z')).toBe('26 NOV 00:02')
    expect(dutyStamp('2026-01-05T12:45:00Z')).toBe('05 JAN 12:45')
    expect(dutyStamp(null)).toBe('—')
    expect(dutyStamp('garbage')).toBe('—')
  })
})
