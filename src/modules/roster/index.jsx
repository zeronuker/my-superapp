import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ModuleHeader } from '../../components/ModuleChrome'
import ModeStrip from '../../components/ModeStrip'
import ConfirmDeleteModal from '../../components/ConfirmDeleteModal'
import Collapse from '../../components/Collapse'
import { useRosterStore } from './store/rosterStore'
import { personKey, recordsOf, mergeMonths, defaultMonth } from '../../utils/rosterMonths'
import { syncRosters } from './services/rosterCloud'
import { baseTzOf, compareCount, narrowColumns, firstName } from '../../utils/rosterCompare'
import { msToLocal } from '../../utils/rosterTime'
import { buildIcs, icsName } from '../../utils/rosterIcs'
import useDutyLogStore from '../dutylog/store/dutylogStore'
import { useCalculatorStore } from '../../store/calculatorStore'
import { animDurationMs, useTransitionAnim, usePresence } from '../../useTransitionAnim'
import TabLoading from '../../components/TabLoading'
import { personColor, monthLabel } from './rosterUi'
import CrewList from './components/CrewList'
import MonthTable from './components/MonthTable'
import DutyDetail from './components/DutyDetail'
import ImportSheet from './components/ImportSheet'
import StatsTab from './components/StatsTab'
import MonthPicker from './components/MonthPicker'
import ExpiryTab from './components/ExpiryTab'
import { qualName } from '../../utils/expiryItems'
import { CodeRow, CodeBox } from './components/RosterCodes'
import Sheet from './components/Sheet'
import QrScanner from '../dutylog/components/QrScanner'
import { CODE_RE } from '../dutylog/services/sync'
import { fetchView, loadCodes, saveCodes, loadOpen, saveOpen } from './services/rosterViewCloud'
import { rememberCode, chipName } from '../../utils/rosterView'

