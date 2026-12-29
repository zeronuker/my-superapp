// A fresh start (the app opened after being closed) empties what the lookup tools were left holding. A reload
// keeps the session, so it clears nothing. Settings, favourites, rosters, saved briefings and duty logs stay.
// Imported by main.jsx before the stores, which read these keys as they load.
import { METAR_CACHE_KEY, NOTAM_CACHE_KEY, SIGMET_CACHE_KEY, BRIEFING_SETUP_CACHE_KEY } from './utils/moduleCacheKeys'

const RUNNING = 'cb-running'
const KEYS = [METAR_CACHE_KEY, NOTAM_CACHE_KEY, SIGMET_CACHE_KEY, BRIEFING_SETUP_CACHE_KEY, 'cb-gatefinder-state']
const PRAYER = 'prayer-module-store' // holds the prayer settings too: only the Flight page's inputs go

export function clearOnFreshStart(session, local) {
  if (session.getItem(RUNNING)) return
  session.setItem(RUNNING, '1')
  KEYS.forEach(key => local.removeItem(key))
  const prayer = JSON.parse(local.getItem(PRAYER))
  if (!prayer?.state?.flightInputs) return
  delete prayer.state.flightInputs
  local.setItem(PRAYER, JSON.stringify(prayer))
}

try { clearOnFreshStart(window.sessionStorage, window.localStorage) } catch (_) { /* storage blocked: nothing was kept */ }
