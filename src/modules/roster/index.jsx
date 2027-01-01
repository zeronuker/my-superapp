import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ModuleHeader } from '../../components/ModuleChrome'
import ModeStrip from '../../components/ModeStrip'
import ConfirmDeleteModal from '../../components/ConfirmDeleteModal'
import Collapse from '../../components/Collapse'
import { useRosterStore } from './store/rosterStore'
import { personKey, recordsOf, mergeMonths, defaultMonth, monthWindow, windowDates } from '../../utils/rosterMonths'
import { syncRosters } from './services/rosterCloud'
import { baseTzOf, compareCount, narrowColumns, smallColumns, firstName, covers } from '../../utils/rosterCompare'
import { ALL_ON, hideColumn, showColumn, frontColumn, forgetColumn, hiddenOf, columnsOf } from '../../utils/rosterColumns'
import { msToLocal } from '../../utils/rosterTime'
import { buildIcs, icsName } from '../../utils/rosterIcs'
import useDutyLogStore from '../dutylog/store/dutylogStore'
import { useCalculatorStore } from '../../store/calculatorStore'
import { animDurationMs } from '../../useTransitionAnim'
import PageSwitch from '../../components/PageSwitch'
import TabLoading from '../../components/TabLoading'
import { personColor, monthLabel, stamp } from './rosterUi'
import { useOnlineStatus } from '../../utils/useOnlineStatus'
import CrewList, { PhoneCard, CrewMenu, crewMenu } from './components/CrewList'
import MonthTable from './components/MonthTable'
import DutyDetail from './components/DutyDetail'
import ImportSheet from './components/ImportSheet'
import StatsTab from './components/StatsTab'
import MonthPicker from './components/MonthPicker'
import ExpiryTab from './components/ExpiryTab'
import { qualName } from '../../utils/expiryItems'
import { CodeRow, ViewChip } from './components/RosterCodes'
import CodeWindow, { CodeEntry } from '../../components/CodeWindow'
import { Fade } from './components/ui'
import ScanViewfinderLoader from '../dutylog/components/ScanViewfinderLoader'
import { CODE_RE } from '../dutylog/services/sync'
import { fetchView, cachedView, savedView, forgetView } from './services/rosterViewCloud'
import { loadCodes, saveCodes, lastCode, saveLastCode } from './services/viewCodes'
import { rememberCode, colorCodes, chipName, sameView } from '../../utils/rosterView'

const mono = 'var(--cb-font-mono)'
const body = 'var(--cb-font-body)'
const ROOT = { fontFamily: mono, letterSpacing: '0.04em' }
const TABS = [{ id: 'roster', label: 'ROSTER' }, { id: 'stats', label: 'STATISTICS' }, { id: 'expiry', label: 'QUALIFICATIONS' }]
const HIDDEN_KEY = 'cp_roster_crew_hidden'
const COLUMNS_KEY = 'cp_roster_columns' // { 'own' or a sync code: which columns are hidden or kept (rosterColumns.js) }, this device only
const DOCK_PX = 38 // the strip at the table's right for hidden avatars
const LIST_PX = 344 // the crew list beside the month, with its gap
const RAIL_PX = 24 // the handle left there while the crew list is hidden
const STATS_TWO_PX = 640 // Statistics puts the calendar beside the cards from this width

// The module's own width in app px; null until it has been measured (before the first paint).
function useWidth(ref) {
  const [w, setW] = useState(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    setW(el.clientWidth)
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return w
}

function useMedia(query) {
  const [on, setOn] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const m = window.matchMedia(query)
    const change = () => setOn(m.matches)
    change()
    m.addEventListener('change', change)
    return () => m.removeEventListener('change', change)
  }, [query])
  return on
}

const ICON_BTN = { width: 36, height: 36, minWidth: 0, padding: 0, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }
const ADD_ICON = 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M12 11.5v6M9 14.5h6'
const Icon = ({ d }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>

// The empty-state calendar, stroked with the brand gradient.
function EmptyIcon() {
  return (
    <svg width="44" height="44" viewBox="0 0 24 24" fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block', margin: '0 auto' }}>
      <defs><linearGradient id="cp-roster-empty" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--cb-mint)" /><stop offset="0.55" stopColor="var(--cb-blue)" /><stop offset="1" stopColor="var(--cb-violet)" /></linearGradient></defs>
      <g stroke="url(#cp-roster-empty)"><rect x="3" y="4.5" width="18" height="16" rx="1.5" /><path d="M3 9.5h18M8 2.5v4M16 2.5v4M7.5 13.5h3M13.5 13.5h3M7.5 17h3" /></g>
    </svg>
  )
}

function useNow(ms = 15000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t) }, [ms])
  return now
}

