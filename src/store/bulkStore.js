import { create } from 'zustand'
import { useCalculatorStore } from './calculatorStore'
import useDutyLogStore from '../modules/dutylog/store/dutylogStore'
import { runBulkUpdate } from '../services/bulkUpdate'
import { runInBriefing } from '../services/bulkBridge'
import { lookupActual, memoizeLookups } from '../services/actualLookup'
import { listInbox, fetchInboxOfp } from '../services/cvrInbox'
import { readOfpFile } from '../services/ofpFile'
import { ofpToFields } from '../utils/ofpParse'
import { lookupAirport } from '../data/airports'

// UPDATE ALL (temporary; see services/bulkUpdate.js and components/BulkUpdate.jsx). One run at a time. status: 'idle' | 'running' | 'done'.
const sleep = ms => new Promise(r => setTimeout(r, ms))

export const useBulkStore = create((set, get) => ({
  status: 'idle',
  progress: { i: 0, total: 0, name: '' },
  report: null,          // { updated, needsYou, stopped, done, total } or { error }
  stopRequested: false,

  start: async () => {
    if (get().status === 'running') return
    const calc = useCalculatorStore.getState()
    const syncCode = useDutyLogStore.getState().syncCode
    const saves = [...calc.briefing.saves].sort((a, b) => (a.savedAt ?? 0) - (b.savedAt ?? 0))
    if (!syncCode) { set({ status: 'done', report: { error: 'There is no sync code on this device (Settings → Cloud Sync).' } }); return }
    set({ status: 'running', stopRequested: false, report: null, progress: { i: 0, total: saves.length, name: '' } })
    const deps = {
      lookupActual: ofpNo => lookupActual(syncCode, ofpNo),
      attachActual: (id, actual) => useCalculatorStore.getState().attachActual(id, actual),
      listOfps: () => listInbox(syncCode),
      fetchOfp: id => fetchInboxOfp(syncCode, id),
      readOfp: text => readOfpFile(new Blob([text])),
      toFields: ofpToFields,
      tzOf: icao => lookupAirport(icao)?.tz ?? null,
      // Opens the briefing, lets its window run the OFP job (the map is photographed live), then closes it.
      attachWithMap: async (id, fields) => {
        useCalculatorStore.getState().openSavedBriefing(id)
        const out = await runInBriefing(id, fields)
        useCalculatorStore.getState().closeBriefing()
        await sleep(600)   // the window unmounts before the next one opens
        return out
      },
    }
    memoizeLookups(true)
    try {
      const report = await runBulkUpdate(saves, deps, { onProgress: progress => set({ progress }), shouldStop: () => get().stopRequested })
      set({ status: 'done', report })
    } catch (e) {
      useCalculatorStore.getState().closeBriefing()
      set({ status: 'done', report: { error: `It stopped: ${e.message}` } })
    } finally { memoizeLookups(false) }
  },
  stop: () => set({ stopRequested: true }),
  dismiss: () => set({ status: 'idle', report: null }),
}))
