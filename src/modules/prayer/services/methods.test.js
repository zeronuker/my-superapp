import { describe, it, expect } from 'vitest'
import { METHODS, METHOD_ID, FALLBACK_METHOD_ID, resolveMethodId, methodName, autoPickIsLocal } from './methods'
import { greatCircleNm } from './flightCalc'
import { calculateLocal } from './adhanLocal'

describe('resolveMethodId', () => {
  it('maps the manual choices to their ids', () => {
    expect(resolveMethodId('jakim')).toBe(17)
    expect(resolveMethodId('mwl')).toBe(3)
    expect(Object.values(METHOD_ID).every(id => METHODS[id])).toBe(true)
  })
  it('uses what Auto resolved to, else the fallback', () => {
    expect(resolveMethodId('auto', 13)).toBe(13)
    expect(resolveMethodId('auto')).toBe(FALLBACK_METHOD_ID)
    expect(resolveMethodId('auto', 99)).toBe(FALLBACK_METHOD_ID)
  })
  it('passes a known id straight through', () => {
    expect(resolveMethodId(20)).toBe(20)
    expect(resolveMethodId(6)).toBe(FALLBACK_METHOD_ID)
  })
})

describe('METHODS table', () => {
  it('builds usable parameters for every id', () => {
    for (const id of Object.keys(METHODS)) expect(METHODS[id].params().fajrAngle).toBeGreaterThan(0)
  })
  it('carries the special cases', () => {
    expect(METHODS[22].params().ishaInterval).toBe(77)
    expect(METHODS[22].params().adjustments.maghrib).toBe(3)
    expect(METHODS[4].params().ishaInterval).toBe(90)
    expect(methodName(17)).toBe('JAKIM (Malaysia)')
  })
})

describe('authority rules (checked against what each publishes / Aladhan returns)', () => {
  const at = (lat, lng, iso, id, tz) => calculateLocal(lat, lng, new Date(iso), id, 'shafi', '24hr', tz)
  it('JAKIM is 18/18 with its safety minutes, within 1 min of e-Solat on 19 Dec 2026 (06:00 13:13 16:36 19:10 20:25)', () => {
    const p = METHODS[17].params()
    expect([p.fajrAngle, p.ishaAngle]).toEqual([18, 18])
    const t = at(3.139, 101.6869, '2026-12-19T04:00:00Z', 17, 'Asia/Kuala_Lumpur')
    const mins = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m }
    const official = { Fajr: '06:00', Dhuhr: '13:13', Asr: '16:36', Maghrib: '19:10', Isha: '20:25' }
    for (const k in official) expect(Math.abs(mins(t[k]) - mins(official[k]))).toBeLessThanOrEqual(1)
  })
  it('Diyanet and Dubai carry the minutes Aladhan adds', () => {
    expect(METHODS[13].params().adjustments).toMatchObject({ sunrise: -7, dhuhr: 5, asr: 4, maghrib: 7 })
    expect(METHODS[16].params().adjustments).toMatchObject({ dhuhr: 3, maghrib: 3 })
  })
  it('Umm Al-Qura Isha is 90 min after Maghrib, 120 in Ramadan', () => {
    const gap = (iso) => { const t = at(21.3891, 39.8579, iso, 4, 'Asia/Riyadh'); return Math.round((t.ishaDate - t.maghribDate) / 60000) }
    expect(gap('2027-01-20T09:00:00Z')).toBe(90)    // Sha'ban 1448
    expect(gap('2027-02-20T09:00:00Z')).toBe(120)   // Ramadan 1448
  })
})

describe('Auto pick is trusted only near its reference city', () => {
  const km = (a, b) => greatCircleNm(a[0], a[1], b[0], b[1]) * 1.852
  const ref = { jakarta: [-6.209, 106.846], karachi: [24.861, 67.01], indy: [39.704, -86.399], kl: [3.139, 101.687], sg: [1.352, 103.82], rabat: [33.972, -6.85] }
  it('keeps real local picks', () => {
    expect(autoPickIsLocal(20, km([-6.209, 106.846], ref.jakarta))).toBe(true)        // Jakarta
    expect(autoPickIsLocal(20, km([-7.8, 110.4], ref.jakarta))).toBe(true)            // Yogyakarta
    expect(autoPickIsLocal(1, km([23.81, 90.41], ref.karachi))).toBe(true)            // Dhaka
    expect(autoPickIsLocal(1, km([28.61, 77.21], ref.karachi))).toBe(true)            // Delhi
    expect(autoPickIsLocal(2, km([43.65, -79.38], ref.indy))).toBe(true)              // Toronto
    expect(autoPickIsLocal(2, km([19.43, -99.13], ref.indy))).toBe(true)              // Mexico City
    expect(autoPickIsLocal(11, km([1.352, 103.82], ref.sg))).toBe(true)               // Singapore
  })
  it('drops far-away picks to MWL', () => {
    expect(autoPickIsLocal(20, km([-33.87, 151.21], ref.jakarta))).toBe(false)        // Sydney
    expect(autoPickIsLocal(17, km([13.76, 100.5], ref.kl))).toBe(false)               // Bangkok
    expect(autoPickIsLocal(17, km([39.9, 116.4], ref.kl))).toBe(false)                // Beijing
    expect(autoPickIsLocal(11, km([35.68, 139.69], ref.sg))).toBe(false)              // Tokyo
    expect(autoPickIsLocal(21, km([6.52, 3.38], ref.rabat))).toBe(false)              // Lagos
  })
  it('has no reason to doubt MWL or an unknown distance', () => {
    expect(autoPickIsLocal(3, 99999)).toBe(true)
    expect(autoPickIsLocal(15, null)).toBe(true)
  })
})

describe('calculateLocal in the location zone', () => {
  const KL = [3.139, 101.6869]
  const noon = new Date(2026, 9, 22, 12)
  it('formats in the given zone', () => {
    const t = calculateLocal(...KL, noon, 17, 'shafi', '24hr', 'Asia/Kuala_Lumpur')
    // JAKIM published Subuh 05:49 that day (18°, not the old 20° = 05:39)
    expect(t.Fajr).toBe('05:49')
    expect(t.Imsak).toBe('05:39')
    expect(t.methodId).toBe(17)
    expect(t.timeZone).toBe('Asia/Kuala_Lumpur')
  })
  it('shows a different clock reading in another zone, same moment', () => {
    const kl = calculateLocal(...KL, noon, 17, 'shafi', '24hr', 'Asia/Kuala_Lumpur')
    const utc = calculateLocal(...KL, noon, 17, 'shafi', '24hr', 'UTC')
    expect(utc.Fajr).toBe('21:49')
    expect(utc.fajrDate.getTime()).toBe(kl.fajrDate.getTime())
  })
})
