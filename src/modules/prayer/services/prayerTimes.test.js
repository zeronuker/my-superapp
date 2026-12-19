import { describe, it, expect, beforeEach, vi } from 'vitest'

const api = vi.hoisted(() => ({ fetchAladhan: vi.fn(), getJakim: vi.fn() }))
vi.mock('./aladhanAPI', () => ({ fetchAladhan: api.fetchAladhan }))
vi.mock('./jakimAPI', async (orig) => ({ ...(await orig()), getJakim: api.getJakim }))

import { getPrayerTimes } from './prayerTimes'
import { saveLocationInfo } from './cache'

const store = {}
const apiTimes = (date) => ({ Fajr: '05:00', fajrDate: new Date(date.getTime()), source: 'api', timeZone: 'Asia/Kuala_Lumpur', methodId: 3 })
const online = (v) => vi.stubGlobal('navigator', { onLine: v })

beforeEach(() => {
  for (const k in store) delete store[k]
  globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v) }, removeItem: k => { delete store[k] } }
  api.fetchAladhan.mockReset()
  api.getJakim.mockReset()
  api.getJakim.mockResolvedValue(null)
  vi.unstubAllGlobals()
})

const date = new Date('2026-11-20T04:00:00Z')
const ask = () => getPrayerTimes(3.1, 101.7, date, 'auto', 'shafi', '24hr')

describe('getPrayerTimes (locally calculated times are not kept once online)', () => {
  it('replaces a locally calculated entry with the real times when the phone is online again', async () => {
    online(false)
    const offline = await ask()
    expect(offline.source).toBe('local')
    expect(api.fetchAladhan).not.toHaveBeenCalled()

    online(true)
    api.fetchAladhan.mockImplementation(async (_la, _lo, d) => apiTimes(d))
    const back = await ask()
    expect(back.source).toBe('api')
    expect(api.fetchAladhan).toHaveBeenCalled()
  })

  it('also retries when the phone says it is online but the lookup failed earlier', async () => {
    online(true)
    api.fetchAladhan.mockRejectedValueOnce(new Error('timeout'))
    expect((await ask()).source).toBe('local')
    api.fetchAladhan.mockImplementation(async (_la, _lo, d) => apiTimes(d))
    expect((await ask()).source).toBe('api')
  })

  it('serves a real (api) entry from the cache without asking again', async () => {
    online(true)
    api.fetchAladhan.mockImplementation(async (_la, _lo, d) => apiTimes(d))
    await ask()
    await new Promise(r => setTimeout(r, 30))   // let the background pre-fetch of the next days finish
    const calls = api.fetchAladhan.mock.calls.length
    expect((await ask()).source).toBe('api')
    expect(api.fetchAladhan.mock.calls.length).toBe(calls)
  })

  it('offline, a locally calculated entry is served from the cache', async () => {
    online(false)
    await ask()
    expect((await ask()).source).toBe('local')
    expect(api.fetchAladhan).not.toHaveBeenCalled()
  })
})

const jakimRow = (d) => ({ Fajr: '06:00', fajrDate: new Date(d.getTime()), source: 'jakim', timeZone: 'Asia/Kuala_Lumpur', methodId: 17 })

describe('getPrayerTimes in Malaysia (JAKIM official, never the old 20 degree Fajr)', () => {
  it("uses JAKIM's published times and does not ask Aladhan", async () => {
    online(true)
    api.getJakim.mockImplementation(async (_la, _lo, d) => jakimRow(d))
    const t = await ask()
    expect(t.source).toBe('jakim')
    expect(t.Fajr).toBe('06:00')
    expect(api.fetchAladhan).not.toHaveBeenCalled()
    // remembered, so a later offline Hanafi lookup here uses JAKIM's rule, not the world default
    online(false)
    const hanafi = await getPrayerTimes(3.1, 101.7, date, 'auto', 'hanafi', '24hr')
    expect(hanafi.methodId).toBe(17)
  })

  it('JAKIM unavailable: recalculates Aladhan\'s method 17 answer with 18 degrees', async () => {
    online(true)
    api.fetchAladhan.mockResolvedValue({ Fajr: '05:48', fajrDate: new Date(), source: 'api', timeZone: 'Asia/Kuala_Lumpur', methodId: 17 })
    const t = await getPrayerTimes(3.139, 101.6869, new Date('2026-12-19T04:00:00Z'), 'auto', 'shafi', '24hr')
    expect(t.source).toBe('calc')
    expect(t.Fajr).toBe('05:59')   // 18 degrees + JAKIM's margin; Aladhan said 05:48
  })

  it('Hanafi skips the (Shafi) JAKIM table', async () => {
    online(true)
    api.fetchAladhan.mockImplementation(async (_la, _lo, d) => apiTimes(d))
    await getPrayerTimes(3.1, 101.7, date, 'auto', 'hanafi', '24hr')
    expect(api.getJakim).not.toHaveBeenCalled()
  })

  it('offline at a place seen before: calculates with the corrected rule', async () => {
    online(false)
    saveLocationInfo(3.139, 101.6869, { timeZone: 'Asia/Kuala_Lumpur', autoMethodId: 17 })
    const t = await getPrayerTimes(3.139, 101.6869, new Date('2026-12-19T04:00:00Z'), 'auto', 'shafi', '24hr')
    expect(t.source).toBe('local')
    expect(t.Fajr).toBe('05:59')
  })
})

describe('getPrayerTimes: Auto picks far from their reference city', () => {
  it('Sydney, told Indonesia (20 degrees) by Aladhan, gets Muslim World League', async () => {
    online(true)
    api.fetchAladhan.mockResolvedValue({ Fajr: '03:30', fajrDate: new Date(), source: 'api', timeZone: 'Australia/Sydney', methodId: 20, methodDistanceKm: 5500 })
    const t = await getPrayerTimes(-33.87, 151.21, new Date('2026-12-19T04:00:00Z'), 'auto', 'shafi', '24hr')
    expect(t.methodId).toBe(3)
    expect(t.source).toBe('calc')
  })
  it('a manual choice is never overridden by distance', async () => {
    online(true)
    api.fetchAladhan.mockResolvedValue({ Fajr: '03:30', fajrDate: new Date(), source: 'api', timeZone: 'Australia/Sydney', methodId: 3, methodDistanceKm: 99999 })
    expect((await getPrayerTimes(-33.87, 151.21, new Date('2026-12-19T04:00:00Z'), 'mwl', 'shafi', '24hr')).source).toBe('api')
  })
})
