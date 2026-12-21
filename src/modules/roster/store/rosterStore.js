import { create } from 'zustand'
import { rosterDb } from '../services/rosterStorage'
import { readRosterPdf, PARSER_VERSION } from '../../../utils/rosterParse'

export const MAX_ROSTERS = 10

// One record per person-month: importing the same person's same month again replaces it.
export const rosterId = r => `${r.airline}:${r.person?.staffNo || r.person?.name || '?'}:${r.month}`

const saveOrder = (s) => rosterDb.putMeta('order', { ids: s.order, masterId: s.masterId }).catch(() => {})

export const useRosterStore = create((set, get) => ({
  ready: false,
  records: {},      // id -> { id, roster, pdf, addedAt }
  order: [],        // ids of the rosters beside the master, first = nearest the master
  masterId: null,
  expiry: [],       // [{ id, text, date }] — the user's own list, typed by hand
  loadError: null,

  async load() {
    try {
      const [all, order, expiry] = await Promise.all([rosterDb.getAll(), rosterDb.getMeta('order'), rosterDb.getMeta('expiry')])
      // a parser fix since this roster was stored: read its saved PDF again
      const fresh = await Promise.all(all.map(async rec => {
        if (rec.v === PARSER_VERSION || !rec.pdf) return rec
        try {
          const roster = await readRosterPdf(rec.pdf)
          if (roster.error) return rec
          const next = { ...rec, roster, v: PARSER_VERSION }
          await rosterDb.put(next)
          return next
        } catch (_) { return rec }
      }))
      const records = Object.fromEntries(fresh.map(r => [r.id, r]))
      const ids = Object.keys(records)
      const masterId = order?.masterId && records[order.masterId] ? order.masterId : (ids[0] ?? null)
      const kept = (order?.ids ?? []).filter(id => records[id] && id !== masterId)
      const rest = ids.filter(id => id !== masterId && !kept.includes(id))
      set({ ready: true, records, masterId, order: [...kept, ...rest], expiry: expiry?.list ?? [] })
    } catch (e) {
      set({ ready: true, loadError: e.message || 'Could not open the roster storage on this device.' })
    }
  },

  /**
   * Read PDFs (on the device) and store each one. Returns one result per file:
   * { name, roster?, error?, replaced? } for the import sheet.
   */
  async importFiles(files) {
    const results = []
    for (const file of files) {
      try {
        const pdf = await file.arrayBuffer()
        const roster = await readRosterPdf(pdf)
        if (roster.error) { results.push({ name: file.name, error: roster.error }); continue }
        const id = rosterId(roster)
        const s = get()
        const replaced = !!s.records[id]
        if (!replaced && Object.keys(s.records).length >= MAX_ROSTERS) {
          results.push({ name: file.name, error: `The app keeps up to ${MAX_ROSTERS} rosters. Remove one first.` })
          continue
        }
        const rec = { id, roster, pdf, v: PARSER_VERSION, addedAt: Date.now() }
        await rosterDb.put(rec)
        set(st => {
          const records = { ...st.records, [id]: rec }
          const masterId = st.masterId ?? id
          const order = st.order.includes(id) || id === masterId ? st.order : [...st.order, id]
          return { records, masterId, order }
        })
        saveOrder(get())
        results.push({ name: file.name, roster, id, replaced })
      } catch (e) {
        results.push({ name: file.name, error: `Could not read this file (${e.message || 'unknown error'}).` })
      }
    }
    return results
  },

  /** Tap on a roster in the strip: it moves to the front of the others, so it is compared with the master. */
  bringToFront(id) {
    set(st => ({ order: [id, ...st.order.filter(x => x !== id)] }))
    saveOrder(get())
  },

  /** Make a roster the master ("you"); the old master takes its place beside the new one. */
  makeMaster(id) {
    set(st => {
      if (id === st.masterId) return {}
      const order = [st.masterId, ...st.order.filter(x => x !== id)].filter(Boolean)
      return { masterId: id, order }
    })
    saveOrder(get())
  },

  addExpiry(text, date) {
    const entry = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, text: text.trim(), date }
    set(st => ({ expiry: [...st.expiry, entry] }))
    rosterDb.putMeta('expiry', { list: get().expiry }).catch(() => {})
  },

  removeExpiry(id) {
    set(st => ({ expiry: st.expiry.filter(e => e.id !== id) }))
    rosterDb.putMeta('expiry', { list: get().expiry }).catch(() => {})
  },

  async remove(id) {
    await rosterDb.remove(id)
    set(st => {
      const { [id]: _gone, ...records } = st.records
      const order = st.order.filter(x => x !== id)
      let masterId = st.masterId
      if (id === masterId) masterId = order.shift() ?? null
      return { records, order, masterId }
    })
    saveOrder(get())
  },
}))
