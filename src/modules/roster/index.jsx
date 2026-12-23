import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ModuleHeader } from '../../components/ModuleChrome'
import RollDigits from '../../RollDigits'
import ModeStrip from '../../components/ModeStrip'
import ConfirmDeleteModal from '../../components/ConfirmDeleteModal'
import Collapse from '../../components/Collapse'
import { useRosterStore } from './store/rosterStore'
import { personKey, recordsOf, mergeMonths, defaultMonth } from '../../utils/rosterMonths'
import { syncRosters } from './services/rosterCloud'
import { freeTogether, baseTzOf, compareCount, narrowColumns } from '../../utils/rosterCompare'
import { msToLocal } from '../../utils/rosterTime'
import { buildIcs, icsName } from '../../utils/rosterIcs'
import { dutyLogPrefill } from '../../utils/rosterDutyLog'
import useDutyLogStore, { blankSector, blankCrew } from '../dutylog/store/dutylogStore'
import { useCalculatorStore } from '../../store/calculatorStore'
import { animDurationMs, useTransitionAnim } from '../../useTransitionAnim'
import TabLoading from '../../components/TabLoading'
import { personColor, shortDate, untilText } from './rosterUi'
import CrewList from './components/CrewList'
import MonthTable from './components/MonthTable'
import DutyDetail from './components/DutyDetail'
import ImportSheet from './components/ImportSheet'
import StatsTab from './components/StatsTab'
import MonthArrows from './components/MonthArrows'
import ExpiryTab from './components/ExpiryTab'

const mono = 'var(--cb-font-mono)'
const body = 'var(--cb-font-body)'
const ROOT = { fontFamily: mono, letterSpacing: '0.04em' }
const TABS = [{ id: 'roster', label: 'ROSTER' }, { id: 'stats', label: 'STATISTICS' }, { id: 'expiry', label: 'EXPIRY' }]
const HIDDEN_KEY = 'cp_roster_crew_hidden'
const LIST_PX = 344 // the crew list beside the month, with its gap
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

