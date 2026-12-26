import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import DatePicker from '@brand/DatePicker'
import Select from '@brand/Select'
import ExpiryIcon from './ExpiryIcon'
import { EXPIRY_ITEMS, EXPIRY_OPTIONS, OTHER, qualName, iconFor } from '../../../utils/expiryItems'
import { daysLeft, band, yearShare, sortByDate, expiryError, leftText, leftLine, calendarYears, yearMonths } from '../../../utils/expiry'
import { MONTHS } from '../../../utils/rosterMonths'
import { shortDate } from '../rosterUi'
import { animDurationMs, useTransitionAnim } from '../../../useTransitionAnim'
import { Label, Fade } from './ui'
import Sheet from './Sheet'
import FileViewer, { FileThumb } from './FileViewer'
import ConfirmDeleteModal from '../../../components/ConfirmDeleteModal'
import ModeStrip from '../../../components/ModeStrip'
import { prepareFile } from '../services/qualFile'
import { rosterDb } from '../services/rosterStorage'
import { fileKey } from '../store/rosterStore'
import Collapse from '../../../components/Collapse'
import { MenuChip } from '../../../components/LinkChips'

const mono = 'var(--cb-font-mono)'
const COLOR = { green: 'var(--cp-green)', amber: 'var(--cp-yellow)', red: 'var(--cp-red)', expired: 'var(--cp-red)', none: 'var(--cp-border2)' }
const GROUPS = [['expired', 'EXPIRED'], ['red', 'WITHIN 30 DAYS'], ['amber', 'WITHIN 90 DAYS'], ['green', 'ALL GOOD'], ['none', 'NO EXPIRY']]

const DANGER = { border: '1px solid var(--cb-danger)', background: 'color-mix(in srgb, var(--cb-danger) 10%, var(--cb-surface-2))', color: 'var(--cb-danger)' }
const WHEN = [{ id: 'date', label: 'ON A DATE' }, { id: 'never', label: 'NEVER' }]
const SORTS = [['date', 'Earliest expiry'], ['name', 'A–Z']]
const SORT_KEY = 'cp_roster_quals_sort'

const bandOf = (e, today) => (e.date ? band(daysLeft(e.date, today)) : 'none')

// The ring empties as the date gets closer (a year or more = full; expired = full, in red).
function Dial({ e, today, color }) {
  const days = e.date ? daysLeft(e.date, today) : null
  const [big, unit] = e.date ? leftText(days) : ['∞', '']
  const share = !e.date ? 0 : days < 0 ? 1 : yearShare(days)
  return (
    <div style={{ width: 46, height: 46, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: `conic-gradient(${color} ${share * 360}deg, var(--cp-bg3) 0)` }}>
      <div style={{ width: 38, height: 38, borderRadius: '50%', background: 'var(--cp-bg2)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--cb-font-mono)', lineHeight: 1.1 }}>
        <span style={{ fontSize: e.date ? 13 : 18, fontWeight: 700, color: e.date ? color : 'var(--cp-dim)' }}>{big}</span>
        {unit && <span style={{ fontSize: 7, letterSpacing: '0.08em', color: 'var(--cp-dim)' }}>{unit}</span>}
      </div>
    </div>
  )
}

const Clip = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" /></svg>
)

