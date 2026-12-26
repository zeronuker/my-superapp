import { describe, it, expect } from 'vitest'
import { dutyMap, monthMap } from './rosterMap.js'

describe('monthMap', () => {
  const NOW = Date.parse('2026-12-15T00:00:00Z')
  const leg = (pair, day, dh) => ({ from: pair.slice(0, 3), to: pair.slice(4), arr: `2026-12-${day}T04:00:00Z`, dh })
  const roster = (...sectors) => ({ period: { from: '2026-12-01', to: '2026-12-31' }, month: '2026-12', duties: sectors.map(s => ({ kind: 'flight', date: s.arr.slice(0, 10), sectors: [s] })) })
  const summary = m => m.lines.map(l => `${l.points[0].code}-${l.points[1].code} ${l.done ? 'done' : 'togo'}${l.dh ? ' dh' : ''}`)

  it('draws one line a pair, both ways: done once any leg has landed, grey only if never operated', () => {
    const m = monthMap(roster(leg('KUL-PEN', '02'), leg('PEN-KUL', '20'), leg('KUL-BKI', '21', true), leg('KUL-CGK', '03', true), leg('CGK-KUL', '22')), NOW)
    expect(summary(m)).toEqual(['KUL-PEN done', 'KUL-BKI togo dh', 'KUL-CGK done'])
    expect(m.markers.map(x => x.icao)).toEqual(['KUL', 'PEN', 'BKI', 'CGK'])
  })
  it('leaves out an airport it does not know, and has no map with nothing to draw', () => {
    expect(summary(monthMap(roster(leg('KUL-QQ1', '02'), leg('KUL-PEN', '02')), NOW))).toEqual(['KUL-PEN done'])
    expect(monthMap(roster(), NOW)).toBeNull()
  })
})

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
