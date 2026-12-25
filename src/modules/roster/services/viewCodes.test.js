import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lastCode, saveCodes, saveLastCode } from './viewCodes.js'

describe('lastCode', () => {
  beforeEach(() => {
    const kept = {}
    vi.stubGlobal('localStorage', { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v } })
  })
  it('is null with no code remembered', () => {
    expect(lastCode()).toBe(null)
    saveLastCode('A')
    expect(lastCode()).toBe(null)
  })
  it('is the code opened last, or the newest when that is unknown or forgotten', () => {
    saveCodes([{ code: 'A' }, { code: 'B' }, { code: 'C' }])
    expect(lastCode()).toBe('C')
    saveLastCode('A')
    expect(lastCode()).toBe('A')
    saveCodes([{ code: 'B' }, { code: 'C' }])
    expect(lastCode()).toBe('C')
  })
})