// `isNew`: it pops in (one just added or edited); the others are simply there.
function Card({ e, today, leaving, isNew, onEdit }) {
  const [pops] = useState(isNew)
  const color = COLOR[bandOf(e, today)]
  const name = qualName(e)
  return (
    <div className={leaving ? 'cp-roster-pop is-closing' : pops ? 'cp-roster-pop' : undefined} style={{
      display: 'grid', gridTemplateColumns: '46px minmax(0, 1fr) 28px', alignItems: 'center', gap: 10, padding: '8px 10px',
      border: '1px solid var(--cp-border)', borderLeft: `4px solid ${color}`, borderRadius: 4, background: 'var(--cp-bg2)',
    }}>
      <Dial e={e} today={today} color={color} />
      <div style={{ minWidth: 0, fontFamily: 'var(--cb-font-mono)' }}>
        <div style={{ fontSize: 12, color: 'var(--cp-txt)', overflowWrap: 'anywhere' }}>{name}</div>
        {e.date && <div style={{ fontSize: 10, color: 'var(--cp-dim)', marginTop: 2 }}>{shortDate(e.date)} {e.date.slice(0, 4)}</div>}
      </div>
      <button type="button" onClick={() => onEdit(e)} aria-label={`Edit ${name}`} title="Edit" className="cp-btn" style={{ width: 28, height: 28, minWidth: 0, padding: 0, boxShadow: 'var(--cp-key)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20l1-4.5L16.5 4 20 7.5 8.5 19zM14 6.5l3.5 3.5" /></svg>
      </button>
    </div>
  )
}

// A year of small month cards with the icons of what expires in each (the box takes the urgency colour, each icon its own). Tapping a month jumps to those cards.
function YearCalendar({ list, today, wide, year, onJump }) {
  return (
    <div style={{ border: '1px solid var(--cp-border)', borderRadius: 4, background: 'var(--cp-bg2)', padding: 8, marginBottom: 12, fontFamily: 'var(--cb-font-mono)' }}>
      <div key={year} className="cp-roster-fade" style={{ display: 'grid', gridTemplateColumns: `repeat(${wide ? 12 : 6}, minmax(0, 1fr))`, gap: 4 }}>
        {yearMonths(list, year).map((items, i) => {
          const now = today.startsWith(`${year}-${String(i + 1).padStart(2, '0')}`)
          const color = items.length ? COLOR[bandOf(items[0], today)] : null
          const Box = color ? 'button' : 'div'
          const what = `${items.length} due in ${MONTHS[i]} ${year}`
          return (
            <Box key={i} {...(color ? { type: 'button', onClick: () => onJump(items), 'aria-label': what, title: items.map(qualName).join(', ') } : {})} style={{
              minWidth: 0, minHeight: 52, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '4px 1px', borderRadius: 4, fontFamily: 'inherit',
              border: `1px solid ${color ?? (now ? 'var(--cp-txt)' : 'var(--cp-border)')}`, background: color ? `color-mix(in srgb, ${color} 12%, var(--cp-bg2))` : 'transparent', cursor: color ? 'pointer' : 'default',
            }}>
              <span style={{ fontSize: 9, letterSpacing: '0.06em', fontWeight: now ? 700 : 400, color: now ? 'var(--cp-txt)' : 'var(--cp-dim)' }}>{MONTHS[i].slice(0, 3).toUpperCase()}</span>
              <span style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 2 }}>
                {items.map(e => <ExpiryIcon key={e.id} name={iconFor(e)} size={15} />)}
              </span>
            </Box>
          )
        })}
      </div>
    </div>
  )
}