export default function RosterModule() {
  const { ready, records, order, masterId, loadError, load, importFiles, bringToFront, sendToBack, makeMaster, remove, expiry, addExpiry, updateExpiry, removeExpiry, files, setFile } = useRosterStore()
  const [tab, setTab] = useState('roster')
  const span = useCalculatorStore(s => s.settings.rosterMonths)
  const [results, setResults] = useState(null)
  const [detail, setDetail] = useState(null)
  const [removing, setRemoving] = useState(null)
  const [removingExp, setRemovingExp] = useState(null) // the qualification waiting for a yes
  const [busy, setBusy] = useState(false)
  const [replacing, setReplacing] = useState(null) // { open, title, name, answer }: an import waiting for a yes to replace
  const [leavingId, setLeavingId] = useState(null)
  const [leavingExp, setLeavingExp] = useState(null)
  const fileRef = useRef(null)
  const [titleSlot, setTitleSlot] = useState(null) // where the Qualifications tab puts its add button and year
  const rootRef = useRef(null)
  const width = useWidth(rootRef)
  const nowMs = useNow()
  const landscape = useMedia('(orientation: landscape) and (min-height: 501px)')
  const lowLandscape = useMedia('(orientation: landscape) and (max-height: 500px)')
  const [leavingCols, setLeavingCols] = useState([]) // columns fading out before the table is rearranged
  const [hiding, setHiding] = useState(null) // the one of them whose avatar stays, to move to the right
  const [columns, setColumns] = useState(() => { try { return JSON.parse(localStorage.getItem(COLUMNS_KEY)) ?? {} } catch (_) { return {} } })
  const storeColumns = change => setColumns(all => {
    const next = change(all)
    try { localStorage.setItem(COLUMNS_KEY, JSON.stringify(next)) } catch (_) { /* private mode: for this visit only */ }
    return next
  })
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(HIDDEN_KEY) === '1' } catch (_) { return false } })
  const [openRows, setOpenRows] = useState({}) // person -> details open
  const [all, setAll] = useState(false)
  // a phone shows one other person and one live card at a time. For this visit only: never the stored order, which is backed up
  const [otherKey, setOtherKey] = useState(null) // whose roster is beside the master's; null: the first
  const [liveKey, setLiveKey] = useState(null) // whose live card shows; null: the master's
  const [listing, setListing] = useState(false) // the phone's crew menu is open
  const [picked, setPicked] = useState(null) // the month chosen with the arrows; null = the one to open on

  useEffect(() => { if (!ready) load() }, [ready, load])

  // Backup under the sync code: a pass when the module opens, after every change here, and when the app comes back to the screen.
  const syncCode = useDutyLogStore(s => s.syncCode)
  const [syncError, setSyncError] = useState(null)
  const runSync = () => {
    if (!useDutyLogStore.getState().syncCode) { setSyncError(null); return }
    syncRosters().then(() => setSyncError(null), e => setSyncError(e.message))
  }
  const changeKey = `${ready}|${Object.values(records).map(r => `${r.id}@${r.addedAt}`).join(',')}|${masterId}|${order.join(',')}|${JSON.stringify(expiry)}`
  useEffect(() => { if (ready) runSync() }, [changeKey, syncCode]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible' && ready) runSync() }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [ready]) // eslint-disable-line react-hooks/exhaustive-deps

  // Viewing another sync code (read-only): its rosters stand in for this device's own, which are not touched.
  const [codes, setCodes] = useState(loadCodes)
  const [viewCode, setViewCode] = useState(null) // null: your own
  const [view, setView] = useState(null) // { code, records, masterId, order }
  const [viewBusy, setViewBusy] = useState(false)
  const [viewError, setViewError] = useState('')
  const [codeInput, setCodeInput] = useState('')
  const [adding, setAdding] = useState(false)
  const [leavingCode, setLeavingCode] = useState(null)
  const [reading, setReading] = useState({ code: '', on: false }) // the code being added; kept while its loader folds shut
  const auto = useRef(false) // the code showing was opened by itself, for want of a roster here
  const glide = useRef(false) // the today button is bringing up the current month (MonthTable)
  const wanted = useRef(null) // the code asked for last: an older answer is dropped
  const hasOwn = !!masterId
  const viewing = !!viewCode
  const myColor = records[masterId]?.color
  const chips = colorCodes(codes, myColor).map(c => ({ ...c, label: chipName(codes, c), tone: personColor(c.color), leaving: c.code === leavingCode }))

  const online = useOnlineStatus()
  const keepCodes = (change) => {
    const had = loadCodes()
    const list = colorCodes(change(colorCodes(had, myColor)), myColor)
    setCodes(list)
    saveCodes(list)
    const gone = had.filter(c => !list.some(x => x.code === c.code)).map(c => c.code)
    gone.forEach(code => forgetView(code)) // its copy goes with it
    if (gone.length) storeColumns(all => Object.fromEntries(Object.entries(all).filter(([key]) => !gone.includes(key))))
  }
  // the copy on this device first, then what changed since
  const loadView = async (code, fresh) => {
    wanted.current = code
    setViewBusy(true)
    setReading(r => (fresh ? { code, on: true } : { ...r, on: false }))
    setViewError('')
    const show = (got) => {
      // nothing new: whoever was tapped to the front stays there
      setView(v => (v?.code === code && sameView(v, got) ? { ...v, savedAt: got.savedAt } : { code, ...got, cloudOrder: got.order }))
      setViewCode(code)
      saveLastCode(code)
      const person = got.records[got.masterId].roster.person
      const owner = firstName(person?.name ?? 'ROSTER').toUpperCase()
      keepCodes(list => rememberCode(list, code, owner, person?.staffNo || person?.name, person?.rank ?? null))
      if (fresh) { setAdding(false); setCodeInput(''); setTab('roster') }
      fresh = false
    }
    try {
      const saved = cachedView(code) ?? await savedView(code)
      if (wanted.current !== code) return
      if (saved) show(saved)
      if (navigator.onLine) {
        const got = await fetchView(code)
        if (wanted.current === code) show(got)
      } else if (!saved) throw new Error('You are offline, and this code has not been opened on this device before.')
    } catch (e) {
      if (wanted.current !== code) return
      if (e.gone) setView(null)
      setViewError(e.message)
    } finally {
      if (wanted.current === code) { setViewBusy(false); setReading(r => ({ ...r, on: false })) }
    }
  }
  const viewTyped = (text) => {
    const code = text.trim().toUpperCase()
    if (!CODE_RE.test(code)) { setViewError('A sync code looks like XXXX-XXXX-XXXX.'); return }
    loadView(code, true)
  }
  const pickCode = (code) => {
    setViewError('')
    auto.current = false
    if (!code) { wanted.current = null; setViewBusy(false); setReading(r => ({ ...r, on: false })); setViewCode(null); return }
    setViewCode(code)
    setTab('roster')
    loadView(code)
  }
  // ready for a tap; a code remembered before its button had a face (or its shape) gets it from the saved copy
  useEffect(() => {
    loadCodes().forEach(async c => {
      const got = await savedView(c.code)
      const person = got?.records[got.masterId]?.roster.person
      if (person && (!c.seed || c.rank === undefined)) keepCodes(list => rememberCode(list, c.code, c.name, person.staffNo || person.name, person.rank ?? null))
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // no roster on this device: it opens on the code viewed last, until a backup brings its own
  useLayoutEffect(() => {
    const code = ready && !hasOwn && lastCode()
    if (code) { pickCode(code); auto.current = true }
  }, [ready]) // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { if (hasOwn && auto.current) pickCode(null) }, [hasOwn]) // eslint-disable-line react-hooks/exhaustive-deps
  // it fades out (1x), then goes
  const forgetCode = (code) => {
    if (viewCode === code) pickCode(null)
    setLeavingCode(code)
    setTimeout(() => { keepCodes(list => list.filter(c => c.code !== code)); setLeavingCode(null) }, animDurationMs())
  }
  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible' && viewCode && !reading.on) loadView(viewCode) } // not over a code being added
    document.addEventListener('visibilitychange', back)
    window.addEventListener('online', back)
    return () => { document.removeEventListener('visibilitychange', back); window.removeEventListener('online', back) }
  }, [viewCode, reading.on]) // eslint-disable-line react-hooks/exhaustive-deps

  const shown = viewing ? (view?.code === viewCode ? view : { records: {}, masterId: null, order: [] }) : { records, masterId, order }
  const shownTab = viewing ? 'roster' : tab

  // "you" and everyone else are people; each has one record per month imported
  const main = shown.masterId ? shown.records[shown.masterId] : null
  const stored = [main, ...shown.order.map(id => shown.records[id])].filter(Boolean)
  const keys = [...new Set(stored.map(r => personKey(r.roster)))]
  const swap = !(landscape && width >= 820) && width !== null && width < 600 // a phone: no hiding, tapping an avatar swaps the rosters
  const who = viewCode ?? 'own'
  // the master is never hidden, also not by a choice saved when they could be
  const choice = main ? forgetColumn(columns[who] ?? ALL_ON, personKey(main.roster)) : columns[who] ?? ALL_ON
  const saveChoice = change => storeColumns(all => ({ ...all, [who]: change(all[who] ?? ALL_ON) }))
  const imported = keys.map(key => recordsOf(stored, key))
  // the Roster tab offers every month anyone has; Statistics is about the master, so only theirs
  const months = shownTab === 'stats' ? (imported[0] ?? []).map(r => r.roster.month) : [...new Set(stored.map(r => r.roster.month))].sort()
  const baseTz = main ? baseTzOf(main.roster) : 'Asia/Kuala_Lumpur'
  const todayIso = msToLocal(nowMs, baseTz).date
  const homeMonth = defaultMonth(months, todayIso.slice(0, 7))
  const month = months.includes(picked) ? picked : homeMonth
  // the table runs on for as many months as Settings asks, from the month picked
  const shownMonths = month ? monthWindow(month, shownTab === 'stats' ? 1 : span) : []
  const inWindow = recs => recs.filter(r => shownMonths.includes(r.roster.month))
  const ofMonth = recs => inWindow(recs)[0]
  const keyOf = recs => personKey(recs[0].roster)
  // hidden people go under the rest of the crew list, the master's card stays on top
  const off = swap ? [] : hiddenOf(choice, imported.filter(ofMonth).map(keyOf))
  const isOff = recs => off.includes(keyOf(recs))
  // an opened crew row closes once someone is hidden or shown, or the list is left
  const rowsFor = `${who}|${shownTab}|${hidden}|${off.join()}`
  useEffect(() => { setOpenRows({}) }, [rowsFor])
  const people = [...imported.slice(0, 1), ...imported.slice(1).filter(p => !isOff(p)), ...imported.slice(1).filter(isOff)]
  const master = main ? ofMonth(people[0]) : null // none when only someone else has the month shown
  const own = master ?? people[0]?.[people[0].length - 1]
  const others = people.slice(1).filter(ofMonth) // those with a roster in the months shown
  // one column a person: all their months as one roster, and which dates it really speaks for
  const column = recs => {
    const has = inWindow(recs)
    return { id: has[0].id, key: keyOf(recs), roster: mergeMonths(recs), has: date => recs.some(r => covers(r.roster, date)) }
  }
  // the crew list shows everyone, and what they are doing now whichever month is shown
  const crew = people.map(recs => ({ ...(ofMonth(recs) ?? recs[recs.length - 1]), roster: mergeMonths(recs) }))
  const side = landscape && width >= 820 // the crew list beside the month
  const full = side && hidden
  const tableWidth = side ? width - (hidden ? RAIL_PX : LIST_PX) : width
  // who has a column, for a choice and a list of the others; the master always has the first
  const tableOf = (c, list, px = tableWidth, all = full) => {
    const on = list.filter(p => !c.off.includes(keyOf(p)))
    const cols = columnsOf(on.map(keyOf), compareCount(px, on.length, { full: all }), c.kept)
    return [...(master ? [people[0]] : []), ...on.filter(p => cols.includes(keyOf(p)))]
  }
  const now = { off, kept: choice.kept }
  const shownPeople = swap ? [master && people[0], others.find(p => keyOf(p) === otherKey) ?? others[0]].filter(Boolean) : tableOf(now, others)
  const compared = shownPeople.filter(p => p !== people[0])
  const docked = people.filter(p => isOff(p) && ofMonth(p))
  const colsWidth = tableWidth - (docked.length ? DOCK_PX : 0)
  const recs = shownPeople.map(column)
  const dates = windowDates(shownPeople.flatMap(inWindow).map(r => r.roster))
  const lastShown = [...shownMonths].reverse().find(m => stored.some(r => r.roster.month === m))
  const monthsText = lastShown && lastShown !== month ? `${monthLabel(month)} – ${monthLabel(lastShown)}` : month ? monthLabel(month) : ''
  // what fills the page: changing it is a page move (Statistics: also each month)
  const screenOf = (who, t, m) => (t === 'stats' ? `${who}|stats|${m}` : `${who}|${t}`)
  // the panel's width and height follow the tab on screen: they change once the old page has left
  const [wideTab, setWideTab] = useState(shownTab)
  if (!ready && wideTab !== shownTab) setWideTab(shownTab)
  const screen = !ready ? screenOf('own', tab, month) : main ? screenOf(viewCode ?? 'own', shownTab, month) : viewing ? 'loading' : 'empty'
  const tabOnly = (from, to) => { const [a, t] = from.split('|'), [b, u] = to.split('|'); return a === b && !!t && t !== u }
  const screens = ['empty', 'loading', 'own|roster', ...months.map(m => screenOf('own', 'stats', m)), 'own|expiry', ...codes.map(c => `${c.code}|roster`)]
  const colorOf = id => personColor(shown.records[id]?.color ?? 0)
  const phone = !side && ((width !== null && width < 600) || lowLandscape)

  const toggleCrew = () => {
    if (leavingCols.length) return
    // the list takes room back: the columns that no longer fit fade out first (1x), then it slides in
    const stay = hidden ? tableOf(now, others, width - LIST_PX, false) : shownPeople
    const going = shownPeople.filter(p => !stay.includes(p)).map(p => column(p).id)
    const ms = going.length ? animDurationMs() : 0
    if (ms) {
      setLeavingCols(going)
      setTimeout(() => { setHidden(false); setLeavingCols([]) }, ms)
    } else setHidden(!hidden)
    try { localStorage.setItem(HIDDEN_KEY, hidden ? '0' : '1') } catch (_) { /* private mode: for this visit only */ }
  }

  // An avatar tapped in the table: hides that column, or brings it back as the last one. The person goes to the bottom of the crew list.
  // Columns that make way fade out first (1x), then the rest move over.
  const toggleColumn = (key) => {
    const hide = !off.includes(key)
    if (leavingCols.length || (hide && shownPeople.length < 2)) return
    const change = c => (hide ? hideColumn : showColumn)(c, key)
    const person = people.find(p => keyOf(p) === key)
    const next = tableOf(change(now), [...others.filter(p => p !== person), person])
    const apply = () => {
      // drawn on its own: the new order is drawn at once too, and alone it would take the column away before its avatar can fly off
      if (hide) flushSync(() => { saveChoice(change); setLeavingCols([]); setHiding(null) })
      else { saveChoice(change); setLeavingCols([]) }
      const ids = person.map(r => r.id)
      if (viewing) setView(v => ({ ...v, order: [...v.order.filter(x => !ids.includes(x)), ...ids] }))
      else sendToBack(ids)
    }
    const going = shownPeople.filter(p => !next.includes(p)).map(p => column(p).id)
    const ms = going.length ? animDurationMs() : 0
    if (!ms) { apply(); return }
    setLeavingCols(going)
    setHiding(hide ? key : null)
    setTimeout(apply, ms)
  }
  // a row tapped in the crew list: that person goes to the front, back in the table if they were hidden
  const pickRow = (id) => {
    const key = personKey(shown.records[id].roster)
    saveChoice(c => frontColumn(c, key, compared.length))
    if (viewing) setView(v => ({ ...v, order: [id, ...v.order.filter(x => x !== id)] }))
    else bringToFront(id)
  }

  // the row pops out first (1x), then the person goes, every month of theirs
  const confirmRemove = (id) => {
    const key = personKey(records[id].roster)
    // the month shown goes last: without it the row would come back as their next month
    const ids = [...recordsOf(stored, personKey(records[id].roster)).map(r => r.id).filter(x => x !== id), id]
    setRemoving(null)
    setLeavingId(id)
    setTimeout(async () => { for (const x of ids) await remove(x); saveChoice(c => forgetColumn(c, key)); setLeavingId(null) }, animDurationMs())
  }

  const downloadIcs = () => {
    const url = URL.createObjectURL(new Blob([buildIcs(own.roster)], { type: 'text/calendar' }))
    const a = document.createElement('a')
    a.href = url
    a.download = icsName(own.roster)
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const menuActions = { onMakeMaster: id => { saveChoice(c => forgetColumn(c, personKey(records[id].roster))); makeMaster(id) }, onRemove: setRemoving, onIcs: downloadIcs }
  // the phone's headings and card: tapping the other person's name shows their card, tapping again goes on to the next person
  const liveNow = swap && crew.find(r => personKey(r.roster) === liveKey) || crew[0]
  const face = recs => { const rec = ofMonth(recs) ?? recs[recs.length - 1]; return { key: keyOf(recs), person: rec.roster.person, color: colorOf(rec.id) } }
  const nextPerson = () => {
    const now = keyOf(compared[0])
    const next = personKey(liveNow.roster) !== now ? now : keyOf(others[(others.indexOf(compared[0]) + 1) % others.length])
    setOtherKey(next)
    setLiveKey(next)
  }
  const pickPerson = rec => {
    const key = personKey(rec.roster)
    setListing(false)
    setLiveKey(key)
    if (rec !== crew[0]) setOtherKey(key)
  }
  const heads = swap && main ? {
    me: master && face(people[0]), people: (master ? people.slice(1) : people).map(face), current: compared[0] && face(compared[0]), listing, live: personKey(liveNow.roster),
    leaving: records[leavingId] && personKey(records[leavingId].roster),
    onMe: () => setLiveKey(null), onNext: nextPerson, onList: () => setListing(true),
  } : null

  const confirmRemoveExpiry = (id) => {
    setRemovingExp(null)
    setLeavingExp(id)
    setTimeout(() => { removeExpiry(id); setLeavingExp(null) }, animDurationMs())
  }

  const pick = async (e) => {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    if (!files.length) return
    setBusy(true)
    const done = await importFiles(files, askReplace)
    setResults(done.length ? done : null)
    setBusy(false)
  }

  const askReplace = (roster) => new Promise(resolve => setReplacing({
    open: true,
    title: `REPLACE ${monthLabel(roster.month).toUpperCase()} ROSTER?`,
    name: roster.person?.name,
    answer: yes => { setReplacing(r => ({ ...r, open: false })); resolve(yes) },
  }))

  const addButton = (
    <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} aria-label="Add or update roster" title="Add / update roster" className="cp-btn" style={{
      ...ICON_BTN, boxShadow: 'var(--cp-key)', color: 'var(--cp-acc)', borderColor: 'var(--cp-acc)', background: 'var(--cp-accdim)', opacity: busy ? 0.4 : 1,
    }}><Icon d={ADD_ICON} /></button>
  )
  // on a phone the add button sits in the title bar; an upright tablet has it beside the month, side mode under the crew list
  // (only on the Roster tab; Qualifications puts its own buttons there, Statistics has none)
  const phoneAction = !phone || !main || viewing ? null : tab === 'expiry' ? <div key="slot" ref={setTitleSlot} className="cp-roster-fade" style={{ display: 'flex' }} /> : tab === 'roster' ? <div key="add" className="cp-roster-fade" style={{ display: 'flex' }}>{addButton}</div> : null
  // viewing a code: its chip takes that place. With a copy to show, a failed refresh is no error: the chip says how old the copy is
  const savedAt = view?.code === viewCode ? view?.savedAt : null
  const action = (
    <div style={{ display: 'flex', justifyContent: 'flex-end', marginLeft: 'auto', minWidth: 0 }}>
      {phoneAction}
      <Fade show={viewing} style={{ display: 'flex' }}>
        <ViewChip key={viewCode} code={viewCode} busy={viewBusy} error={viewError}
          offline={savedAt && !online ? stamp(savedAt) : null} stale={savedAt && viewError ? stamp(savedAt) : null} />
      </Fade>
    </div>
  )
  const header = <ModuleHeader title="ROSTER" subtitle="CREW SCHEDULES" action={action} />

  // only a failed backup is worth a line
  const syncLine = (
    <Fade show={!!syncError && !viewing} style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 9, letterSpacing: '0.16em', color: 'var(--cp-red)', marginTop: 16 }}>SYNC FAILED · {syncError}</Fade>
  )

  const input = <input ref={fileRef} type="file" accept="application/pdf,.pdf" multiple onChange={pick} aria-label="Import roster PDF" style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }} />

  if (!ready) return <div ref={rootRef} style={ROOT}>{header}<TabLoading compact /></div>

  const openAdd = () => { setViewError(''); setAdding(true) }
  const codeRow = (viewing || codes.length > 0 || hasOwn) && <CodeRow chips={chips} current={viewCode} own={records[masterId]?.roster.person} ownTone={personColor(myColor ?? 0)} addIcon={<Icon d={ADD_ICON} />} onPick={pickCode} onAdd={openAdd} />
  const codeWindow = (
    // keyed: the same window stays open when the page behind it changes
    <CodeWindow key="codes" open={adding} onClose={() => setAdding(false)} rows={chips} value={codeInput} onChange={setCodeInput} onView={viewTyped} onForget={forgetCode} busy={viewBusy} reading={reading.on ? reading.code : ''} error={viewError} />
  )
  // side mode with the list shown: the faces head the list's column, so the table starts level with them
  const inList = !!main && side && !hidden && shownTab === 'roster'
  const shortMonth = !side && width < 760 // short names where the month shares the tabs' row
  const monthBar = (
    <Fade show={!!month && shownTab !== 'expiry'} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginLeft: 'auto', flex: phone ? '1 1 170px' : undefined }}>
      <div style={{ minWidth: 0, flex: phone ? 1 : undefined, width: shortMonth && !phone ? 292 : undefined }}>{/* the short picker measures its box, and breaks in two at 290px or less */}
        <MonthPicker month={month} months={months} thisMonth={homeMonth} home={shownTab === 'stats'} short={shortMonth} onChange={setPicked} />
      </div>
      <Fade show={!side && !phone && !viewing && shownTab === 'roster'} style={{ display: 'flex' }}>{addButton}</Fade>
    </Fade>
  )
  // Tabs on top with the month on their right; under them your roster and the codes (a phone has no room: the month sits there).
  // The same element on the loading screen, so the codes stay put. Each fold holds its own spacing, and room at the sides for a button's focus outline.
  // (drawn once the width is known, before the first paint: otherwise what a narrow guess showed folds away on screen)
  const topBar = width !== null && (
    <div className="cp-roster-fade cp-roster-topbar" style={{ marginBottom: 9 }}>
      <Collapse open={!viewing || !phone} style={{ margin: '0 -6px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: '0 6px 5px' }}>
          <Fade show={!viewing} style={{ display: 'flex', minWidth: 0, flex: phone ? 1 : undefined }}>
            <div className="cp-roster-tabs" style={{ minWidth: 0, flex: 1 }}><ModeStrip options={TABS} value={tab} onChange={setTab} marginBottom={0} /></div>
          </Fade>
          {!phone && tab === 'expiry' && <div ref={setTitleSlot} className="cp-roster-fade" style={{ display: 'flex', marginLeft: 'auto' }} />}
          {!phone && monthBar}
        </div>
      </Collapse>
      {/* Statistics is your own roster only: nothing to switch there */}
      <Collapse open={shownTab !== 'expiry' && (phone || (shownTab !== 'stats' && !inList))} style={{ margin: '0 -6px' }}>
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '3px 6px 5px' }}>
          <Fade show={shownTab !== 'stats'} style={{ display: 'flex' }}>{codeRow}</Fade>
          {phone && monthBar}
        </div>
      </Collapse>
    </div>
  )

  if (viewing && !main) {
    return (
      <div ref={rootRef} style={ROOT}>
        {/* header, file input, row, bar in the same places as the other two screens, so the bar can fade out between them */}
        <div>
          {header}
          {input}
          {topBar}
          {null}
          <PageSwitch pageKey={screen} order={screens}><div key={screen}><Fade show={viewBusy}><ScanViewfinderLoader code={viewCode} /></Fade></div></PageSwitch>
        </div>
        {codeWindow}
      </div>
    )
  }

  if (!main) {
    return (
      <div ref={rootRef} style={ROOT}>
        <div>
        {header}
        {input}
        {null}
        {loadError && <div style={{ fontFamily: body, color: 'var(--cp-red)', fontSize: 12, marginBottom: 10 }}>{loadError}</div>}
        <PageSwitch pageKey={screen} order={screens}>
        <div key={screen} style={{ border: '1px solid var(--cp-border)', background: 'var(--cp-bg2)', borderRadius: 4, padding: '28px 18px', textAlign: 'center' }}>
          <EmptyIcon />
          <div style={{ fontFamily: 'var(--cb-font-display)', fontSize: 20, fontWeight: 700, letterSpacing: '0.06em', margin: '12px 0 8px', background: 'var(--cb-grad)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>NO ROSTER YET</div>
          <div style={{ fontFamily: body, fontSize: 12, color: 'var(--cp-dim)', lineHeight: 1.6, marginBottom: 16, maxWidth: 460, marginLeft: 'auto', marginRight: 'auto' }}>
            Import your own roster PDF first: it becomes the master. Then add rosters other crew sent you to see who is free when, and what each person is doing now.
            Supported: Batik Air (list and calendar layouts), AirAsia and Firefly. The PDFs are read on this device only.
          </div>
          <button onClick={() => fileRef.current?.click()} disabled={busy} className="cp-btn cp-primary" style={{ letterSpacing: '0.1em' }}>
            {busy ? 'READING…' : '+ IMPORT ROSTER PDF'}
          </button>
          <div style={{ borderTop: '1px solid var(--cp-border)', margin: '22px auto 0', paddingTop: 18, maxWidth: 420 }}><CodeEntry onClick={openAdd} /></div>
        </div>
        </PageSwitch>
        {syncLine}
        </div>
        <ImportSheet results={results} onClose={() => setResults(null)} />
        {codeWindow}
      </div>
    )
  }

  const list = (
    <CrewList people={crew} comparedIds={recs.map(r => r.id)} colorOf={colorOf} nowMs={nowMs} side={side} wide={!side && width >= 600} readOnly={viewing}
      openRows={openRows} onToggle={(id, open) => setOpenRows(o => ({ ...o, [id]: open }))} all={all} onAll={() => setAll(a => !a)}
      leavingId={leavingId} off={off} onPick={pickRow} {...menuActions}
      footer={side && !viewing && (
        <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className="cp-btn" style={{ boxShadow: 'var(--cp-key)', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '10px', marginBottom: 12, border: '1px dashed var(--cp-acc)', color: 'var(--cp-acc)', background: 'var(--cp-accdim)', opacity: busy ? 0.4 : 1 }}>
          <Icon d={ADD_ICON} /> {busy ? 'READING…' : 'ADD / UPDATE ROSTER'}
        </button>
      )} />
  )

  return (
    // data-roster: only the month table needs the wide panel (index.css)
    <div ref={rootRef} style={ROOT} data-roster={wideTab === 'roster' ? 'wide' : 'narrow'}>
      <div className={wideTab === 'roster' ? 'cp-roster-page' : undefined}>
        {header}
        {input}
        {topBar}
        <Fade show={shownTab === 'roster' && !master} style={{ fontSize: 10, letterSpacing: '0.1em', color: 'var(--cp-orange)', marginBottom: 8 }}>
          NO {monthsText.toUpperCase()} ROSTER FOR {own.roster.person?.name} (MASTER)
        </Fade>
        <PageSwitch inner={tabOnly} pageKey={screen} order={screens} className="cp-roster-tab" onSwap={() => setWideTab(shownTab)}>
        <div key={screen} className="cp-roster-tab">
          {shownTab === 'roster' && width !== null && (
            <div className={`cp-roster-body${side ? ' is-side' : ''}`}>
              {side ? (
                <div style={{ display: 'flex', flexShrink: 0, gap: 0 }}>
                  <Collapse horizontal open={!hidden}>
                    <div className="cp-roster-side">
                      <div style={{ padding: '3px 6px 8px 0' }}>{codeRow}</div>
                      <div className="cp-roster-listbox">{list}</div>
                    </div>
                  </Collapse>
                  {/* a handle on the list's edge: stays put to bring the list back */}
                  <button type="button" onClick={toggleCrew} aria-expanded={!hidden} aria-label={hidden ? 'Show crew' : 'Hide crew'} title={hidden ? 'Show crew' : 'Hide crew'} className="cp-btn" style={{ boxShadow: 'var(--cp-key)', alignSelf: 'center', width: 20, height: 72, minWidth: 0, padding: 0, marginRight: 4, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--cp-acc)' }}>
                    <span key={String(hidden)} className="cp-roster-fade" style={{ display: 'flex' }}><Icon d={hidden ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6'} /></span>
                  </button>
                </div>
              ) : swap ? <PhoneCard key={personKey(liveNow.roster)} rec={liveNow} color={colorOf(liveNow.id)} nowMs={nowMs} master={liveNow === crew[0]} leaving={leavingId === liveNow.id} menu={viewing ? [] : crewMenu(liveNow, liveNow === crew[0], menuActions)} /> : list}
              <div className="cp-roster-month">
                {/* the wrapper fills the column: the table's scroll box is laid over it */}
                <PageSwitch pageKey={month} style={{ position: 'absolute', inset: 0 }}>
                <MonthTable key={`${viewCode ?? ''}${main.id}${month}${span}`} masterId={master?.id} recs={recs} dates={dates} months={shownMonths} colorOf={colorOf} todayIso={todayIso} nowMs={nowMs} narrow={narrowColumns(colsWidth, recs.length)} small={smallColumns(colsWidth, recs.length)} status={full} swap={heads} glide={glide} onHome={month === homeMonth ? null : () => { glide.current = true; setPicked(null) }} leavingIds={[...leavingCols, leavingId]}
                  dock={docked.map(face)} dockPx={DOCK_PX} hiding={hiding} onToggle={toggleColumn}
                  onOpen={(rec, cell) => setDetail({ rec, cell, master: rec.id === master?.id })} />
                </PageSwitch>
                <CrewMenu open={listing && !!heads} onClose={() => setListing(false)} people={crew} colorOf={colorOf} nowMs={nowMs} shown={recs.map(r => r.id)} onPick={pickPerson} />
              </div>
            </div>
          )}
          {shownTab === 'stats' && width !== null && <StatsTab key={master.id} rec={master} nowMs={nowMs} wide={width >= STATS_TWO_PX} />}
          {shownTab === 'expiry' && <ExpiryTab slot={titleSlot} wide={width >= STATS_TWO_PX} list={expiry} today={todayIso} leavingId={leavingExp} onAdd={addExpiry} onUpdate={updateExpiry} files={files} onFile={setFile} onRemove={setRemovingExp} />}
        </div>
        </PageSwitch>
      </div>
      {syncLine}
      <ConfirmDeleteModal open={!!removingExp} what="qualification" name={(() => { const e = expiry.find(x => x.id === removingExp); return e && qualName(e) })()}
        note={files[removingExp] ? 'Its attached file is deleted too. This cannot be undone.' : undefined}
        onConfirm={() => confirmRemoveExpiry(removingExp)} onCancel={() => setRemovingExp(null)} />
      <DutyDetail detail={detail} onClose={() => setDetail(null)} />
      {codeWindow}
      <ImportSheet results={results} onClose={() => setResults(null)} />
      <ConfirmDeleteModal open={!!replacing?.open} title={replacing?.title} name={replacing?.name} action="Replace"
        onConfirm={() => replacing.answer(true)} onCancel={() => replacing.answer(false)} />
      <ConfirmDeleteModal open={!!removing} what="roster" name={removing && records[removing] ? `${records[removing].roster.person?.name} · ${recordsOf(stored, personKey(records[removing].roster)).length} month(s)` : ''}
        onConfirm={() => confirmRemove(removing)} onCancel={() => setRemoving(null)} />
    </div>
  )
}

