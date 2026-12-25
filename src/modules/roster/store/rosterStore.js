import { create } from 'zustand'
import { rosterDb } from '../services/rosterStorage'
import { readRosterPdf, PARSER_VERSION } from '../../../utils/rosterParse'
import { syncId } from '../../../utils/rosterSync'
import { giveColors } from '../rosterUi'
import { MAX_PEOPLE, personKey, overPeople, oldMonths } from '../../../utils/rosterMonths'

// One record per person-month: importing the same person's same month again replaces it.
export const rosterId = r => `${r.airline}:${r.person?.staffNo || r.person?.name || '?'}:${r.month}`

// Settings (master, order, expiry list) carry the time of their last change so a second device can tell which copy is newer;
// `removed` = { cloud id: time }: rosters deleted here, so no device pulls them back.
const saveOrder = (s) => rosterDb.putMeta('order', { ids: s.order, masterId: s.masterId }).catch(() => {})
const saveSync = (s) => rosterDb.putMeta('sync', { at: s.settingsAt, removed: s.removed }).catch(() => {})

// A qualification's attached file is kept under this key, on this device only: it is never part of the backup.
const FILE = 'file:'
export const fileKey = id => FILE + id

export const useRosterStore = create((set, get) => ({
  ready: false,
  records: {},      // id -> { id, roster, pdf, addedAt }
  order: [],        // ids of the rosters beside the master, first = nearest the master
  masterId: null,
  expiry: [],       // [{ id, text, date }] — the user's own list, typed by hand
  files: {},        // qualification id -> true if a file is attached on this device
  settingsAt: 0,
  removed: {},
  loadError: null,

  async load() {
    try {
      const [all, order, expiry, sync, keys] = await Promise.all([rosterDb.getAll(), rosterDb.getMeta('order'), rosterDb.getMeta('expiry'), rosterDb.getMeta('sync'), rosterDb.metaKeys()])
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
      // rosters stored before colours were fixed: each keeps the one it shows now
      for (const rec of giveColors([masterId, ...kept, ...rest].filter(Boolean).map(id => records[id]))) {
        if (rec !== records[rec.id]) { records[rec.id] = rec; await rosterDb.put(rec) }
      }
      set({ ready: true, records, masterId, order: [...kept, ...rest], expiry: expiry?.list ?? [], files: Object.fromEntries(keys.filter(k => k.startsWith(FILE)).map(k => [k.slice(FILE.length), true])), settingsAt: sync?.at ?? 0, removed: sync?.removed ?? {} })
    } catch (e) {
      set({ ready: true, loadError: e.message || 'Could not open the roster storage on this device.' })
    }
  },

  /**
   * Read PDFs (on the device) and store each one. Returns one result per file:
   * { name, roster?, error?, replaced? } for the import sheet.
   * A month already stored is replaced only if `confirmReplace(roster)` answers yes; a no leaves it out of the results.
   */
  async importFiles(files, confirmReplace) {
    const results = []
    for (const file of files) {
      try {
        const pdf = await file.arrayBuffer()
        const roster = await readRosterPdf(pdf)
        if (roster.error) { results.push({ name: file.name, error: roster.error }); continue }
        const id = rosterId(roster)
        const s = get()
        const replaced = !!s.records[id]
        if (overPeople(Object.values(s.records), roster)) {
          results.push({ name: file.name, error: `The app keeps rosters for up to ${MAX_PEOPLE} people. Remove one first.` })
          continue
        }
        if (replaced && !(await confirmReplace(roster))) continue
        // later than the copy it replaces even if this device's clock is behind, so the backup takes it
        const addedAt = Math.max(Date.now(), (get().records[id]?.addedAt ?? 0) + 1)
        await get().storeRecord({ id, roster, pdf, v: PARSER_VERSION, addedAt })
        results.push({ name: file.name, roster, id, replaced })
      } catch (e) {
        results.push({ name: file.name, error: `Could not read this file (${e.message || 'unknown error'}).` })
      }
    }
    return results
  },

  /** Keep a read roster: on disk, in the state, in the strip (after the others unless it is the first one). */
  async storeRecord(record) {
    const others = { ...get().records }
    const color = record.color ?? others[record.id]?.color
    delete others[record.id]
    const rec = giveColors([...Object.values(others), { ...record, color }]).at(-1)
    await rosterDb.put(rec)
    set(st => {
      const records = { ...st.records, [rec.id]: rec }
      const masterId = st.masterId ?? rec.id
      const order = st.order.includes(rec.id) || rec.id === masterId ? st.order : [...st.order, rec.id]
      return { records, masterId, order }
    })
    saveOrder(get())
    // a thirteenth month pushes the oldest one out
    for (const id of oldMonths(Object.values(get().records), personKey(rec.roster))) await get().remove(id)
  },

  /** Another device changed the settings later than this one: take its master, order and expiry list. */
  applySettings(remote) {
    set(st => {
      const masterId = remote.masterId && st.records[remote.masterId] ? remote.masterId : st.masterId
      const wanted = (remote.order ?? []).filter(id => st.records[id] && id !== masterId)
      const order = [...wanted, ...Object.keys(st.records).filter(id => id !== masterId && !wanted.includes(id))]
      return { masterId, order, expiry: remote.expiry ?? st.expiry, settingsAt: remote.at ?? st.settingsAt, removed: remote.removed ?? st.removed }
    })
    const s = get()
    saveOrder(s); saveSync(s)
    rosterDb.putMeta('expiry', { list: s.expiry }).catch(() => {})
    // a qualification deleted on another device takes its file here with it
    for (const id of Object.keys(s.files)) if (!s.expiry.some(e => e.id === id)) s.setFile(id, null).catch(() => {})
  },

  /** Tap on a roster in the strip: it moves to the front of the others, so it is compared with the master. */
  bringToFront(id) {
    set(st => ({ order: [id, ...st.order.filter(x => x !== id)], settingsAt: Date.now() }))
    saveOrder(get()); saveSync(get())
  },

  /** A person's months (`ids`) go to the end of the others: hidden from the table, or just brought back to it. */
  sendToBack(ids) {
    set(st => ({ order: [...st.order.filter(x => !ids.includes(x)), ...ids], settingsAt: Date.now() }))
    saveOrder(get()); saveSync(get())
  },

  /** Make a roster the master ("you"); the old master takes its place beside the new one. */
  makeMaster(id) {
    set(st => {
      if (id === st.masterId) return {}
      const order = [st.masterId, ...st.order.filter(x => x !== id)].filter(Boolean)
      return { masterId: id, order, settingsAt: Date.now() }
    })
    saveOrder(get()); saveSync(get())
  },

  addExpiry(text, date, item) {
    const entry = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, text: text.trim(), date, ...(item ? { item } : {}) }
    set(st => ({ expiry: [...st.expiry, entry], settingsAt: Date.now() }))
    rosterDb.putMeta('expiry', { list: get().expiry }).catch(() => {})
    saveSync(get())
    return entry.id
  },

  updateExpiry(id, text, date, item) {
    const entry = { id, text: text.trim(), date, ...(item ? { item } : {}) }
    set(st => ({ expiry: st.expiry.map(e => (e.id === id ? entry : e)), settingsAt: Date.now() }))
    rosterDb.putMeta('expiry', { list: get().expiry }).catch(() => {})
    saveSync(get())
  },

  removeExpiry(id) {
    set(st => ({ expiry: st.expiry.filter(e => e.id !== id), settingsAt: Date.now() }))
    rosterDb.putMeta('expiry', { list: get().expiry }).catch(() => {})
    saveSync(get())
    if (get().files[id]) get().setFile(id, null).catch(() => {})
  },

  /** Attach a file ({ type, data }) to a qualification in place of the one it has, or take it off (null). Throws if the device cannot store it. */
  async setFile(id, file) {
    if (file) {
      await rosterDb.putMeta(fileKey(id), file)
      navigator.storage?.persist?.().catch(() => {}) // ask the browser not to clear the only copy when space runs low
    } else await rosterDb.removeMeta(fileKey(id))
    set(st => {
      const { [id]: _was, ...files } = st.files
      return { files: file ? { ...files, [id]: true } : files }
    })
  },

  async remove(id) {
    await rosterDb.remove(id)
    const now = Date.now()
    set(st => {
      const { [id]: _gone, ...records } = st.records
      const order = st.order.filter(x => x !== id)
      let masterId = st.masterId
      if (id === masterId) {
        // another month of the same person stays "you"; only then the next person
        const key = personKey(st.records[id].roster)
        masterId = order.find(x => personKey(records[x].roster) === key) ?? order[0] ?? null
        return { records, order: order.filter(x => x !== masterId), masterId, settingsAt: now, removed: { ...st.removed, [syncId(id)]: now } }
      }
      return { records, order, masterId, settingsAt: now, removed: { ...st.removed, [syncId(id)]: now } }
    })
    saveOrder(get()); saveSync(get())
  },
}))
