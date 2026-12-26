import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const uid = () => (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID()
  : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

export function blankSector(aircraftId = null) {
  return {
    id: uid(),
    aircraftId,
    fltNo: '', from: '', dest: '', pax: '',
    fuelOff: '', fuelOn: '',
    offBlk: '', takeoff: '', ldg: '', onBlk: '',
    engN1: '', engAlt: '', engIas: '',
    remark: '',
  }
}

function blankAircraft() {
  return { id: uid(), reg: '', type: '', mtow: '', mlw: '', config: '', dow: '', doi: '' }
}

export function blankCrew() {
  return { id: uid(), name: '', position: '' }
}

function blankLog() {
  const now = Date.now()
  return {
    id: uid(),
    date: '',
    aircraft: [blankAircraft()],
    sectors: [blankSector()],
    notes: '',
    crew: [blankCrew(), blankCrew(), blankCrew(), blankCrew(), blankCrew(), blankCrew()],
    createdAt: now,
    updatedAt: now,
  }
}

function mapLog(logs, id, fn) {
  return logs.map(l => (l.id === id ? { ...fn(l), updatedAt: Date.now() } : l))
}

const useDutyLogStore = create(persist(
  (set, get) => ({
    logs: [],
    editingId: null,
    syncCode: null,
    lastSyncedAt: null,
    logSyncedAt: {},   // { [logId]: time } — logs sent one at a time by their own row's SYNC
    deviceId: null,
    viewCodeHistory: [],

    setEditingId: (id) => set({ editingId: id }),

    // Set when a briefing opens a log: the editor scrolls to this sector once, then clears it.
    focusSectorId: null,
    setFocusSectorId: (id) => set({ focusSectorId: id }),

    clearAll: () => set({ logs: [], editingId: null }),

    markSynced: (code) => set({ syncCode: code, lastSyncedAt: Date.now() }),
    markLogSynced: (id) => set((s) => ({ logSyncedAt: { ...s.logSyncedAt, [id]: Date.now() } })),

    // Used by the Saved Briefings import: the code is shared with the briefings.
    setSyncCode: (code) => set({ syncCode: code }),

    addViewCode: (code) =>
      set((s) => ({ viewCodeHistory: [code, ...s.viewCodeHistory.filter(c => c !== code)].slice(0, 5) })),

    removeViewCode: (code) =>
      set((s) => ({ viewCodeHistory: s.viewCodeHistory.filter(c => c !== code) })),

    replaceLogs: (logs) => set({ logs }),

    // Lazily generates and persists a per-device id, used to claim/verify
    // ownership of a sync code without any account system.
    ensureDeviceId: () => {
      const existing = get().deviceId
      if (existing) return existing
      const id = uid()
      set({ deviceId: id })
      return id
    },

    createLog: () => {
      const log = blankLog()
      set((s) => ({ logs: [log, ...s.logs] }))
      return log.id
    },

    updateLog: (id, patch) =>
      set((s) => ({ logs: mapLog(s.logs, id, (l) => ({ ...l, ...patch })) })),

    deleteLog: (id) => {
      set((s) => ({ logs: s.logs.filter(l => l.id !== id) }))
      get().queueCloudDelete('log', id)
    },

    // Deleted here but maybe still in the cloud: [{ kind: 'log' | 'briefing', id, code }] (services/cloudDelete.js).
    pendingDeletes: [],
    queueCloudDelete: (kind, id) =>
      set((s) => (s.syncCode ? { pendingDeletes: [...s.pendingDeletes, { kind, id, code: s.syncCode }] } : {})),
    dropCloudDelete: ({ kind, id }) =>
      set((s) => ({ pendingDeletes: s.pendingDeletes.filter(d => d.kind !== kind || d.id !== id) })),

    // ── Aircraft ──────────────────────────────────────────────────────────
    addAircraft: (id) =>
      set((s) => ({ logs: mapLog(s.logs, id, (l) => ({
        ...l,
        aircraft: l.aircraft.length < 2 ? [...l.aircraft, blankAircraft()] : l.aircraft,
      })) })),

    removeAircraft: (id, aid) =>
      set((s) => ({ logs: mapLog(s.logs, id, (l) => (l.aircraft.length > 1 ? {
        ...l,
        aircraft: l.aircraft.filter(a => a.id !== aid),
        sectors: l.sectors.map(x => (x.aircraftId === aid ? { ...x, aircraftId: null } : x)),
      } : l)) })),

    updateAircraft: (id, aid, patch) =>
      set((s) => ({ logs: mapLog(s.logs, id, (l) => ({
        ...l,
        aircraft: l.aircraft.map(a => (a.id === aid ? { ...a, ...patch } : a)),
      })) })),

    // ── Sectors ───────────────────────────────────────────────────────────
    addSector: (id) =>
      set((s) => ({ logs: mapLog(s.logs, id, (l) => (l.sectors.length < 8 ? {
        ...l,
        sectors: [...l.sectors, blankSector(l.sectors[l.sectors.length - 1]?.aircraftId ?? l.aircraft[0]?.id ?? null)],
      } : l)) })),

    removeSector: (id, sid) =>
      set((s) => ({ logs: mapLog(s.logs, id, (l) => ({
        ...l,
        sectors: l.sectors.length > 1 ? l.sectors.filter(x => x.id !== sid) : l.sectors,
      })) })),

    updateSector: (id, sid, patch) =>
      set((s) => ({ logs: mapLog(s.logs, id, (l) => ({
        ...l,
        sectors: l.sectors.map(x => (x.id === sid ? { ...x, ...patch } : x)),
      })) })),

    // ── Crew ──────────────────────────────────────────────────────────────
    addCrew: (id) =>
      set((s) => ({ logs: mapLog(s.logs, id, (l) => ({ ...l, crew: [...l.crew, blankCrew()] })) })),

    // Replaces this duty's crew with the filled-in rows of another duty's (new ids, so the two stay independent).
    copyCrew: (id, fromId) =>
      set((s) => {
        const from = s.logs.find((l) => l.id === fromId)
        if (!from) return s
        const crew = from.crew.filter((c) => c.name.trim() || c.position.trim()).map((c) => ({ ...c, id: uid() }))
        return { logs: mapLog(s.logs, id, (l) => ({ ...l, crew })) }
      }),

    updateCrew: (id, cid, patch) =>
      set((s) => ({ logs: mapLog(s.logs, id, (l) => ({
        ...l,
        crew: l.crew.map((c) => (c.id === cid ? { ...c, ...patch } : c)),
      })) })),

    removeCrew: (id, cid) =>
      set((s) => ({ logs: mapLog(s.logs, id, (l) => ({ ...l, crew: l.crew.filter((c) => c.id !== cid) })) })),
  }),
  {
    name: 'dutylog-module-store',
    version: 3,
    migrate: (state, version) => {
      let s = state
      if (version < 3) {
        s = { ...s, viewCodeHistory: s.viewCodeHistory ?? [] }
      }
      if (version === 0) {
        s = {
          ...s,
          logs: (s.logs ?? []).map(log => ({
            ...log,
            crew: (log.crew ?? []).map(c => (c.id ? c : { ...c, id: uid() })),
          })),
        }
      }
      if (version < 2) {
        s = {
          ...s,
          logs: (s.logs ?? []).map(log => {
            if (log.aircraft) return log
            const { reg, type, mtow, mlw, config, dow, doi, ...rest } = log
            return {
              ...rest,
              aircraft: [{ id: uid(), reg: reg||'', type: type||'', mtow: mtow||'', mlw: mlw||'', config: config||'', dow: dow||'', doi: doi||'' }],
            }
          }),
        }
      }
      return s
    },
  }
))

export default useDutyLogStore
