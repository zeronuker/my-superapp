// The sync codes remembered on this device (localStorage) and the one opened last. Light on purpose: App.jsx loads it at start.
const KEY = 'cp_roster_view_codes'
const LAST_KEY = 'cp_roster_view_last'
const read = key => { try { return JSON.parse(localStorage.getItem(key)) } catch (_) { return null } }
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)) } catch (_) { /* private mode: for this visit only */ } }

export const loadCodes = () => read(KEY) || []
export const saveCodes = list => write(KEY, list)
export const saveLastCode = code => write(LAST_KEY, code)

/** The code a device with no roster of its own opens on: the one opened last, else the newest, else null. */
export function lastCode() {
  const codes = loadCodes().map(c => c.code)
  const last = read(LAST_KEY)
  return codes.includes(last) ? last : codes.at(-1) ?? null
}

/** At app start: gets that code's rosters ready, so the Roster tool opens on them. */
export async function preloadView() {
  const code = lastCode()
  if (!code) return
  const { loadMasterRoster } = await import('./masterRoster')
  if (await loadMasterRoster()) return
  const { fetchView, savedView } = await import('./rosterViewCloud')
  await savedView(code)
  if (navigator.onLine) await fetchView(code)
}
