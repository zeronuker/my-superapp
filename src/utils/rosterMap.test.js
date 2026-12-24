import { describe, it, expect } from 'vitest'
import { dutyMap } from './rosterMap.js'

const duty = (...legs) => ({ sectors: legs.map(l => ({ from: l.slice(0, 3), to: l.slice(4) })) })

describe('dutyMap', () => {
  it('draws each airport once, the line through all of them and a number a leg', () => {
    const m = dutyMap(duty('KUL-CGK', 'CGK-KUL'))
    expect(m.markers.map(x => x.icao)).toEqual(['KUL', 'CGK'])
    expect(m.routeLine.points.map(p => p.code)).toEqual(['KUL', 'CGK', 'KUL'])
    expect(m.legs.map(l => l.text)).toEqual(['1', '2'])
    expect(m.legs[0].lat).not.toBeCloseTo(m.legs[1].lat, 1) // out and back: the numbers sit apart
  })
  it('joins the numbers of a leg flown twice', () => {
    expect(dutyMap(duty('KUL-PEN', 'PEN-KUL', 'KUL-PEN')).legs.map(l => l.text)).toEqual(['1,3', '2'])
  })
  it('has no map for no sectors or an unknown airport', () => {
    expect(dutyMap({ sectors: [] })).toBeNull()
    expect(dutyMap(duty('KUL-QQ1'))).toBeNull()
  })
})
