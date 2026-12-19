import { describe, it, expect, beforeEach, vi } from 'vitest'
import { isoDay, parseTable, buildTimes, inMalaysia, useJakim, getJakim, jakimFromTable } from './jakimAPI'

// Real e-Solat answer for WLY01, 18 and 19 Dec 2026
const SAMPLE = { prayerTime: [
  { hijri: '1448-07-08', date: '18-Dis-2026', day: 'Friday', imsak: '05:49:00', fajr: '05:59:00', syuruk: '07:11:00', dhuha: '07:36:00', dhuhr: '13:12:00', asr: '16:35:00', maghrib: '19:10:00', isha: '20:24:00' },
  { hijri: '1448-07-09', date: '19-Dis-2026', day: 'Saturday', imsak: '05:50:00', fajr: '06:00:00', syuruk: '07:11:00', dhuha: '07:36:00', dhuhr: '13:13:00', asr: '16:36:00', maghrib: '19:10:00', isha: '20:25:00' },
] }

const store = {}
const fetchMock = vi.fn()
const online = (v) => vi.stubGlobal('navigator', { onLine: v })
const reply = (body, ok = true, status = 200) => ({ ok, status, json: async () => body })

beforeEach(() => {
  for (const k in store) delete store[k]
  globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v) }, removeItem: k => { delete store[k] } }
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.stubGlobal('fetch', fetchMock)
})

describe('parsing', () => {
  it('reads the Malay month names', () => {
    expect(isoDay('19-Dis-2026')).toBe('2026-12-19')
    expect(isoDay('05-Mei-2026')).toBe('2026-05-05')
    expect(isoDay('01-Ogos-2026')).toBe('2026-08-01')   // e-Solat's year table spells August "Ogos"
    expect(isoDay('01-Mac-2026')).toBe('2026-03-01')
    expect(() => isoDay('01-Xyz-2026')).toThrow()
  })
  it('skips a row it cannot read instead of dropping the year', () => {
    const days = parseTable({ prayerTime: [{ date: '01-Xyz-2026' }, ...SAMPLE.prayerTime] })
    expect(Object.keys(days)).toEqual(['2026-12-18', '2026-12-19'])
  })
  it('keeps HH:MM of each prayer by day', () => {
    const days = parseTable(SAMPLE)
    expect(days['2026-12-19']).toEqual({ imsak: '05:50', fajr: '06:00', syuruk: '07:11', dhuhr: '13:13', asr: '16:36', maghrib: '19:10', isha: '20:25' })
  })
  it('builds the times shape with the clock in Malaysia', () => {
    const t = buildTimes(parseTable(SAMPLE)['2026-12-19'], '2026-12-19', 'WLY01', '24hr')
    expect([t.Fajr, t.Dhuhr, t.Isha, t.Imsak, t.Sunrise]).toEqual(['06:00', '13:13', '20:25', '05:50', '07:11'])
    expect(t.fajrDate.toISOString()).toBe('2026-12-18T22:00:00.000Z')   // 06:00 +08:00
    expect(t).toMatchObject({ source: 'jakim', methodId: 17, timeZone: 'Asia/Kuala_Lumpur' })
    expect(buildTimes(parseTable(SAMPLE)['2026-12-19'], '2026-12-19', 'WLY01', '12hr').Dhuhr).toBe('1:13 PM')
  })
})

describe('who gets the official table', () => {
  it('only Malaysia, Auto or JAKIM, Shafi', () => {
    expect(inMalaysia(3.139, 101.6869)).toBe(true)
    expect(inMalaysia(51.5, -0.12)).toBe(false)
    expect(useJakim(3.1, 101.7, 'auto', 'shafi')).toBe(true)
    expect(useJakim(3.1, 101.7, 'jakim', 'shafi')).toBe(true)
    expect(useJakim(3.1, 101.7, 'mwl', 'shafi')).toBe(false)
    expect(useJakim(3.1, 101.7, 'auto', 'hanafi')).toBe(false)
    expect(useJakim(51.5, -0.12, 'auto', 'shafi')).toBe(false)
  })
})

describe('getJakim', () => {
  const when = new Date('2026-12-19T04:00:00Z')
  const urls = () => fetchMock.mock.calls.map(c => c[0])

  it('finds the zone, downloads the year once, then works offline', async () => {
    online(true)
    fetchMock.mockImplementation(async (u) => u.includes('waktusolat') ? reply({ zone: 'WLY01' }) : reply(SAMPLE))
    const t = await getJakim(3.139, 101.6869, when, '24hr')
    expect(t.Fajr).toBe('06:00')
    expect(urls()).toHaveLength(2)

    online(false)
    fetchMock.mockClear()
    expect((await getJakim(3.139, 101.6869, when, '24hr')).Fajr).toBe('06:00')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('a place with no zone is remembered and not asked again', async () => {
    online(true)
    fetchMock.mockResolvedValue(reply({ error: 'No zone found for the given coordinates.' }, false, 500))
    expect(await getJakim(1.35, 103.82, when, '24hr')).toBeNull()
    fetchMock.mockClear()
    expect(await getJakim(1.35, 103.82, when, '24hr')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('a network failure gives null and is retried next time', async () => {
    online(true)
    fetchMock.mockRejectedValue(new Error('offline'))
    expect(await getJakim(3.139, 101.6869, when, '24hr')).toBeNull()
    fetchMock.mockImplementation(async (u) => u.includes('waktusolat') ? reply({ zone: 'WLY01' }) : reply(SAMPLE))
    expect((await getJakim(3.139, 101.6869, when, '24hr')).Fajr).toBe('06:00')
  })

  it('offline with nothing saved gives null; a day missing from the table gives null', async () => {
    online(false)
    expect(await getJakim(3.139, 101.6869, when, '24hr')).toBeNull()
    online(true)
    fetchMock.mockImplementation(async (u) => u.includes('waktusolat') ? reply({ zone: 'WLY01' }) : reply(SAMPLE))
    await getJakim(3.139, 101.6869, when, '24hr')
    expect(jakimFromTable(3.139, 101.6869, new Date('2027-01-05T04:00:00Z'), '24hr')).toBeNull()
  })
})
