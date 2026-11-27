import { describe, it, expect } from 'vitest'
import { compareActual, actualTimes, fmtDeltaMin, fmtDeltaKg, chipTone, profileScale } from './actualCompare'

// The OFP's figures as the briefing keeps them (route.flightDetails), and CVR's actuals for the same flight.
const D = {
  info: { std: '2026-11-25T17:00:00Z', sta: '2026-11-25T23:50:00Z', tripMin: 365 },
  fuel: { block: { kg: 19200 }, arrival: 5750 },
  weights: { zfw: { kg: 59900, max: 62731 }, tow: { kg: 79650, max: 82191 } },
}
const A = {
  offBlock: '2026-11-25T17:19:00Z', takeOff: '2026-11-25T17:41:00Z', landing: '2026-11-25T23:38:00Z', onBlock: '2026-11-25T23:47:00Z',
  blockMin: 388, flightMin: 357, zfw: 59702, tow: 78812, fuel: { offBlock: 19110, onBlock: 4950, burn: 14160 },
}

describe('compareActual', () => {
  const c = compareActual(D, A)
  it('times: off block against the OFP STD, on block against the OFP STA', () => {
    expect(c.offDelta).toBe(19)
    expect(c.onDelta).toBe(-3)
  })
  it('block time against STA - STD (410 min), flight time as CVR gives it', () => {
    expect(c.blockMin).toBe(388)
    expect(c.blockDelta).toBe(-22)
    expect(c.flightMin).toBe(357)
  })
  it('fuel: off-block fuel against block fuel, on-block against arrival, burn against block - arrival', () => {
    expect(c.fuel).toEqual({ blockDelta: -90, arrivalDelta: -800, planBurn: 13450, burnDelta: 710 })
  })
  it('weights: ZFW and TOW against the OFP\'s', () => {
    expect(c.zfwDelta).toBe(-198)
    expect(c.towDelta).toBe(-838)
  })
  it('the verdict is counted against the OFP STA: early, on time or delay', () => {
    expect(c.verdict).toEqual({ word: 'EARLY', min: 3 })
    expect(compareActual(D, { ...A, onBlock: '2026-11-25T23:50:00Z' }).verdict).toEqual({ word: 'ON TIME', min: 0 })
    expect(compareActual(D, { ...A, onBlock: '2026-11-26T00:09:00Z' }).verdict).toEqual({ word: 'DELAY', min: 19 })
  })
  it('works out block and flight time itself when CVR left them blank', () => {
    const k = compareActual(D, { ...A, blockMin: null, flightMin: null })
    expect(k.blockMin).toBe(388)
    expect(k.flightMin).toBe(357)
  })
  it('anything missing on either side is null, never NaN', () => {
    const k = compareActual({ info: {} }, { fuel: {} })
    expect(k).toMatchObject({ offDelta: null, onDelta: null, verdict: null, blockDelta: null, zfwDelta: null, towDelta: null })
    expect(k.fuel).toEqual({ blockDelta: null, arrivalDelta: null, planBurn: null, burnDelta: null })
    expect(compareActual(undefined, undefined).verdict).toBeNull()
  })
})

describe('actualTimes: CVR\'s own mistakes', () => {
  // A real one: on block dated the same day but earlier than off block (the date was meant to be the next day).
  const WRONG = { ...A, onBlock: '2026-11-25T01:49:00Z' }
  it('ok, none yet, or wrong', () => {
    expect(actualTimes(A)).toBe('ok')
    expect(actualTimes({ ...A, offBlock: null, takeOff: null, landing: null, onBlock: null })).toBe('none')
    expect(actualTimes(WRONG)).toBe('wrong')
    expect(actualTimes({ ...A, takeOff: null })).toBe('wrong')
    expect(actualTimes(undefined)).toBe('none')
  })
  it('wrong times give no time difference, verdict, block, flight time or profile; weights and fuel still compare', () => {
    const c = compareActual(D, WRONG)
    expect(c).toMatchObject({ times: 'wrong', offDelta: null, onDelta: null, verdict: null, blockMin: null, blockDelta: null, flightMin: null, zfwDelta: -198 })
    expect(c.fuel.burnDelta).toBe(710)
    expect(profileScale(WRONG)).toBeNull()
  })
})

describe('fmtDeltaMin / fmtDeltaKg', () => {
  it('shows the sign (a real minus) and no chip for no difference', () => {
    expect(fmtDeltaMin(19)).toBe('+0:19')
    expect(fmtDeltaMin(-3)).toBe('−0:03')
    expect(fmtDeltaMin(-75)).toBe('−1:15')
    expect(fmtDeltaMin(0)).toBeNull()
    expect(fmtDeltaMin(null)).toBeNull()
    expect(fmtDeltaKg(710)).toBe('+710')
    expect(fmtDeltaKg(-1200)).toBe('−1,200')
    expect(fmtDeltaKg(0)).toBeNull()
  })
})

describe('chipTone', () => {
  it('times, burn, ZFW and TOW: less or early is good, more or late is bad', () => {
    expect(chipTone(-3, 'more-bad')).toBe('good')
    expect(chipTone(19, 'more-bad')).toBe('bad')
  })
  it('block and arrival fuel: plus is good, minus is bad', () => {
    expect(chipTone(90, 'plain')).toBe('good')
    expect(chipTone(-800, 'plain')).toBe('bad')
  })
  it('no difference, no chip', () => {
    expect(chipTone(0, 'plain')).toBeNull()
    expect(chipTone(null, 'more-bad')).toBeNull()
  })
})

describe('profileScale', () => {
  it('puts take off and landing along the block time, in percent', () => {
    // 388 min block: take off at 22 min, landing at 379 min
    expect(profileScale(A)).toEqual({ takeOff: 5.67, landing: 97.68 })
  })
  it('works across midnight UTC', () => {
    expect(profileScale({ offBlock: '2026-11-25T23:00:00Z', takeOff: '2026-11-25T23:30:00Z', landing: '2026-11-26T01:30:00Z', onBlock: '2026-11-26T02:00:00Z' })).toEqual({ takeOff: 16.67, landing: 83.33 })
  })
  it('null when a time is missing, out of order, or the block is empty', () => {
    expect(profileScale({ ...A, takeOff: null })).toBeNull()
    expect(profileScale({ ...A, landing: '2026-11-25T17:00:00Z' })).toBeNull()
    expect(profileScale({ offBlock: A.offBlock, takeOff: A.offBlock, landing: A.offBlock, onBlock: A.offBlock })).toBeNull()
    expect(profileScale(undefined)).toBeNull()
  })
})
