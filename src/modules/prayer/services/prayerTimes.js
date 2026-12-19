import { fetchAladhan }   from './aladhanAPI'
import { calculateLocal }  from './adhanLocal'
import { resolveMethodId, autoPickIsLocal, FALLBACK_METHOD_ID } from './methods'
import { getCached, saveCache, getLocationInfo, saveLocationInfo } from './cache'
import { getJakim, useJakim } from './jakimAPI'

// Aladhan's method 17 (JAKIM) still uses Fajr 20°; JAKIM has used 18° since 2020. Never show its
// numbers: calculate with our corrected rule, keeping the zone Aladhan reported.
const WRONG_ALADHAN_IDS = new Set([17])
// Auto also picks by nearest reference city, so a far-away pick is replaced by the world default.
function trustApi(times, method, lat, lng, date, madhab, timeFormat) {
  const far = method === 'auto' && !autoPickIsLocal(times.methodId, times.methodDistanceKm)
  if (!far && !WRONG_ALADHAN_IDS.has(times.methodId)) return times
  const id = far ? FALLBACK_METHOD_ID : times.methodId
  return { ...calculateLocal(lat, lng, date, id, madhab, timeFormat, times.timeZone), source: 'calc' }
}

// Remember what the API told us about the place (see cache.js getLocationInfo).
function rememberLocation(lat, lng, method, times) {
  saveLocationInfo(lat, lng, {
    timeZone: times.timeZone,
    ...(method === 'auto' && { autoMethodId: times.methodId }),
  })
}

/**
 * Main orchestrator:
 *   1. Return cached times if available
 *   2. If online → try Aladhan API
 *   3. Fallback → calculate locally with adhan.js
 *   4. Pre-fetch next 6 days in the background when online
 * `method` is the Settings value; 'auto' lets Aladhan pick the local authority's.
 */
export async function getPrayerTimes(lat, lng, date, method, madhab, timeFormat) {
  // 1. Cache first. A locally calculated entry (made offline, or when the lookup failed) is only a
  // stand-in: while online, ask for the real times instead of serving it for the rest of the day.
  const cached = getCached(lat, lng, date, method, madhab, timeFormat)
  // The same holds in Malaysia for a calculated entry made while JAKIM's table could not be had.
  const stopgap = cached && (cached.source === 'local' || (cached.source === 'calc' && useJakim(lat, lng, method, madhab)))
  if (cached && !(stopgap && navigator.onLine)) return cached

  // 2a. Malaysia: JAKIM's published table (saved on the device, so exact offline too)
  if (useJakim(lat, lng, method, madhab)) {
    const official = await getJakim(lat, lng, date, timeFormat)
    if (official) {
      saveCache(lat, lng, date, method, madhab, timeFormat, official)
      rememberLocation(lat, lng, method, official)   // so offline Hanafi / table-less days use JAKIM's rule too
      return official
    }
  }

  // 2b. API (with fallback)
  if (navigator.onLine) {
    try {
      const times = trustApi(await fetchAladhan(lat, lng, date, method, madhab, timeFormat), method, lat, lng, date, madhab, timeFormat)
      saveCache(lat, lng, date, method, madhab, timeFormat, times)
      rememberLocation(lat, lng, method, times)
      // Fire-and-forget: pre-fetch next 6 days
      prefetchWindow(lat, lng, date, method, madhab, timeFormat)
      return times
    } catch {
      /* fall through to local calculation */
    }
  }

  // 3. Local calculation, with the zone and Auto's method from the last online lookup
  const known = getLocationInfo(lat, lng)
  const times = calculateLocal(lat, lng, date, resolveMethodId(method, known.autoMethodId), madhab, timeFormat, known.timeZone)
  saveCache(lat, lng, date, method, madhab, timeFormat, times)
  return times
}

async function prefetchWindow(lat, lng, baseDate, method, madhab, timeFormat) {
  for (let i = 1; i <= 6; i++) {
    const d = new Date(baseDate)
    d.setDate(d.getDate() + i)
    if (!getCached(lat, lng, d, method, madhab, timeFormat)) {
      try {
        const times = trustApi(await fetchAladhan(lat, lng, d, method, madhab, timeFormat), method, lat, lng, d, madhab, timeFormat)
        saveCache(lat, lng, d, method, madhab, timeFormat, times)
      } catch { /* best effort */ }
    }
  }
}