const mono = 'var(--cb-font-mono)'
const body = 'var(--cb-font-body)'
const ROOT = { fontFamily: mono, letterSpacing: '0.04em' }
const TABS = [{ id: 'roster', label: 'ROSTER' }, { id: 'stats', label: 'STATISTICS' }, { id: 'expiry', label: 'QUALIFICATIONS' }]
const HIDDEN_KEY = 'cp_roster_crew_hidden'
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
  const { ready, records, order, masterId, loadError, load, importFiles, bringToFront, makeMaster, remove, expiry, addExpiry, removeExpiry } = useRosterStore()
  const [tab, setTab] = useState('roster')
  const animStyle = useCalculatorStore(s => s.settings.animStyle)
  const tabAnim = useTransitionAnim(tab, TABS.map(t => t.id), animStyle)
  const [results, setResults] = useState(null)
  const [detail, setDetail] = useState(null)
  const [removing, setRemoving] = useState(null)
  const [removingExp, setRemovingExp] = useState(null) // the qualification waiting for a yes
  const [busy, setBusy] = useState(false)
  const [replacing, setReplacing] = useState(null) // { open, title, name, answer }: an import waiting for a yes to replace
  const [leavingId, setLeavingId] = useState(null)
  const [leavingExp, setLeavingExp] = useState(null)
  const fileRef = useRef(null)
  const [titleSlot, setTitleSlot] = useState(null) // where the Qualifications tab puts its sort and add buttons
  const rootRef = useRef(null)
  const width = useWidth(rootRef)
  const nowMs = useNow()
  const landscape = useMedia('(orientation: landscape) and (min-height: 501px)')
  const lowLandscape = useMedia('(orientation: landscape) and (max-height: 500px)')
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(HIDDEN_KEY) === '1' } catch (_) { return false } })
  const [openRows, setOpenRows] = useState({}) // record id -> details open
  const [all, setAll] = useState(false)
  const [picked, setPicked] = useState(null) // the month chosen with the arrows; null = the one to open on

  useEffect(() => { if (!ready) load() }, [ready, load])

  // Backup under the sync code: a pass when the module opens, after every change here, and when the app comes back to the screen.
  const syncCode = useDutyLogStore(s => s.syncCode)
  const [sync, setSync] = useState({ state: syncCode ? 'idle' : 'off', error: null })
  const runSync = () => {
    if (!useDutyLogStore.getState().syncCode) { setSync({ state: 'off', error: null }); return }
    setSync({ state: 'busy', error: null })
    syncRosters().then(() => setSync({ state: 'done', error: null }), e => setSync({ state: 'error', error: e.message }))
  }
  const changeKey = `${ready}|${Object.values(records).map(r => `${r.id}@${r.addedAt}`).join(',')}|${masterId}|${order.join(',')}|${expiry.map(e => e.id).join(',')}`
  useEffect(() => { if (ready) runSync() }, [changeKey, syncCode]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible' && ready) runSync() }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [ready]) // eslint-disable-line react-hooks/exhaustive-deps

  // Viewing another sync code (read-only): its rosters stand in for this device's own, which are not touched.
  const [codes, setCodes] = useState(loadCodes)
  const [viewCode, setViewCode] = useState(undefined) // undefined: not chosen yet; null: your own
  const [view, setView] = useState(null) // { code, records, masterId, order }
  const [viewBusy, setViewBusy] = useState(false)
  const [viewError, setViewError] = useState('')
  const [codeInput, setCodeInput] = useState('')
  const [adding, setAdding] = useState(false)
  const [scanning, setScanning] = useState(false)
  const scan = usePresence(scanning)
  const seen = useRef(new Map())
  const wanted = useRef(null) // the code asked for last: an older answer is dropped
  const hasOwn = !!masterId
  const viewing = !!viewCode
  const chips = codes.map(c => ({ code: c.code, label: chipName(codes, c) }))

  const keepCodes = (list) => { setCodes(list); saveCodes(list) }
  const loadView = async (code, fresh) => {
    wanted.current = code
    setViewBusy(true)
    setViewError('')
    try {
      const got = await fetchView(code, seen.current)
      if (wanted.current !== code) return
      setView({ code, ...got })
      setViewCode(code)
      saveOpen(code)
      const owner = firstName(got.records[got.masterId].roster.person?.name ?? 'ROSTER').toUpperCase()
      keepCodes(rememberCode(loadCodes(), code, owner))
      if (fresh) { setAdding(false); setCodeInput(''); setTab('roster') }
    } catch (e) {
      if (wanted.current === code) setViewError(e.message)
    } finally {
      if (wanted.current === code) setViewBusy(false)
    }
  }
  const viewTyped = (text) => {
    const code = text.trim().toUpperCase()
    if (!CODE_RE.test(code)) { setViewError('A sync code looks like XXXX-XXXX-XXXX.'); return }
    loadView(code, true)
  }
  const pickCode = (code) => {
    setViewError('')
    if (!code) { wanted.current = null; setViewBusy(false); setViewCode(null); saveOpen(null); return }
    setViewCode(code)
    setTab('roster')
    loadView(code)
  }
  const forgetCode = (code) => {
    keepCodes(codes.filter(c => c.code !== code))
    if (viewCode === code) pickCode(null)
  }
  // the scanner restarts its camera when this changes, so it is one function for good
  const scanned = useRef(null)
  scanned.current = (data) => { setScanning(false); setCodeInput(data ?? ''); setAdding(true); viewTyped(data ?? '') }
  const onScanned = useCallback(data => scanned.current(data), [])
  // a device with no roster of its own goes back to the code it was viewing, unless that view was closed
  useEffect(() => {
    const open = loadOpen()
    if (ready && !hasOwn && viewCode === undefined && codes.some(c => c.code === open)) pickCode(open)
  }, [ready]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible' && viewCode) loadView(viewCode) }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [viewCode]) // eslint-disable-line react-hooks/exhaustive-deps

  const shown = viewing ? (view?.code === viewCode ? view : { records: {}, masterId: null, order: [] }) : { records, masterId, order }
  const shownTab = viewing ? 'roster' : tab

  // "you" and everyone else are people; each has one record per month imported
  const main = shown.masterId ? shown.records[shown.masterId] : null
  const stored = [main, ...shown.order.map(id => shown.records[id])].filter(Boolean)
  const keys = [...new Set(stored.map(r => personKey(r.roster)))]
  const people = keys.map(key => recordsOf(stored, key))
  const months = (people[0] ?? []).map(r => r.roster.month)
  const baseTz = main ? baseTzOf(main.roster) : 'Asia/Kuala_Lumpur'
  const todayIso = msToLocal(nowMs, baseTz).date
  const month = months.includes(picked) ? picked : defaultMonth(months, todayIso.slice(0, 7))
  const ofMonth = recs => recs.find(r => r.roster.month === month)
  const master = main ? ofMonth(people[0]) : null
  const others = people.slice(1).map(ofMonth).filter(Boolean) // those with a roster for the month shown
  // the crew list shows everyone, and what they are doing now whichever month is shown
  const crew = people.map(recs => ({ ...(ofMonth(recs) ?? recs[recs.length - 1]), roster: mergeMonths(recs) }))
  const side = landscape && width >= 820 // the crew list beside the month
  const full = side && hidden
  const tableWidth = side ? width - (hidden ? RAIL_PX : LIST_PX) : width
  const compared = others.slice(0, compareCount(tableWidth, others.length, { phone: !side && width < 600, full }))
  const recs = master ? [master, ...compared] : []
  const colorOf = id => personColor(shown.records[id]?.color ?? 0)
  const phone = !side && ((width !== null && width < 600) || lowLandscape)

  const toggleCrew = () => {
    setHidden(!hidden)
    try { localStorage.setItem(HIDDEN_KEY, hidden ? '0' : '1') } catch (_) { /* private mode: for this visit only */ }
  }

  // the row pops out first (1x), then the person goes, every month of theirs
  const confirmRemove = (id) => {
    const ids = recordsOf(stored, personKey(records[id].roster)).map(r => r.id)
    setRemoving(null)
    setLeavingId(id)
    setTimeout(async () => { for (const x of ids) await remove(x); setLeavingId(null) }, animDurationMs())
  }

  const confirmRemoveExpiry = (id) => {
    setRemovingExp(null)
    setLeavingExp(id)
    setTimeout(() => { removeExpiry(id); setLeavingExp(null) }, animDurationMs())
  }

  const downloadIcs = () => {
    const url = URL.createObjectURL(new Blob([buildIcs(master.roster)], { type: 'text/calendar' }))
    const a = document.createElement('a')
    a.href = url
    a.download = icsName(master.roster)
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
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
    <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} aria-label="Add roster" title="Add roster" className="cp-btn" style={{
      ...ICON_BTN, boxShadow: 'var(--cp-key)', color: 'var(--cp-acc)', borderColor: 'var(--cp-acc)', background: 'var(--cp-accdim)', opacity: busy ? 0.4 : 1,
    }}><Icon d={ADD_ICON} /></button>
  )
  // on a phone the add button sits in the title bar; an upright tablet has it beside the month, side mode under the crew list
  // (only on the Roster tab; Qualifications puts its own buttons there, Statistics has none)
  const action = !phone || !master || viewing ? null : tab === 'expiry' ? <div ref={setTitleSlot} style={{ display: 'flex' }} /> : tab === 'roster' ? addButton : null
  const header = <ModuleHeader title="ROSTER" subtitle="CREW SCHEDULES" action={action} />

  const SYNC_TEXT = { off: 'DEVICE ONLY · SET A SYNC CODE IN SETTINGS TO BACK UP', idle: 'SYNC CODE SET', busy: 'SYNCING…', done: 'BACKED UP UNDER YOUR SYNC CODE', error: `SYNC FAILED · ${sync.error}` }
  const syncLine = (
    <div key={sync.state} className="cp-roster-fade" style={{ fontFamily: mono, fontSize: 9, letterSpacing: '0.16em', color: sync.state === 'error' ? 'var(--cp-red)' : 'var(--cp-dim)', marginTop: 16 }}>{SYNC_TEXT[sync.state]}</div>
  )

  const input = <input ref={fileRef} type="file" accept="application/pdf,.pdf" multiple onChange={pick} aria-label="Import roster PDF" style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }} />

  if (!ready) return <div ref={rootRef} style={ROOT}>{header}<TabLoading compact /></div>

  const codeRow = (viewing || codes.length > 0 || hasOwn) && <CodeRow chips={chips} current={viewCode} hasOwn={hasOwn} onPick={pickCode} onAdd={() => { setViewError(''); setAdding(true) }} />
  const boxProps = { chips, value: codeInput, onChange: setCodeInput, onView: viewTyped, onScan: () => { setAdding(false); setScanning(true) }, onForget: forgetCode, busy: viewBusy, error: viewError }
  const codeWindows = (
    <>
      <Sheet open={adding} onClose={() => setAdding(false)} title="ADD A SYNC CODE" subtitle="VIEW ONLY"><CodeBox {...boxProps} /></Sheet>
      {scan.mounted && <QrScanner onResult={onScanned} onClose={() => setScanning(false)} closing={scan.closing} />}
    </>
  )
  const viewNote = viewing && (
    <div key={viewCode} className="cp-roster-fade" style={{ border: `1px solid ${viewError ? 'var(--cp-red)' : 'var(--cp-orange)'}`, color: viewError ? 'var(--cp-red)' : 'var(--cp-orange)', borderRadius: 4, padding: '5px 6px 5px 10px', fontSize: 10, letterSpacing: '0.1em', marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <span style={{ minWidth: 0 }}>{viewError ? `COULD NOT LOAD · ${viewError}` : `VIEW ONLY · ${viewCode}${viewBusy ? ' · LOADING…' : ''}`}</span>
      <button type="button" className="cp-btn" onClick={() => pickCode(null)} style={{ boxShadow: 'var(--cp-key)', flexShrink: 0, fontSize: 10, padding: '7px 10px' }}>CLOSE VIEW</button>
    </div>
  )

  if (viewing && !master) {
    return (
      <div ref={rootRef} style={ROOT}>
        {header}
        {codeRow}
        {viewNote}
        {viewBusy && <TabLoading compact />}
        {codeWindows}
      </div>
    )
  }

  if (!master) {
    return (
      <div ref={rootRef} style={ROOT}>
        {header}
        {codes.length > 0 && codeRow}
        {input}
        {loadError && <div style={{ fontFamily: body, color: 'var(--cp-red)', fontSize: 12, marginBottom: 10 }}>{loadError}</div>}
        <div style={{ border: '1px solid var(--cp-border)', background: 'var(--cp-bg2)', borderRadius: 4, padding: '28px 18px', textAlign: 'center' }}>
          <EmptyIcon />
          <div style={{ fontFamily: 'var(--cb-font-display)', fontSize: 20, fontWeight: 700, letterSpacing: '0.06em', margin: '12px 0 8px', background: 'var(--cb-grad)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>NO ROSTER YET</div>
          <div style={{ fontFamily: body, fontSize: 12, color: 'var(--cp-dim)', lineHeight: 1.6, marginBottom: 16, maxWidth: 460, marginLeft: 'auto', marginRight: 'auto' }}>
            Import your own roster PDF first: it becomes the master. Then add rosters other crew sent you to see who is free when, and what each person is doing now.
            Supported: Batik Air (list and calendar layouts) and Firefly. The PDFs are read on this device only.
          </div>
          <button onClick={() => fileRef.current?.click()} disabled={busy} className="cp-btn" style={{ boxShadow: 'var(--cp-key)', color: 'var(--cp-acc)', borderColor: 'var(--cp-acc)', background: 'var(--cp-accdim)', letterSpacing: '0.1em' }}>
            {busy ? 'READING…' : '+ IMPORT ROSTER PDF'}
          </button>
          <div style={{ borderTop: '1px solid var(--cp-border)', margin: '22px auto 0', paddingTop: 18, maxWidth: 420 }}><CodeBox {...boxProps} /></div>
        </div>
        {syncLine}
        <ImportSheet results={results} onClose={() => setResults(null)} />
        {codeWindows}
      </div>
    )
  }

  const list = (
    <CrewList people={crew} comparedIds={recs.map(r => r.id)} colorOf={colorOf} nowMs={nowMs} side={side} wide={!side && width >= 600} readOnly={viewing}
      openRows={openRows} onToggle={(id, open) => setOpenRows(o => ({ ...o, [id]: open }))} all={all} onAll={() => setAll(a => !a)}
      leavingId={leavingId} onPick={viewing ? id => setView(v => ({ ...v, order: [id, ...v.order.filter(x => x !== id)] })) : bringToFront} onMakeMaster={makeMaster} onRemove={setRemoving} onIcs={downloadIcs}
      footer={side && !viewing && (
        <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className="cp-btn" style={{ boxShadow: 'var(--cp-key)', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '10px', marginBottom: 12, border: '1px dashed var(--cp-acc)', color: 'var(--cp-acc)', background: 'var(--cp-accdim)', opacity: busy ? 0.4 : 1 }}>
          <Icon d={ADD_ICON} /> {busy ? 'READING…' : 'ADD ROSTER'}
        </button>
      )} />
  )

  return (
    <div ref={rootRef} style={ROOT}>
      <div className={shownTab === 'roster' ? 'cp-roster-page' : undefined}>
        {header}
        {codeRow}
        {viewNote}
        {input}
        {/* side by side: tabs left, month right. Otherwise the month gets a row of its own, with the add button at its right (a phone has it in the title bar) */}
        <div style={{ display: 'flex', flexDirection: side || (!phone && shownTab === 'expiry') ? 'row' : 'column', alignItems: side || (!phone && shownTab === 'expiry') ? 'center' : 'stretch', flexWrap: side ? 'wrap' : 'nowrap', justifyContent: 'space-between', gap: 8, marginBottom: 14 }}>
          {!viewing && <div className="cp-roster-tabs" style={{ minWidth: 0 }}><ModeStrip options={TABS} value={tab} onChange={setTab} marginBottom={0} /></div>}
          {!phone && shownTab === 'expiry' && <div ref={setTitleSlot} style={{ display: 'flex', marginLeft: 'auto' }} />}
          {(shownTab === 'roster' || shownTab === 'stats') && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginLeft: side ? 'auto' : 0 }}>
              <div style={{ minWidth: 0, flex: phone ? 1 : undefined }}>
                <MonthPicker month={month} months={months} thisMonth={defaultMonth(months, todayIso.slice(0, 7))} short={phone} onChange={setPicked} />
              </div>
              {!side && !phone && !viewing && shownTab === 'roster' && addButton}
            </div>
          )}
        </div>
        <div key={shownTab} className={`cp-roster-tab ${tabAnim.className ?? ''}`} style={tabAnim.style}>
          {shownTab === 'roster' && width !== null && (
            <div className={`cp-roster-body${side ? ' is-side' : ''}`}>
              {side ? (
                <div style={{ display: 'flex', flexShrink: 0, gap: 0 }}>
                  <Collapse horizontal open={!hidden}><div className="cp-roster-side">{list}</div></Collapse>
                  {/* a handle on the list's edge: stays put to bring the list back */}
                  <button type="button" onClick={toggleCrew} aria-expanded={!hidden} aria-label={hidden ? 'Show crew' : 'Hide crew'} title={hidden ? 'Show crew' : 'Hide crew'} className="cp-btn" style={{ boxShadow: 'var(--cp-key)', alignSelf: 'center', width: 20, height: 72, minWidth: 0, padding: 0, marginRight: 4, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--cp-acc)' }}>
                    <span key={String(hidden)} className="cp-roster-fade" style={{ display: 'flex' }}><Icon d={hidden ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6'} /></span>
                  </button>
                </div>
              ) : list}
              <div className="cp-roster-month">
                <MonthTable key={`${viewCode ?? ''}${master.id}`} recs={recs} colorOf={colorOf} todayIso={todayIso} nowMs={nowMs} narrow={narrowColumns(tableWidth, recs.length)} status={full}
                  onOpen={(rec, cell) => setDetail({ rec, cell, master: rec.id === master.id })} />
              </div>
            </div>
          )}
          {shownTab === 'stats' && width !== null && <StatsTab key={master.id} rec={master} todayIso={todayIso} nowMs={nowMs} wide={width >= STATS_TWO_PX}
            onOpen={(rec, cell) => setDetail({ rec, cell, master: true })} />}
          {shownTab === 'expiry' && <ExpiryTab slot={titleSlot} wide={width >= STATS_TWO_PX} list={expiry} today={todayIso} leavingId={leavingExp} onAdd={addExpiry} onRemove={setRemovingExp} />}
        </div>
      </div>
      {!viewing && (tab !== 'stats' || sync.state === 'error') && syncLine}{/* Statistics stays clean; a failed backup still shows */}
      <ConfirmDeleteModal open={!!removingExp} what="qualification" name={(() => { const e = expiry.find(x => x.id === removingExp); return e && qualName(e) })()}
        onConfirm={() => confirmRemoveExpiry(removingExp)} onCancel={() => setRemovingExp(null)} />
      <DutyDetail detail={detail} onClose={() => setDetail(null)} />
      {codeWindows}
      <ImportSheet results={results} onClose={() => setResults(null)} />
      <ConfirmDeleteModal open={!!replacing?.open} title={replacing?.title} name={replacing?.name} action="Replace"
        onConfirm={() => replacing.answer(true)} onCancel={() => replacing.answer(false)} />
      <ConfirmDeleteModal open={!!removing} what="roster" name={removing && records[removing] ? `${records[removing].roster.person?.name} · ${recordsOf(stored, personKey(records[removing].roster)).length} month(s)` : ''}
        onConfirm={() => confirmRemove(removing)} onCancel={() => setRemoving(null)} />
    </div>
  )
}

