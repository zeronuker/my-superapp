import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import DatePicker from '@brand/DatePicker'
import Select from '@brand/Select'
import ExpiryIcon from './ExpiryIcon'
import { EXPIRY_ITEMS, EXPIRY_OPTIONS, OTHER, qualName, iconFor } from '../../../utils/expiryItems'
import { daysLeft, band, expiryError, leftLine, leftShort, timeline, calendarYears, yearMonths } from '../../../utils/expiry'
import { MONTHS } from '../../../utils/rosterMonths'
import { shortDate } from '../rosterUi'
import { animDurationMs } from '../../../useTransitionAnim'
import PageSwitch from '../../../components/PageSwitch'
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
import { wirePaths } from '../../../utils/expiryWires'

const mono = 'var(--cb-font-mono)'
const COLOR = { green: 'var(--cp-green)', amber: 'var(--cp-yellow)', red: 'var(--cp-red)', expired: 'var(--cp-red)', none: 'var(--cp-border2)' }

const DANGER = { border: '1px solid var(--cb-danger)', background: 'color-mix(in srgb, var(--cb-danger) 10%, var(--cb-surface-2))', color: 'var(--cb-danger)' }
const SORTS = [['date', 'Earliest expiry'], ['name', 'A–Z']]
const SORT_KEY = 'cp_roster_quals_sort'
const WHEN = [{ id: 'date', label: 'ON A DATE' }, { id: 'never', label: 'NEVER' }]

const bandOf = (e, today) => (e.date ? band(daysLeft(e.date, today)) : 'none')

const Clip = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" /></svg>
)

const whenOf = e => (e.date ? `${shortDate(e.date)} ${e.date.slice(0, 4)}` : 'No expiry')
const inkOf = (e, today) => (e.date ? COLOR[bandOf(e, today)] : 'var(--cp-dim)')

// One side of the border in the urgency colour. No `border` shorthand: React would lose that side on a re-render.
const edged = (color, side) => ({
  borderStyle: 'solid', borderWidth: side === 'top' ? '4px 1px 1px' : '1px 1px 1px 4px',
  borderColor: side === 'top' ? `${color} var(--cp-border) var(--cp-border)` : `var(--cp-border) var(--cp-border) var(--cp-border) ${color}`,
  borderRadius: 4, background: 'var(--cp-bg2)', color: 'var(--cp-txt)',
  width: '100%', minWidth: 0, boxSizing: 'border-box', textAlign: 'left', fontFamily: mono,
})

// `isNew`: it pops in (one just added or edited); `still` is how it arrives otherwise.
function Entry({ leaving, isNew, still, children }) {
  const [pops] = useState(isNew)
  return <div className={leaving ? 'cp-roster-pop is-closing' : pops ? 'cp-roster-pop' : still} style={{ height: '100%' }}>{children}</div>
}

const TOOL = { boxShadow: 'var(--cp-key)', width: 28, height: 28, minWidth: 0, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }

// The paperclip (only with a file) and the pencil, laid over a card: a button cannot hold other buttons.
function Tools({ name, hasFile, onView, onEdit, style }) {
  return (
    <span style={{ position: 'absolute', display: 'flex', alignItems: 'center', gap: 4, ...style }}>
      <Fade show={hasFile}>
        <button type="button" onClick={onView} aria-label={`View the file for ${name}`} title="View file" className="cp-btn" style={TOOL}><Clip size={14} /></button>
      </Fade>
      <button type="button" onClick={onEdit} aria-label={`Edit ${name}`} title="Edit" className="cp-btn" style={TOOL}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20l1-4.5L16.5 4 20 7.5 8.5 19zM14 6.5l3.5 3.5" /></svg>
      </button>
    </span>
  )
}

