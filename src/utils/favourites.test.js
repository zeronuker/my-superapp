import { describe, it, expect } from 'vitest'
import { toggleFavourite, MAX_FAVOURITES } from './favourites'

describe('toggleFavourite', () => {
  it('pins a tool at the end', () => {
    expect(toggleFavourite(['ftl'], 'notam')).toEqual({ list: ['ftl', 'notam'], full: false })
  })
  it('unpins a tool that is pinned', () => {
    expect(toggleFavourite(['ftl', 'notam'], 'ftl')).toEqual({ list: ['notam'], full: false })
  })
  it('refuses a pin past the limit and leaves the list as it was', () => {
    const six = ['a', 'b', 'c', 'd', 'e', 'f']
    expect(MAX_FAVOURITES).toBe(6)
    expect(toggleFavourite(six, 'g')).toEqual({ list: six, full: true })
  })
  it('still unpins when the list is full', () => {
    const six = ['a', 'b', 'c', 'd', 'e', 'f']
    expect(toggleFavourite(six, 'c').list).toEqual(['a', 'b', 'd', 'e', 'f'])
  })
})
