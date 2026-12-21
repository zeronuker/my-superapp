import { describe, it, expect } from 'vitest'
import { thumbBox, scrollForOffset } from './scrollThumb.js'

describe('scrollThumb', () => {
  it('has no thumb when everything fits', () => {
    expect(thumbBox({ client: 500, scrollH: 500, scrollTop: 0, track: 480 })).toBeNull()
  })
  it('sizes the thumb by the visible share, with a minimum', () => {
    expect(thumbBox({ client: 500, scrollH: 1000, scrollTop: 0, track: 400 })).toEqual({ size: 200, offset: 0 })
    expect(thumbBox({ client: 100, scrollH: 10000, scrollTop: 0, track: 400 }).size).toBe(28)
  })
  it('puts the thumb at the end of the track at the end of the scroll', () => {
    const t = thumbBox({ client: 500, scrollH: 1000, scrollTop: 500, track: 400 })
    expect(t.offset + t.size).toBe(400)
  })
  it('maps a thumb position back to a scroll position and clamps', () => {
    const base = { client: 500, scrollH: 1000, track: 400, size: 200 }
    expect(scrollForOffset({ ...base, offset: 100 })).toBe(250)
    expect(scrollForOffset({ ...base, offset: 9999 })).toBe(500)
    expect(scrollForOffset({ ...base, offset: -5 })).toBe(0)
  })
})