// One of the two most urgent, large. As on a row, only the pencil opens it: the card itself is not pressable.
function NextUp({ e, today, onEdit, hasFile, onView }) {
  const days = daysLeft(e.date, today)
  const name = qualName(e)
  const unit = `${Math.abs(days) === 1 ? 'DAY' : 'DAYS'}${days < 0 ? ' AGO' : ''}`
  return (
    <div style={{ position: 'relative', height: '100%' }}>
    <div style={{ ...edged(inkOf(e, today), 'top'), display: 'flex', flexDirection: 'column', height: '100%', padding: 10 }}>
      <span style={{ minHeight: 28, display: 'flex', alignItems: 'center', fontSize: 10, letterSpacing: '0.12em', color: 'var(--cp-dim)' }}>{days < 0 ? 'EXPIRED' : 'NEXT UP'}</span>
      <span style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.3, color: inkOf(e, today) }}>{Math.abs(days)}<span style={{ fontSize: 10, marginLeft: 5 }}>{unit}</span></span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
        <ExpiryIcon name={iconFor(e)} size={18} />
        <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{name}</span>
      </span>
      <span style={{ fontSize: 10, color: 'var(--cp-dim)', marginTop: 2 }}>{whenOf(e)}</span>
    </div>
    <Tools name={name} hasFile={hasFile} onView={() => onView(e)} onEdit={() => onEdit(e)} style={{ top: 14, right: 9 }} />
    </div>
  )
}

