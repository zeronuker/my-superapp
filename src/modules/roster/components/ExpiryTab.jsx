import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import DatePicker from '@brand/DatePicker'
import Select from '@brand/Select'
import ExpiryIcon from './ExpiryIcon'
import { EXPIRY_ITEMS, EXPIRY_OPTIONS, OTHER, qualName, iconFor } from '../../../utils/expiryItems'
import { daysLeft, band, yearShare, sortByDate, expiryError, leftText, calendarYears, yearMonths } from '../../../utils/expiry'
import { MONTHS } from '../../../utils/rosterMonths'
import { shortDate } from '../rosterUi'
import { animDurationMs, useTransitionAnim } from '../../../useTransitionAnim'
import { Label, Fade } from './ui'
import Sheet from './Sheet'
import Collapse from '../../../components/Collapse'
import { MenuChip } from '../../../components/LinkChips'

const mono = 'var(--cb-font-mono)'
const COLOR = { green: 'var(--cp-green)', amber: 'var(--cp-yellow)', red: 'var(--cp-red)', expired: 'var(--cp-red)', none: 'var(--cp-border2)' }
const GROUPS = [['expired', 'EXPIRED'], ['red', 'WITHIN 30 DAYS'], ['amber', 'WITHIN 90 DAYS'], ['green', 'ALL GOOD'], ['none', 'NO EXPIRY']]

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