// Base-local time then UTC on one row, seconds ticking, in its own component: a clock ticking every second redraws only itself.
function Clock({ tz, base }) {
  const now = useNow(1000)
  const sec = String(Math.floor(now / 1000) % 60).padStart(2, '0')
  const local = msToLocal(now, tz).time
  const utc = new Date(now).toISOString().slice(11, 16)
  // small enough on a phone to share the title's line (vw is not zoomed with the text size, so divide it)
  const big = { fontFamily: mono, fontSize: 'clamp(12px, calc(3.6vw / var(--cb-zoom, 1)), 22px)', fontWeight: 500, letterSpacing: '0.04em', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }
  const tag = { fontSize: 9, letterSpacing: '0.1em', marginLeft: 4, opacity: 0.7 }
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 'clamp(8px, 2.4vw, 14px)', flexWrap: 'nowrap' }} aria-label="Clock">
      <span style={{ ...big, color: 'var(--cp-acc)' }}>{local}:<RollDigits text={sec} /><span style={tag}>{base}</span></span>
      <span style={{ ...big, color: 'var(--cp-txt)' }}>{utc}:<RollDigits text={sec} /><span style={tag}>UTC</span></span>
    </div>
  )
}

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
  const [busy, setBusy] = useState(false)
  const [leavingId, setLeavingId] = useState(null)
  const [leavingExp, setLeavingExp] = useState(null)
  const fileRef = useRef(null)
  const rootRef = useRef(null)
  const width = useWidth(rootRef)
  const nowMs = useNow()
  const landscape = useMedia('(orientation: landscape) and (min-height: 501px)')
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
  const changeKey = `${ready}|${Object.keys(records).join(',')}|${masterId}|${order.join(',')}|${expiry.map(e => e.id).join(',')}`
  useEffect(() => { if (ready) runSync() }, [changeKey, syncCode]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible' && ready) runSync() }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [ready]) // eslint-disable-line react-hooks/exhaustive-deps

  // "you" and everyone else are people; each has one record per month imported
  const main = masterId ? records[masterId] : null
  const stored = [main, ...order.map(id => records[id])].filter(Boolean)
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
  const tableWidth = side && !hidden ? width - LIST_PX : width
  const compared = others.slice(0, compareCount(tableWidth, others.length, { phone: !side && width < 600, full }))
  const recs = master ? [master, ...compared] : []
  const colorOf = id => personColor(records[id]?.color ?? 0)

  const freeNext = useMemo(() => {
    if (recs.length < 2) return null
    const next = freeTogether(recs.map(r => r.roster)).find(d => d >= todayIso)
    if (!next) return null
    const days = Math.round((Date.parse(next) - Date.parse(todayIso)) / 86400000)
    return `${shortDate(next)} (${days === 0 ? 'today' : `in ${days} day${days === 1 ? '' : 's'}`})`
  }, [recs.map(r => r.id).join('|'), todayIso]) // eslint-disable-line react-hooks/exhaustive-deps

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

  // A rostered flight duty becomes a Duty Log entry (date, flights, route, type, crew; times left blank), or opens the one already there
  const openInDutyLog = (duty, existingId) => {
    const dl = useDutyLogStore.getState()
    let id = existingId
    if (!id) {
      const p = dutyLogPrefill(duty)
      id = dl.createLog()
      const log = useDutyLogStore.getState().logs.find(l => l.id === id)
      const ac = { ...log.aircraft[0], type: p.aircraftType }
      dl.updateLog(id, {
        date: p.date, aircraft: [ac],
        sectors: p.sectors.map(s => ({ ...blankSector(ac.id), ...s })),
        crew: Array.from({ length: 6 }, (_, i) => ({ ...blankCrew(), ...p.crew[i] })),
      })
    }
    dl.setEditingId(id)
    setDetail(null)
    useCalculatorStore.getState().setActiveCalculator('dutylog')
  }

  const pick = async (e) => {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    if (!files.length) return
    setBusy(true)
    setResults(await importFiles(files))
    setBusy(false)
  }

  const header = (
    <ModuleHeader title="ROSTER" subtitle="CREW SCHEDULES" action={
      <Clock tz={baseTz} base={master?.roster.person?.base ?? 'KUL'} />
    } />
  )

  const SYNC_TEXT = { off: 'DEVICE ONLY · SET A SYNC CODE IN SETTINGS TO BACK UP', idle: 'SYNC CODE SET', busy: 'SYNCING…', done: 'BACKED UP UNDER YOUR SYNC CODE', error: `SYNC FAILED · ${sync.error}` }
  const syncLine = (
    <div key={sync.state} className="cp-roster-fade" style={{ fontFamily: mono, fontSize: 9, letterSpacing: '0.16em', color: sync.state === 'error' ? 'var(--cp-red)' : 'var(--cp-dim)', marginTop: 16 }}>{SYNC_TEXT[sync.state]}</div>
  )

  const input = <input ref={fileRef} type="file" accept="application/pdf,.pdf" multiple onChange={pick} aria-label="Import roster PDF" style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }} />

  if (!ready) return <div ref={rootRef} style={ROOT}>{header}<TabLoading compact /></div>

  if (!master) {
    return (
      <div ref={rootRef} style={ROOT}>
        {header}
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
        </div>
        {syncLine}
        <ImportSheet results={results} onClose={() => setResults(null)} />
      </div>
    )
  }

  const free = recs.length > 1 && (
    <span key={freeNext ?? ''} className="cp-roster-fade">✦ FREE TOGETHER: {freeNext ? <span style={{ color: 'var(--cp-green)' }}>{freeNext}</span> : 'none left this month'}</span>
  )
  const list = (
    <CrewList people={crew} comparedIds={recs.map(r => r.id)} colorOf={colorOf} nowMs={nowMs} side={side} wide={!side && width >= 600}
      openRows={openRows} onToggle={(id, open) => setOpenRows(o => ({ ...o, [id]: open }))} all={all} onAll={() => setAll(a => !a)}
      leavingId={leavingId} onPick={bringToFront} onMakeMaster={makeMaster} onRemove={setRemoving} onIcs={downloadIcs}
      onImport={() => fileRef.current?.click()} importDisabled={busy} free={free} />
  )

  return (
    <div ref={rootRef} style={ROOT}>
      <div className={tab === 'roster' ? 'cp-roster-page' : undefined}>
        {header}
        {input}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <div style={{ flex: side ? 'none' : 1, minWidth: 0 }}><ModeStrip options={TABS} value={tab} onChange={setTab} marginBottom={0} /></div>
          {side && tab === 'roster' && (
            <>
              <div style={{ flex: 1, minWidth: 0, textAlign: 'right', fontSize: 10, letterSpacing: '0.04em', color: 'var(--cp-dim)' }}>{hidden && free}</div>
              <button type="button" onClick={toggleCrew} aria-expanded={!hidden} className="cp-btn" style={{ boxShadow: 'var(--cp-key)', whiteSpace: 'nowrap', flexShrink: 0 }}>
                <span key={String(hidden)} className="cp-roster-fade" style={{ display: 'inline-block' }}>{hidden ? '▸ SHOW CREW' : '◂ HIDE CREW'}</span>
              </button>
            </>
          )}
        </div>
        {(tab === 'roster' || tab === 'stats') && <MonthArrows month={month} months={months} onChange={setPicked} />}
        <div key={tab} className={`cp-roster-tab ${tabAnim.className ?? ''}`} style={tabAnim.style}>
          {tab === 'roster' && width !== null && (
            <div className={`cp-roster-body${side ? ' is-side' : ''}`}>
              {side ? <Collapse horizontal open={!hidden} style={{ flexShrink: 0 }}><div className="cp-roster-side">{list}</div></Collapse> : list}
              <div className="cp-roster-month">
                <MonthTable key={master.id} recs={recs} colorOf={colorOf} todayIso={todayIso} nowMs={nowMs} narrow={narrowColumns(tableWidth, recs.length)} status={full}
                  onOpen={(rec, cell) => setDetail({ rec, cell, master: rec.id === master.id })} />
              </div>
            </div>
          )}
          {tab === 'stats' && width !== null && <StatsTab key={master.id} rec={master} todayIso={todayIso} nowMs={nowMs} wide={width >= STATS_TWO_PX}
            onOpen={(rec, cell) => setDetail({ rec, cell, master: true })} />}
          {tab === 'expiry' && <ExpiryTab list={expiry} today={todayIso} leavingId={leavingExp} onAdd={addExpiry} onRemove={confirmRemoveExpiry} />}
        </div>
      </div>
      {syncLine}
      <DutyDetail detail={detail} onClose={() => setDetail(null)} onOpenLog={openInDutyLog} />
      <ImportSheet results={results} onClose={() => setResults(null)} />
      <ConfirmDeleteModal open={!!removing} what="roster" name={removing && records[removing] ? `${records[removing].roster.person?.name} · ${recordsOf(stored, personKey(records[removing].roster)).length} month(s)` : ''}
        onConfirm={() => confirmRemove(removing)} onCancel={() => setRemoving(null)} />
    </div>
  )
}