// `edge`: its urgency colour down the left side, for the A–Z list where no coloured block says it.
function Row({ e, today, onEdit, edge, hasFile, onView }) {
  const name = qualName(e)
  const left = e.date ? leftShort(daysLeft(e.date, today)) : '∞'
  const color = e.date ? inkOf(e, today) : COLOR.none
  // the days-left label drops under the name where a narrow phone has no room beside it
  return (
    <div style={{ position: 'relative' }}>
    <div style={{ ...edged(edge ? color : 'var(--cp-border)', 'left'), ...(edge ? null : { borderWidth: 1 }), display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 10px', padding: `9px ${hasFile ? 76 : 44}px 9px 10px` }}>
      <ExpiryIcon name={iconFor(e)} size={18} />
      <span style={{ flex: '1 1 110px', minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 12, overflowWrap: 'anywhere' }}>{name}</span>
        <span style={{ display: 'block', fontSize: 10, color: 'var(--cp-dim)', marginTop: 2 }}>{whenOf(e)}</span>
      </span>
      <span style={{ fontSize: e.date ? 12 : 24, lineHeight: e.date ? undefined : 1, fontWeight: 700, borderRadius: 4, padding: e.date ? '3px 8px' : '0 4px', background: e.date ? color : 'none', color: e.date ? 'var(--cp-bg)' : 'var(--cp-muted)', whiteSpace: 'nowrap', marginLeft: 'auto' }}>{left}</span>
    </div>
    <Tools name={name} hasFile={hasFile} onView={() => onView(e)} onEdit={() => onEdit(e)} style={{ top: 0, bottom: 0, right: 8 }} />
    </div>
  )
}

const monthName = key => MONTHS[Number(key.slice(5)) - 1]
const monthKey = (year, i) => `${year}-${String(i + 1).padStart(2, '0')}`
const fadeTo = dim => ({ opacity: dim ? 0.2 : 1, transition: 'opacity var(--cp-dur) var(--cb-ease)' })

// A year of small month boxes with the icons of what expires in each, the box in its urgency colour. A tap picks that month out.
// The boxes are opaque and above the lines, so a line from the first row of two passes behind the second.
function YearCalendar({ months, today, wide, year, rowGap, focus, onTap }) {
  return (
    <div key={year} data-cals className="cp-roster-fade" style={{ display: 'grid', gridTemplateColumns: `repeat(${wide ? 12 : 6}, minmax(0, 1fr))`, columnGap: 4, rowGap, fontFamily: mono }}>
      {months.map((items, i) => {
        const key = monthKey(year, i)
        const now = today.startsWith(key)
        const color = items.length ? COLOR[bandOf(items[0], today)] : null
        const Box = color ? 'button' : 'div'
        const what = `${items.length} due in ${MONTHS[i]} ${year}`
        return (
          // the backing stays solid while its box fades, so no line shows through
          <div key={i} style={{ position: 'relative', zIndex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', borderRadius: 4, background: 'var(--cp-bg)' }}>
            <Box {...(color ? { type: 'button', onClick: () => onTap(key), 'data-cal': key, 'aria-label': what, 'aria-pressed': focus === key, title: items.map(qualName).join(', ') } : {})} style={{
              flex: 1, minWidth: 0, minHeight: 52, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '4px 1px', borderRadius: 4, fontFamily: 'inherit',
              border: color ? `2px solid ${color}` : `1px solid ${now ? 'var(--cp-txt)' : 'var(--cp-border)'}`, background: color ? `color-mix(in srgb, ${color} 16%, var(--cp-bg))` : 'var(--cp-bg)',
              color: color || now ? 'var(--cp-txt)' : 'var(--cp-dim)', cursor: color ? 'pointer' : 'default', ...fadeTo(focus && focus !== key),
            }}>
              <span style={{ fontSize: 9, letterSpacing: '0.06em', fontWeight: color || now ? 700 : 400 }}>{MONTHS[i].slice(0, 3).toUpperCase()}</span>
              <span style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 2 }}>
                {items.map(e => <ExpiryIcon key={e.id} name={iconFor(e)} size={15} />)}
              </span>
            </Box>
          </div>
        )
      })}
    </div>
  )
}

// The lines from the calendar's months to their cards. Measured off the screen after every change, and followed while cards glide.
// It must sit directly in the box that holds the calendar ([data-cals]) and the columns ([data-col]). `lines`: the one that turns
// lowest first. The first column's lanes run on its right, the second's on its left, so with two columns they all sit in the middle.
function Wires({ lines, step, inset }) {
  const svg = useRef(null)
  useLayoutEffect(() => {
    const root = svg.current.parentElement
    const draw = () => {
      const from = root.getBoundingClientRect()
      const scale = from.width / root.offsetWidth || 1 // app zoom: screen px to app px
      const rect = el => { const r = el.getBoundingClientRect(); return { left: (r.left - from.left) / scale, right: (r.right - from.left) / scale, top: (r.top - from.top) / scale, bottom: (r.bottom - from.top) / scale } }
      const found = lines.flatMap(({ id, key, side, at }) => {
        const month = root.querySelector(`[data-cal="${key}"]`)
        const column = root.querySelector(`[data-col="${side}"]`)
        const dir = side ? -1 : 1
        const facing = box => (side ? box.left : box.right)
        const targets = [...(column?.querySelectorAll(`[data-wire="${key}"]`) ?? [])].map(el => {
          const r = rect(el)
          return { x: facing(rect(el.dataset.head ? el.parentElement : el)), y: (r.top + r.bottom) / 2 } // a month's heading: to its block's edge
        })
        if (!month || !targets.length) return []
        const box = rect(month)
        return [{ id, dir, x: (box.left + box.right) / 2 + side * 3, bottom: box.bottom, lane: facing(rect(column)) + dir * (inset + at * step), targets }]
      })
      const paths = wirePaths(found, rect(root.querySelector('[data-cals]')).bottom, step)
      found.forEach((wire, i) => {
        const [halo, line, arrows, dot] = svg.current.querySelector(`[data-line="${wire.id}"]`).children
        halo.setAttribute('d', paths[i])
        line.setAttribute('d', paths[i])
        arrows.setAttribute('d', wire.targets.map(t => `M${t.x} ${t.y}l${7 * wire.dir} -4.5v9z`).join(''))
        dot.setAttribute('cx', wire.x)
        dot.setAttribute('cy', wire.bottom)
      })
    }
    let frame = 0
    const until = performance.now() + animDurationMs() * 3 + 400
    const follow = () => { draw(); if (performance.now() < until) frame = requestAnimationFrame(follow) }
    follow()
    const watch = new ResizeObserver(draw)
    watch.observe(root)
    return () => { cancelAnimationFrame(frame); watch.disconnect() }
  })
  return (
    <svg ref={svg} aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none', zIndex: 0 }}>
      {lines.map(l => (
        <g key={l.id} data-line={l.id} className={`cp-roster-fade${l.closing ? ' is-closing' : ''}`} style={fadeTo(l.dim)}>
          <path fill="none" stroke="var(--cp-bg)" strokeWidth="6" />
          <path className="cp-wire" pathLength="1" fill="none" stroke={l.color} strokeWidth="2.5" />
          <path fill={l.color} />
          <circle r="3.5" fill={l.color} />
        </g>
      ))}
    </svg>
  )
}

// In date order, cut where half the cards are: read down the first column, then down the second.
function halves(blocks) {
  const total = blocks.reduce((n, g) => n + g.items.length, 0)
  let seen = 0
  const cut = blocks.findIndex(g => (seen += g.items.length) >= total / 2) + 1
  return [blocks.slice(0, cut), blocks.slice(cut)]
}

// Your own qualifications and their expiry dates (licence, medical, passport ...), typed in by hand, soonest first.
export default function ExpiryTab({ list, today, leavingId, files, onFile, onAdd, onUpdate, onRemove, slot, wide }) {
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
  const [viewing, setViewing] = useState(null) // the file opened from its thumbnail or a paperclip
  const [viewName, setViewName] = useState('') // its title; kept while the window closes
  const [sort, setSort] = useState(() => { try { return localStorage.getItem(SORT_KEY) === 'name' ? 'name' : 'date' } catch (_) { return 'date' } })
  const pickSort = id => { setSort(id); try { localStorage.setItem(SORT_KEY, id) } catch (_) { /* private mode: for this visit only */ } }
  const [focus, setFocus] = useState(null) // the month ('YYYY-MM') picked out; the rest fades
  const fileRef = useRef(null)
  const visit = useRef(0) // which opening of the window a slow read belongs to
  const attached = pick === undefined ? !!files[editId] : !!pick
  const file = pick === undefined ? stored : pick
  // deleted from the window: it closes as the card goes
  useEffect(() => { if (leavingId && leavingId === editId) setAdding(false) }, [leavingId, editId])
  const listRef = useRef(null)
  const known = useRef(new Set(list.map(e => e.id))) // cards already shown: they do not pop again when they move
  useEffect(() => { known.current = new Set(list.map(e => e.id)) }, [list])
  // Cards that change place (one added, edited or removed, or another sort) glide there. Their old places are read before React moves them.
  const places = () => {
    const box = listRef.current
    if (!box) return null
    const from = box.getBoundingClientRect()
    return { at: Object.fromEntries([...box.querySelectorAll('[data-exp]')].map(el => { const r = el.getBoundingClientRect(); return [el.dataset.exp, [r.left - from.left, r.top - from.top]] })) }
  }
  const before = useRef({ list, sort, was: null })
  if (before.current.list !== list || before.current.sort !== sort) before.current = { list, sort, was: places() }
  useLayoutEffect(() => {
    const { was } = before.current
    before.current.was = null
    const ms = animDurationMs()
    const now = places()
    if (!was || !now || !ms) return
    const box = listRef.current
    const scale = box.getBoundingClientRect().width / box.offsetWidth || 1 // app zoom: screen px to app px
    const spring = getComputedStyle(document.documentElement).getPropertyValue('--cb-spring').trim() || 'ease'
    for (const el of box.querySelectorAll('[data-exp]')) {
      const old = was.at[el.dataset.exp]
      if (!old || el.firstElementChild.getAnimations().length) continue // new, or popping in at its new place
      const [dx, dy] = old.map((v, i) => (v - now.at[el.dataset.exp][i]) / scale)
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: ms * 2.2, easing: spring })
    }
  }, [list, sort])
  const view = timeline(list, today)
  const gone = items => items.every(e => e.id === leavingId)
  const entry = (e, still, children) => <Entry leaving={leavingId === e.id} isNew={!known.current.has(e.id)} still={still}>{children}</Entry>
  const fresh = () => { visit.current++; setPick(undefined); setStored(null); setBusy(false); setError(''); setAdding(true) }
  const edit = (e) => {
    const listed = EXPIRY_ITEMS.some(i => i.code === e.item)
    setEditId(e.id); setItem(listed ? e.item : OTHER); setCustom(listed ? '' : e.text); setDate(e.date); setNever(!e.date); fresh()
    if (!files[e.id]) return
    const mine = visit.current
    rosterDb.getMeta(fileKey(e.id)).catch(() => null).then(f => { if (mine === visit.current) setStored(f ?? {}) })
  }
  const open = () => { setEditId(null); setItem(''); setCustom(''); setDate(''); setNever(false); fresh() }
  const openFile = e => rosterDb.getMeta(fileKey(e.id)).catch(() => null).then(f => {
    if (!f) return edit(e) // it cannot be read: the edit window, where it can be attached again
    setViewName(qualName(e)); setViewing(f)
  })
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
  const months = yearMonths(list, year)
  const focused = focus?.startsWith(`${year}-`) && list.some(e => e.date.startsWith(focus)) ? focus : null
  const tap = key => {
    setFocus(focused === key ? null : key)
    if (focused === key) return
    const el = listRef.current.querySelector(`[data-wire="${key}"]`)
    const shown = el?.dataset.head ? el.parentElement : el // a month's heading: bring its whole block into view
    shown?.scrollIntoView({ block: 'nearest', behavior: animDurationMs() ? 'smooth' : 'auto' })
  }
  const blocks = [
    { key: 'expired', title: 'EXPIRED', color: COLOR.expired, items: view.expired },
    ...view.months.map(({ key, items }) => {
      const coming = items.filter(e => e.date >= today)
      return { key, month: key, title: `${monthName(key).slice(0, 3).toUpperCase()} ${key.slice(0, 4)}`, color: coming.length ? inkOf(coming[0], today) : null, items: coming }
    }),
    { key: 'later', title: 'LATER', color: 'var(--cp-muted)', items: view.later },
    { key: 'never', title: 'NO EXPIRY', color: 'var(--cp-dim)', items: view.never },
  ].filter(g => g.items.length)
  const byName = [...list].sort((a, b) => qualName(a).localeCompare(qualName(b)))
  const mid = wide ? Math.ceil(byName.length / 2) : byName.length
  const columns = (sort === 'name'
    ? [byName.slice(0, mid), byName.slice(mid)].map((items, i) => (items.length ? [{ key: `name${i}`, flat: true, items }] : []))
    : wide ? halves(blocks) : [blocks]
  ).filter(column => column.length)
  // one line for each month a column holds; `at` = its lane, counted out from the column
  const perColumn = columns.map((column, side) => months.flatMap((items, i) => {
    const key = monthKey(year, i)
    const here = column.flatMap(g => g.items).filter(e => e.date.startsWith(key))
    return here.length ? [{ id: `${key}-${side}`, key, side, color: COLOR[bandOf(items[0], today)], dim: !!focused && focused !== key, closing: gone(here) }] : []
  }).map((line, at) => ({ ...line, at })))
  // the first turns lowest: the first column soonest first, then the second soonest last, so lines cross only just under the calendar
  const lines = [...(perColumn[0] ?? []), ...[...(perColumn[1] ?? [])].reverse()]
  const step = wide ? 7 : 5 // between two lines
  const inset = wide ? 14 : 10 // from a column to its first lane
  const firstRow = wide ? 0 : lines.filter(l => Number(l.key.slice(5)) <= 6).length // on two rows: the lines that turn between them
  const twoCols = columns.length === 2
  // A card with no month heading of its own gets the line itself.
  const card = (e, { headed, blockDim, edge }) => (
    <div key={e.id} data-exp={e.id} data-wire={!headed && e.date.startsWith(`${year}-`) ? e.date.slice(0, 7) : undefined}
      style={{ position: 'relative', zIndex: 1, ...fadeTo(focused && !blockDim && !e.date.startsWith(focused)) }}>
      {entry(e, undefined, <Row e={e} today={today} onEdit={edit} edge={edge} hasFile={!!files[e.id]} onView={openFile} />)}
    </div>
  )
  const group = g => {
    if (g.flat) return <div key={g.key} className="cp-roster-fade" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{g.items.map(e => card(e, { edge: true }))}</div>
    const wire = g.month?.startsWith(`${year}-`) ? g.month : null
    const blockDim = !!focused && !g.items.some(e => e.date.startsWith(focused))
    const Head = wire ? 'button' : 'div'
    return (
      <div key={g.key} className={`cp-roster-fade${gone(g.items) ? ' is-closing' : ''}`} style={{ border: `2px solid ${g.color}`, borderRadius: 4, background: `color-mix(in srgb, ${g.color} 10%, var(--cp-bg))`, padding: '0 6px 6px', marginBottom: 10, ...fadeTo(blockDim) }}>
        <Head {...(wire ? { type: 'button', onClick: () => tap(wire), 'data-wire': wire, 'data-head': true, 'aria-pressed': focused === wire } : {})} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', height: 30, padding: '0 2px', border: 'none', background: 'none', color: g.color, fontFamily: mono, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', cursor: wire ? 'pointer' : 'default' }}>
          <span>{g.title}</span><span>{g.items.length}</span>
        </Head>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{g.items.map(e => card(e, { headed: !!wire, blockDim }))}</div>
      </div>
    )
  }
  const arrow = (step, label, glyph, off) => (
    <button type="button" onClick={() => setPicked(year + step)} disabled={off} aria-label={label} className="cp-btn" style={{ boxShadow: 'var(--cp-key)', width: 28, height: 36, minWidth: 0, padding: 0, fontSize: 16, opacity: off ? 0.35 : 1 }}>{glyph}</button>
  )
  // `slot` = where the sort, add button and year go: the title bar on a phone, the tab row on bigger screens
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
            {view.next.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${view.next.length}, minmax(0, 1fr))`, gap: 8, marginBottom: 14 }}>
                {view.next.map(e => <div key={e.id} style={{ minWidth: 0 }}>{entry(e, 'cp-roster-fade', <NextUp e={e} today={today} onEdit={edit} hasFile={!!files[e.id]} onView={openFile} />)}</div>)}
              </div>
            )}
            <PageSwitch pageKey={year}>
            <div style={{ position: 'relative', isolation: 'isolate' }}>
              <Wires lines={lines} step={step} inset={inset} />
              <YearCalendar months={months} today={today} wide={wide} year={year} rowGap={wide ? 4 : firstRow * step + 12} focus={focused} onTap={tap} />
              <div ref={listRef} style={{ display: 'flex', alignItems: 'flex-start', marginTop: (lines.length - firstRow) * step + 14, columnGap: lines.length ? (lines.length - 1) * step + inset * 2 : 8, marginRight: !twoCols && lines.length ? lines.length * step + 14 : 0 }}>
                {columns.map((column, side) => <div key={side} data-col={side} style={{ flex: 1, minWidth: 0 }}>{column.map(group)}</div>)}
              </div>
            </div>
            </PageSwitch>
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
            <FileThumb file={file} onOpen={() => { setViewName(title); setViewing(file) }} />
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
      <Sheet large open={!!viewing} onClose={() => setViewing(null)} title={viewName} maxWidth={760}>
        {viewing && <FileViewer file={viewing} name={viewName} />}
      </Sheet>
    </div>
  )
}