// `isNew`: it pops in (one just added or edited); the others are simply there.
function Card({ e, today, leaving, isNew, onEdit, onRemove }) {
  const [pops] = useState(isNew)
  const color = COLOR[bandOf(e, today)]
  const name = qualName(e)
  return (
    <div className={leaving ? 'cp-roster-pop is-closing' : pops ? 'cp-roster-pop' : undefined} style={{
      display: 'grid', gridTemplateColumns: '46px minmax(0, 1fr) 28px 28px', alignItems: 'center', gap: 10, padding: '8px 10px',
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
      <button onClick={() => onRemove(e.id)} aria-label={`Remove ${name}`} className="cp-btn" style={{ width: 28, height: 28, minWidth: 0, padding: 0, boxShadow: 'var(--cp-key)', border: '1px solid color-mix(in srgb, var(--cp-red) 40%, transparent)', background: 'color-mix(in srgb, var(--cp-red) 10%, var(--cb-surface-2))', color: 'var(--cp-red)', fontSize: 12, lineHeight: 1, flexShrink: 0 }}>✕</button>
    </div>
  )
}

// A year of small month cards with the icons of what expires in each (the box takes the urgency colour, each icon its own). Tapping a month jumps to those cards.
function YearCalendar({ list, today, wide, onJump }) {
  const { first, last, open } = calendarYears(list, today)
  const [picked, setPicked] = useState(null) // the year chosen with the arrows; null = the one to open on
  const year = picked === null ? open : Math.min(last, Math.max(first, picked))
  const arrow = (step, label, glyph, off) => (
    <button type="button" onClick={() => setPicked(year + step)} disabled={off} aria-label={label} className="cp-btn" style={{ boxShadow: 'var(--cp-key)', width: 34, height: 28, minWidth: 0, padding: 0, fontSize: 16, opacity: off ? 0.35 : 1 }}>{glyph}</button>
  )
  return (
    <div style={{ border: '1px solid var(--cp-border)', borderRadius: 4, background: 'var(--cp-bg2)', padding: 8, marginBottom: 12, fontFamily: 'var(--cb-font-mono)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, marginBottom: 8 }}>
        {arrow(-1, 'Previous year', '‹', year <= first)}
        <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.2em', color: 'var(--cp-txt)' }}>{year}</span>
        {arrow(1, 'Next year', '›', year >= last)}
      </div>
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
export default function ExpiryTab({ list, today, leavingId, onAdd, onUpdate, onRemove, slot, wide, animStyle }) {
  const [adding, setAdding] = useState(false) // the window is open, to add or to edit
  const [editId, setEditId] = useState(null) // the one being edited; null = a new one
  const [item, setItem] = useState(EXPIRY_ITEMS[0].code)
  const [custom, setCustom] = useState('')
  const [date, setDate] = useState('')
  const [never, setNever] = useState(false)
  const [error, setError] = useState('')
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
  const card = e => <div key={e.id} data-exp={e.id}><Card e={e} today={today} leaving={leavingId === e.id} isNew={!known.current.has(e.id)} onEdit={edit} onRemove={onRemove} /></div>
  const edit = (e) => {
    const listed = EXPIRY_ITEMS.some(i => i.code === e.item)
    setEditId(e.id); setItem(listed ? e.item : OTHER); setCustom(listed ? '' : e.text); setDate(e.date); setNever(!e.date); setError(''); setAdding(true)
  }
  const open = () => { setEditId(null); setCustom(''); setDate(''); setNever(false); setError(''); setAdding(true) }
  const save = () => {
    const picked = EXPIRY_ITEMS.find(i => i.code === item)
    const text = picked ? picked.name : custom
    const msg = expiryError(text, date, never)
    setError(msg)
    if (msg) return
    const values = [text, never ? '' : date, picked?.code]
    if (editId) { known.current.delete(editId); onUpdate(editId, ...values) } // it pops in if its new date moves it
    else onAdd(...values)
    setAdding(false)
  }
  // `slot` = where the buttons go: the title bar on a phone, the tab row on bigger screens
  const addButton = (
    <button type="button" onClick={open} aria-label="Add a qualification" title="Add a qualification" className="cp-btn" style={{ boxShadow: 'var(--cp-key)', width: 36, height: 36, minWidth: 0, padding: 0, fontSize: 20, lineHeight: 1, color: 'var(--cp-acc)', borderColor: 'var(--cp-acc)', background: 'var(--cp-accdim)' }}>+</button>
  )
  const buttons = (
    <div style={{ display: 'flex', gap: 8 }}>
      <Fade show={list.length > 1}>
        <MenuChip ariaLabel="Sort qualifications" triggerStyle={{ width: 36, height: 36 }}
          trigger={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block', margin: 'auto' }}><path d="M8 4v16M4.5 16.5L8 20l3.5-3.5M16 20V4M12.5 7.5L16 4l3.5 3.5" /></svg>}
          items={SORTS.map(([id, label]) => ({ label: `${sort === id ? '✓' : '\u2003'} ${label}`, onClick: () => pickSort(id) }))} />
      </Fade>
      {addButton}
    </div>
  )
  return (
    <div>
      {slot && createPortal(buttons, slot)}
      {list.length === 0
        ? <div key="empty" className="cp-roster-fade" style={{ fontFamily: 'var(--cb-font-body)', fontSize: 12, color: 'var(--cp-dim)', lineHeight: 1.6 }}>Nothing yet. Tap + to add a licence, medical or passport. Days left show here.</div>
        : (
          <div key="list" className={`cp-roster-fade${list.length === 1 && leavingId === list[0].id ? ' is-closing' : ''}`}>
            <YearCalendar list={list} today={today} wide={wide} onJump={jump} />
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
      <Sheet open={adding} onClose={() => setAdding(false)} title={editId ? 'EDIT QUALIFICATION' : 'ADD A QUALIFICATION'}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Select value={item} onChange={v => { setItem(v); setError('') }} aria-label="What expires" style={{ minWidth: 0, width: '100%', fontSize: 12, padding: '8px', background: 'var(--cp-bginput)', border: '1px solid var(--cp-border)', borderRadius: 4, color: 'var(--cp-txt)', fontFamily: 'var(--cb-font-mono)', outline: 'none', cursor: 'pointer' }}
            options={EXPIRY_OPTIONS} />
          {/* the row gap sits inside each fold, so nothing jumps when it is gone */}
          <Collapse open={item === OTHER} style={{ marginTop: -10 }}><div style={{ paddingTop: 10 }}>
            <input className="cp-input" value={custom} onChange={e => { setCustom(e.target.value); setError('') }} placeholder="Name of the qualification" aria-label="What expires, in your words" maxLength={60} style={{ width: '100%', boxSizing: 'border-box', fontSize: 12, padding: '8px' }} />
          </div></Collapse>
          <Collapse open={!never} style={{ marginTop: -10 }}><div style={{ paddingTop: 10 }}><DatePicker className="cp-input" style={{ fontSize: 12 }} value={date} onChange={v => { setDate(v); setError('') }} aria-label="Expiry date" /></div></Collapse>
          <button type="button" onClick={() => { setNever(n => !n); setError('') }} aria-pressed={never} className={`cp-btn${never ? ' active' : ''}`} style={{ boxShadow: 'var(--cp-key)', letterSpacing: '0.1em' }}>{never ? '✓ ' : ''}NO EXPIRY</button>
          <Fade show={error} role="alert" style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 10.5, color: 'var(--cp-red)' }}>{error}</Fade>
          <button type="button" onClick={save} className="cp-btn cp-primary" style={{ letterSpacing: '0.1em' }}>{editId ? 'SAVE' : 'ADD'}</button>
        </div>
      </Sheet>
    </div>
  )
}