// Your own qualifications and their expiry dates (licence, medical, passport ...), typed in by hand, soonest first.
export default function ExpiryTab({ list, today, leavingId, files, onFile, onAdd, onUpdate, onRemove, slot, wide, animStyle }) {
  const [adding, setAdding] = useState(false) // the window is open, to add or to edit
  const [editId, setEditId] = useState(null) // the one being edited; null = a new one
  const [item, setItem] = useState('') // '' = not chosen yet
  const [custom, setCustom] = useState('')
  const [date, setDate] = useState('')
  const [never, setNever] = useState(false)
  const [error, setError] = useState('')
  const [pick, setPick] = useState(undefined) // the file chosen in the window: undefined = leave as it is, null = take it off
  const [stored, setStored] = useState(null) // the file it has on this device, once read
  const [asking, setAsking] = useState(null) // { file } = replace with it?, { file: null } = remove?
  const [busy, setBusy] = useState(false)
  const [viewing, setViewing] = useState(null) // the file opened from its thumbnail
  const fileRef = useRef(null)
  const visit = useRef(0) // which opening of the window a slow read belongs to
  const attached = pick === undefined ? !!files[editId] : !!pick
  const file = pick === undefined ? stored : pick
  // deleted from the window: it closes as the card goes
  useEffect(() => { if (leavingId && leavingId === editId) setAdding(false) }, [leavingId, editId])
  const [sort, setSort] = useState(() => { try { return localStorage.getItem(SORT_KEY) === 'name' ? 'name' : 'date' } catch (_) { return 'date' } })
  const pickSort = id => { setSort(id); try { localStorage.setItem(SORT_KEY, id) } catch (_) { /* private mode: for this visit only */ } }
  const sortAnim = useTransitionAnim(sort, SORTS.map(s => s[0]), animStyle)
  const listRef = useRef(null)
  const known = useRef(new Set(list.map(e => e.id))) // cards already shown: they do not pop again when they move
  useEffect(() => { known.current = new Set(list.map(e => e.id)) }, [list])
  // Cards that change place (one added, edited or removed) glide there. Their old places are read before React moves them.
  const places = () => {
    const box = listRef.current
    if (!box) return null
    const from = box.getBoundingClientRect()
    return { sort: box.dataset.sort, at: Object.fromEntries([...box.querySelectorAll('[data-exp]')].map(el => { const r = el.getBoundingClientRect(); return [el.dataset.exp, [r.left - from.left, r.top - from.top]] })) }
  }
  const before = useRef({ list, was: null })
  if (before.current.list !== list) before.current = { list, was: places() }
  useLayoutEffect(() => {
    const { was } = before.current
    before.current.was = null
    const ms = animDurationMs()
    const now = places()
    if (!was || !now || !ms || was.sort !== now.sort) return
    const box = listRef.current
    const scale = box.getBoundingClientRect().width / box.offsetWidth || 1 // app zoom: screen px to app px
    const spring = getComputedStyle(document.documentElement).getPropertyValue('--cb-spring').trim() || 'ease'
    for (const el of box.querySelectorAll('[data-exp]')) {
      const old = was.at[el.dataset.exp]
      if (!old || el.firstElementChild.getAnimations().length) continue // new, or popping in at its new place
      const [dx, dy] = old.map((v, i) => (v - now.at[el.dataset.exp][i]) / scale)
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: ms * 2.2, easing: spring })
    }
  }, [list])
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  // Jump and blink: to the first of the tapped cards if any of them is off screen, then each blinks twice.
  const jump = (items) => {
    const els = items.map(e => listRef.current.querySelector(`[data-exp="${e.id}"]`)).filter(Boolean)
    if (!els.length) return
    const top = document.querySelector('.cb-top-chrome')?.getBoundingClientRect().bottom ?? 0
    const hidden = els.some(el => { const r = el.getBoundingClientRect(); return r.top < Math.max(0, top) || r.bottom > window.innerHeight })
    const ms = animDurationMs()
    // the highest one on screen: with two columns the soonest is not always the highest
    const first = els.reduce((a, b) => (b.getBoundingClientRect().top < a.getBoundingClientRect().top ? b : a))
    if (hidden) first.scrollIntoView({ block: 'start', behavior: ms ? 'smooth' : 'auto' })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      for (const el of els) {
        el.classList.remove('cp-link-flash')
        void el.offsetWidth
        el.classList.add('cp-link-flash')
        el.addEventListener('animationend', ev => { if (ev.target === el) el.classList.remove('cp-link-flash') }, { once: true })
      }
    }, hidden && ms ? 450 : 0)
  }
  const sorted = sortByDate(list)
  // by date, two columns read down then across, split evenly (the left one takes the odd card)
  const half = wide ? Math.ceil(sorted.length / 2) : sorted.length
  const columns = [sorted.slice(0, half), sorted.slice(half)].filter(c => c.length)
  const card = e => <div key={e.id} data-exp={e.id}><Card e={e} today={today} leaving={leavingId === e.id} isNew={!known.current.has(e.id)} onEdit={edit} /></div>
  const fresh = () => { visit.current++; setPick(undefined); setStored(null); setBusy(false); setError(''); setAdding(true) }
  const edit = (e) => {
    const listed = EXPIRY_ITEMS.some(i => i.code === e.item)
    setEditId(e.id); setItem(listed ? e.item : OTHER); setCustom(listed ? '' : e.text); setDate(e.date); setNever(!e.date); fresh()
    if (!files[e.id]) return
    const mine = visit.current
    rosterDb.getMeta(fileKey(e.id)).catch(() => null).then(f => { if (mine === visit.current) setStored(f ?? {}) })
  }
  const open = () => { setEditId(null); setItem(''); setCustom(''); setDate(''); setNever(false); fresh() }
  // Attaching, replacing and removing take effect with ADD / SAVE, like the rest of the window.
  const readFile = async (file) => {
    const mine = visit.current
    setBusy(true); setError('')
    try {
      const ready = await prepareFile(file)
      if (mine === visit.current) setPick({ ...ready, name: file.name })
    } catch (e) { if (mine === visit.current) setError(e.message) }
    if (mine === visit.current) setBusy(false)
  }
  const chooseFile = (ev) => {
    const file = ev.target.files[0]
    ev.target.value = '' // the same file can be picked again
    if (!file) return
    if (attached) setAsking({ file })
    else readFile(file)
  }
  const confirmFile = () => {
    if (asking.file) readFile(asking.file)
    else setPick(null)
    setAsking(null)
  }
  const save = async () => {
    const picked = EXPIRY_ITEMS.find(i => i.code === item)
    const text = picked ? picked.name : custom
    const msg = item ? expiryError(text, date, never) : 'Choose a qualification.'
    setError(msg)
    if (msg) return
    const values = [text, never ? '' : date, picked?.code]
    let id = editId
    if (id) { known.current.delete(id); onUpdate(id, ...values) } // it pops in if its new date moves it
    else id = onAdd(...values)
    if (pick !== undefined) {
      const mine = visit.current
      setBusy(true)
      try { await onFile(id, pick && { type: pick.type, data: pick.data }) } catch (_) {
        // the qualification itself is saved: stay open on it, so the file can be tried again
        if (mine === visit.current) { setEditId(id); setBusy(false); setError('Saved, but this device could not store the file. It may be full.') }
        return
      }
      if (mine !== visit.current) return
      setBusy(false)
    }
    setAdding(false)
  }
  const [picked, setPicked] = useState(null) // the year chosen with the arrows; null = the one to open on
  const years = calendarYears(list, today)
  const year = picked === null ? years.open : Math.min(years.last, Math.max(years.first, picked))
  const arrow = (step, label, glyph, off) => (
    <button type="button" onClick={() => setPicked(year + step)} disabled={off} aria-label={label} className="cp-btn" style={{ boxShadow: 'var(--cp-key)', width: 28, height: 36, minWidth: 0, padding: 0, fontSize: 16, opacity: off ? 0.35 : 1 }}>{glyph}</button>
  )
  // `slot` = where the buttons go: the title bar on a phone, the tab row on bigger screens
  const addButton = (
    <button type="button" onClick={open} aria-label="Add a qualification" title="Add a qualification" className="cp-btn" style={{ boxShadow: 'var(--cp-key)', width: 36, height: 36, minWidth: 0, padding: 0, fontSize: 20, lineHeight: 1, color: 'var(--cp-acc)', borderColor: 'var(--cp-acc)', background: 'var(--cp-accdim)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
    </button>
  )
  const buttons = (
    <div style={{ display: 'flex', gap: 8 }}>
      <Fade show={list.length > 1}>
        <MenuChip ariaLabel="Sort qualifications" triggerStyle={{ width: 36, height: 36 }}
          trigger={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block', margin: 'auto' }}><path d="M8 4v16M4.5 16.5L8 20l3.5-3.5M16 20V4M12.5 7.5L16 4l3.5 3.5" /></svg>}
          items={SORTS.map(([id, label]) => ({ label: `${sort === id ? '✓' : '\u2003'} ${label}`, onClick: () => pickSort(id) }))} />
      </Fade>
      {addButton}
      <Fade show={list.length > 0} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        {arrow(-1, 'Previous year', '‹', year <= years.first)}
        <span style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 13, fontWeight: 700, letterSpacing: '0.08em', color: 'var(--cp-txt)' }}>{year}</span>
        {arrow(1, 'Next year', '›', year >= years.last)}
      </Fade>
    </div>
  )
  const title = item === OTHER ? custom.trim() || 'OTHER QUALIFICATION' : item ? qualName({ item }) : 'ADD A QUALIFICATION'
  const key = { boxShadow: 'var(--cp-key)', flex: 1, minWidth: 0, padding: '11px 4px', letterSpacing: '0.1em' }
  const footer = (
    <div style={{ marginTop: 16 }}>
      <Collapse open={!!error}><div key={error} role="alert" className="cp-roster-fade" style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 10.5, color: 'var(--cp-red)', paddingBottom: 10 }}>{error}</div></Collapse>
      <div style={{ display: 'flex', gap: 8 }}>
        {editId && <button type="button" onClick={() => onRemove(editId)} disabled={busy} aria-label={`Remove ${title}`} className="cp-btn" style={{ ...key, ...DANGER }}>DELETE</button>}
        <button type="button" onClick={() => setAdding(false)} className="cp-btn" style={key}>CANCEL</button>
        <button type="button" onClick={save} disabled={busy} className="cp-btn cp-primary" style={{ ...key, boxShadow: undefined }}>{editId ? 'SAVE' : 'ADD'}</button>
      </div>
    </div>
  )
  return (
    <div>
      {slot && createPortal(buttons, slot)}
      {list.length === 0
        ? <div key="empty" className="cp-roster-fade" style={{ fontFamily: 'var(--cb-font-body)', fontSize: 12, color: 'var(--cp-dim)', lineHeight: 1.6 }}>Nothing yet. Tap + to add a licence, medical or passport. Days left show here.</div>
        : (
          <div key="list" className={`cp-roster-fade${list.length === 1 && leavingId === list[0].id ? ' is-closing' : ''}`}>
            <YearCalendar list={list} today={today} wide={wide} year={year} onJump={jump} />
            <div key={sort} ref={listRef} data-sort={sort} className={sortAnim.className} style={{ ...sortAnim.style, display: 'grid', gridTemplateColumns: wide ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)', alignItems: 'start', gap: '10px 12px' }}>
              {sort === 'name' && [...list].sort((a, b) => qualName(a).localeCompare(qualName(b))).map(card)}
              {sort === 'date' && columns.map((column, i) => (
                <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
                  {GROUPS.map(([key, title]) => {
                    const items = column.filter(e => bandOf(e, today) === key)
                    if (!items.length) return null
                    return (
                      <div key={key} className={`cp-roster-fade${items.every(e => e.id === leavingId) ? ' is-closing' : ''}`}>
                        <Label style={{ color: key === 'none' ? 'var(--cp-muted)' : COLOR[key], fontWeight: 700 }}>● {title}</Label>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {items.map(card)}
                        </div>
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
      <Sheet open={adding} onClose={() => setAdding(false)} footer={footer}
        title={<span key={item} className="cp-roster-fade" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{item && <ExpiryIcon name={iconFor({ item, text: custom })} />}<span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{title}</span></span>}>
        {/* the gaps sit inside each fold, so nothing jumps when it is gone */}
        <Label style={{ marginTop: 8 }}>Qualification</Label>
        <div style={{ position: 'relative' }}>
          <Select value={item} onChange={v => { setItem(v); setError('') }} aria-label="What expires" className="cp-input" style={{ minWidth: 0, minHeight: 38, fontSize: 12, padding: '10px 8px', cursor: 'pointer' }}
            options={EXPIRY_OPTIONS} />
          <Fade show={!item} style={{ position: 'absolute', left: 9, top: 0, bottom: 0, display: 'flex', alignItems: 'center', fontSize: 12, color: 'var(--cp-dim)', pointerEvents: 'none' }}>Choose one</Fade>
        </div>
        <Collapse open={item === OTHER}><div style={{ paddingTop: 8 }}>
          <input className="cp-input" value={custom} onChange={e => { setCustom(e.target.value); setError('') }} placeholder="Name of the qualification" aria-label="What expires, in your words" maxLength={60} style={{ width: '100%', boxSizing: 'border-box', fontSize: 12, padding: '8px' }} />
        </div></Collapse>
        <Label style={{ marginTop: 18 }}>Expires</Label>
        <div className="cp-qual-when"><ModeStrip options={WHEN} value={never ? 'never' : 'date'} onChange={v => { setNever(v === 'never'); setError('') }} marginBottom={0} /></div>
        <Collapse open={!never}><div style={{ paddingTop: 8 }}>
          <DatePicker className="cp-input" style={{ fontSize: 12 }} value={date} onChange={v => { setDate(v); setError('') }} aria-label="Expiry date" />
          <Collapse open={!!date}><div key={date} className="cp-roster-fade" style={{ paddingTop: 6, fontSize: 11, color: date && COLOR[bandOf({ date }, today)] }}>{date && leftLine(daysLeft(date, today))}</div></Collapse>
        </div></Collapse>
        <Label style={{ marginTop: 18 }}>File (optional)</Label>
        {/* no `capture`: iPhone and iPad then offer the camera, the photo library and files */}
        <input ref={fileRef} type="file" accept="image/*,application/pdf" onChange={chooseFile} aria-label="Choose a file to attach" tabIndex={-1} style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }} />
        <Collapse open={!attached}>
          <button type="button" onClick={() => fileRef.current.click()} disabled={busy} className="cp-btn" style={{ boxShadow: 'var(--cp-key)', width: '100%', padding: '16px 10px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, border: '1px dashed var(--cp-acc)', borderRadius: 4, background: 'var(--cp-accdim)', color: 'var(--cp-acc)', fontFamily: 'var(--cb-font-mono)', fontSize: 11, letterSpacing: '0.1em', cursor: 'pointer' }}>
            <Clip />{busy ? 'PLEASE WAIT…' : 'ATTACH FILE'}
            <span style={{ fontFamily: 'var(--cb-font-body)', fontSize: 11, letterSpacing: 0, textTransform: 'none', color: 'var(--cp-dim)' }}>Photo, screenshot or PDF. Stays on this device.</span>
          </button>
        </Collapse>
        <Collapse open={attached}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 8, border: '1px solid var(--cp-border)', borderRadius: 4, background: 'var(--cp-bg2)' }}>
            <FileThumb file={file} onOpen={() => setViewing(file)} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 11, color: 'var(--cp-txt)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pick?.name || (file?.type === 'application/pdf' ? 'PDF' : file?.type ? 'Photo' : '\u00a0')}</div>
              <div style={{ fontFamily: 'var(--cb-font-body)', fontSize: 11, letterSpacing: 0, color: 'var(--cp-dim)', margin: '2px 0 10px' }}>Tap the picture to open it</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button type="button" onClick={() => fileRef.current.click()} disabled={busy} className="cp-btn" style={{ boxShadow: 'var(--cp-key)', fontSize: 10, padding: '7px 10px', minWidth: 0 }}>{busy ? 'WAIT…' : 'REPLACE'}</button>
                <button type="button" onClick={() => setAsking({ file: null })} disabled={busy} aria-label="Remove the attached file" className="cp-btn" style={{ boxShadow: 'var(--cp-key)', fontSize: 10, padding: '7px 10px', minWidth: 0, ...DANGER }}>REMOVE</button>
              </div>
            </div>
          </div>
        </Collapse>
      </Sheet>
      <ConfirmDeleteModal open={!!asking} title={asking?.file ? 'REPLACE THE CURRENT FILE?' : 'REMOVE THE FILE?'} name={asking?.file?.name} action={asking?.file ? 'Replace' : 'Remove'}
        note={`Takes effect when you tap ${editId ? 'SAVE' : 'ADD'}.`} onConfirm={confirmFile} onCancel={() => setAsking(null)} />
      <Sheet large open={!!viewing} onClose={() => setViewing(null)} title={title} maxWidth={760}>
        {viewing && <FileViewer file={viewing} name={title} />}
      </Sheet>
    </div>
  )
}
