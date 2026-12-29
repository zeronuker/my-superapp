import { describe, it, expect } from 'vitest'
import { clearOnFreshStart } from './freshStart'

const storage = (init = {}) => {
  const data = { ...init }
  return { data, getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = v }, removeItem: k => { delete data[k] } }
}
const prayer = JSON.stringify({ state: { settings: { madhab: 'hanafi' }, flightInputs: { dep: 'KUL' } }, version: 1 })
const kept = () => storage({ 'cb-metar-cache': '{}', 'cb-gatefinder-state': '{}', 'cb-settings': '{}', 'prayer-module-store': prayer })

describe('clearOnFreshStart', () => {
  it('empties the lookup tools and keeps settings', () => {
    const local = kept()
    clearOnFreshStart(storage(), local)
    expect(Object.keys(local.data)).toEqual(['cb-settings', 'prayer-module-store'])
    expect(JSON.parse(local.data['prayer-module-store']).state).toEqual({ settings: { madhab: 'hanafi' } })
  })

  it('clears nothing on a reload of the running app', () => {
    const local = kept()
    clearOnFreshStart(storage({ 'cb-running': '1' }), local)
    expect(local.data['cb-metar-cache']).toBe('{}')
  })
})
