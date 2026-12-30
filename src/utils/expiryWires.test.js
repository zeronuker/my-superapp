import { describe, it, expect } from 'vitest'
import { wirePaths } from './expiryWires.js'

describe('wirePaths', () => {
  const months = [
    { x: 40, bottom: 100, lane: 310, targets: [{ x: 300, y: 200 }] },
    { x: 90, bottom: 100, lane: 317, targets: [{ x: 300, y: 320 }, { x: 300, y: 260 }] },
  ]
  const [first, second] = wirePaths(months, 100, 7)
  it('turns the first line lowest, down its own lane', () => {
    expect(first).toContain('Q40,112') // level = 100 + 5 + 7
    expect(second).toContain('Q90,105')
    expect(first).toContain('Q310,112')
    expect(second).toContain('Q317,105')
  })
  it('reaches every card of a month', () => {
    expect(second.endsWith('L300,320M317,260L300,260')).toBe(true)
  })
})
