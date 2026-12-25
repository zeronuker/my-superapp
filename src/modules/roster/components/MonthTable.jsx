import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import PixelAvatar from './PixelAvatar'
import Collapse from '../../../components/Collapse'
import { liveColumn, ProgressBar } from './CrewList'
import { animDurationMs } from '../../../useTransitionAnim'
import { dayView, jumpDate, cellColorKind, firstName } from '../../../utils/rosterCompare'
import { KIND_COLOR, dowOf, dayNum, blockText, shortDate, masterChip, monthLabel } from '../rosterUi'

const mono = 'var(--cb-font-mono)'

const LEAVING = ' cp-roster-fade is-closing' // a column on its way out

// height of the soft fade under the sticky header (.cp-roster-head::after), and the space above the first row
const FADE = 8

// Puts `el` FADE px under the sticky header, so the fade never covers it. A correction loop on measured rects: under the app's CSS zoom iPad Safari
// scales offsetTop and scroll units, so no unit is trusted.
function settle(box, head, el) {
  for (let i = 0; i < 6; i++) {
    const gap = el.getBoundingClientRect().top - head.getBoundingClientRect().bottom - FADE
    if (Math.abs(gap) < 1) return
    box.scrollTop += gap
  }
}

// "LAYOVER XXX" and "DH AAA-BBB" labels show as chips.
function label(line) {
  const chip = (text, color) => <span style={{ ...masterChip(color), maxWidth: '100%', boxSizing: 'border-box', overflow: 'hidden', textOverflow: 'ellipsis' }}>{text}</span>
  if (line.startsWith('LAYOVER ')) return chip(line, KIND_COLOR.layover)
  if (/^DH [A-Z]{3}-/.test(line)) return chip(line, 'var(--cp-dim)')
  return line
}

// `narrow`: three short lines in small type, nothing wrapping.
function Block({ rec, cell, blank, master, big, narrow, leaving, onOpen }) {
  const color = KIND_COLOR[cellColorKind(cell)]
  const [top, ...rest] = blank ? ['NO ROSTER'] : blockText(rec, cell, narrow)
  const tappable = cell.duties.length > 0 || cell.kind === 'layover'
  const common = {
    display: 'block', width: '100%', minWidth: 0, textAlign: 'left', borderRadius: 4, fontFamily: mono, cursor: tappable ? 'pointer' : 'default', overflow: 'hidden',
    padding: narrow ? (big ? '10px 3px 10px 5px' : '5px 3px 5px 5px') : big ? '12px 12px' : master ? '8px 10px' : '6px 8px',
    minHeight: big ? 74 : narrow ? 56 : master ? 46 : 38,
  }
  const style = master
    ? { ...common, background: `color-mix(in srgb, ${color} ${cell.busy ? 42 : 28}%, var(--cp-bg2))`, border: '1px solid transparent', borderLeft: `${narrow ? 4 : 5}px solid ${color}`, color: 'var(--cp-txt)' }
    : cell.kind === 'none'
      ? { ...common, background: 'transparent', border: '1px solid var(--cp-border)', color: 'var(--cp-dim)' }
      // the same duty colour as the master, muted: a lighter tint and a thinner, softer bar
      : { ...common, background: `color-mix(in srgb, ${color} ${cell.busy ? 18 : 10}%, var(--cp-bg2))`, border: '1px solid transparent', borderLeft: `3px solid color-mix(in srgb, ${color} 60%, var(--cp-bg2))`, color: 'var(--cp-dim)' }
  const cut = { display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }
  const wrap = big && !narrow
  const inner = (
    <>
      <span style={{ ...cut, fontSize: narrow ? 11 : big ? 15 : master ? 13 : 11, fontWeight: master ? 700 : 500, letterSpacing: narrow ? 0 : '0.04em', color: master ? 'var(--cp-txt)' : undefined, ...(wrap ? { whiteSpace: 'normal', overflowWrap: 'anywhere' } : {}) }}>{label(top)}</span>
      {rest.map((line, i) => (
        <span key={i} style={{ ...cut, fontSize: narrow ? 9.5 : big ? 12 : master ? 11 : 10, letterSpacing: narrow ? '-0.045em' : undefined, marginTop: /^(LAYOVER|DH) /.test(line) ? 4 : wrap ? 3 : 1, color: master ? 'var(--cp-txt)' : 'var(--cp-dim)', opacity: master ? 0.8 : 1 }}>{label(line)}</span>
      ))}
    </>
  )
  return tappable
    ? <button data-col={rec.id} onClick={() => onOpen(rec, cell)} className={`cp-roster-block${leaving ? LEAVING : ''}`} style={style}>{inner}</button>
    : <div data-col={rec.id} className={leaving ? LEAVING : undefined} style={style}>{inner}</div>
}

// A column's heading while the crew list is hidden: the status, flight progress and countdown the list would show.
function Status({ rec, nowMs }) {
  const c = liveColumn(rec, nowMs)
  const line = { display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
  const part = { ...line, display: 'inline-block', maxWidth: '100%', verticalAlign: 'top' }
  return (
    <div style={{ paddingTop: 6 }}>
      {/* one line where it fits, else the second part goes under the first */}
      <span key={c.st.text} className="cp-roster-fade" style={{ display: 'block', minHeight: '2.6em', fontSize: 10.5, lineHeight: 1.3, color: c.st.color }}>
        <span style={part}>{c.head}{c.tail && !c.flight ? ' ·' : ''}</span> {c.tail && <span style={part}>{c.tail}</span>}
      </span>
      {c.flight && <ProgressBar f={c.flight} style={{ marginTop: 3 }} />}
      {c.next && <span style={{ ...line, marginTop: 3, fontSize: 13, fontWeight: 700, color: 'var(--cp-txt)', fontVariantNumeric: 'tabular-nums' }}>{c.next.in}</span>}
    </div>
  )
}

// The month: one row per date, the master's block wide and solid, the compared ones outlined and muted.
// A date everyone is free becomes one full-width bar.
export default function MonthTable({ recs, dates, months, masterId, colorOf, todayIso, nowMs, narrow, status, leavingIds, onOpen }) {
  const month = dates[0]?.slice(0, 7)
  // a heading before each month's first day, once more than one is in the table
  const headed = new Set(months.filter(m => dates.some(d => d.startsWith(m)))).size > 1
  const boxRef = useRef(null)
  const headRef = useRef(null)
  const jumpTo = jumpDate(dates, todayIso)
  const rowOf = date => boxRef.current?.querySelector(`[data-date="${date}"]`)
  // First row of the entrance animation (null: none). Set only after positioning: the rise moves rows with a
  // transform, which would spoil the measuring.
  const [riseFrom, setRiseFrom] = useState(null)
  const timer = useRef(0)
  const firstRef = useRef(jumpTo ?? dates[0]) // the date at the top of the box
  const locked = useRef(false) // while columns are re-arranging, scrolling is the table's own doing
  const relay = useRef(0)
  // Opens on jumpTo.
  useLayoutEffect(() => {
    const el = jumpTo && rowOf(jumpTo)
    if (el) settle(boxRef.current, headRef.current, el)
    setRiseFrom(Math.max(0, dates.indexOf(jumpTo)))
  }, [])
  useEffect(() => () => { clearTimeout(timer.current); clearTimeout(relay.current) }, [])
  const onScroll = () => {
    if (locked.current) return
    const under = headRef.current.getBoundingClientRect().bottom + FADE + 1
    for (const d of dates) {
      if (rowOf(d)?.getBoundingClientRect().bottom > under) { firstRef.current = d; return }
    }
  }

  const n = recs.length
  const gap = narrow || status ? 4 : 6
  const ids = recs.map(r => r.id).join('|')

  // Other columns or row heights: the same date goes back to the top, again once everything has stopped moving.
  const shape = `${ids}|${narrow}|${status}`
  const lastShape = useRef(shape)
  useLayoutEffect(() => {
    if (lastShape.current === shape) return
    lastShape.current = shape
    const el = rowOf(firstRef.current)
    if (!el) return
    const again = () => settle(boxRef.current, headRef.current, el)
    again()
    locked.current = true
    clearTimeout(relay.current)
    relay.current = setTimeout(() => { again(); locked.current = false }, animDurationMs() + 60)
  }, [shape])

  // Columns that changed places glide there (heading and the blocks on screen); newly shown ones fade in.
  const lastIds = useRef(ids)
  useLayoutEffect(() => {
    const was = lastIds.current.split('|')
    const changed = lastIds.current !== ids
    lastIds.current = ids
    const ms = animDurationMs()
    if (!changed || !ms) return
    const view = boxRef.current.getBoundingClientRect()
    const onScreen = [...boxRef.current.querySelectorAll('[data-date]')].filter(row => {
      const r = row.getBoundingClientRect()
      return r.bottom > view.top && r.top < view.bottom
    })
    const spring = getComputedStyle(document.documentElement).getPropertyValue('--cb-spring').trim() || 'ease'
    for (const el of [headRef.current, ...onScreen].flatMap(row => [...row.querySelectorAll('[data-col]')])) {
      el.getAnimations().forEach(a => a.cancel())
      const from = was.indexOf(el.dataset.col)
      const d = from - recs.findIndex(r => r.id === el.dataset.col) // columns are equal, so their width says how far
      if (from < 0) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: 'ease' })
      else if (d) el.animate([{ transform: `translateX(calc(${d * 100}% + ${d * gap}px))` }, { transform: 'none' }], { duration: ms * 2.2, easing: spring })
    }
  }, [ids])
  // Scroll the box (not the page) back to the opening position.
  const jump = () => {
    const box = boxRef.current
    const el = rowOf(jumpTo)
    if (!el) return
    clearTimeout(timer.current)
    flushSync(() => setRiseFrom(null))
    const start = box.scrollTop
    settle(box, headRef.current, el)
    if (!animDurationMs()) return
    const target = box.scrollTop
    box.scrollTop = start
    box.scrollTo({ top: target, behavior: 'smooth' })
    // once it has stood still (or 1.5s), correct again and blink today twice
    let last = start, still = 0, waited = 0
    const watch = () => {
      still = box.scrollTop === last ? still + 50 : 0
      last = box.scrollTop
      waited += 50
      if (still < 100 && waited < 1500) { timer.current = setTimeout(watch, 50); return }
      settle(box, headRef.current, el)
      const row = rowOf(todayIso)
      row.classList.remove('cp-link-flash')
      void row.offsetWidth
      row.classList.add('cp-link-flash')
      row.addEventListener('animationend', () => row.classList.remove('cp-link-flash'), { once: true })
    }
    timer.current = setTimeout(watch, 50)
  }
  const grid = `52px repeat(${n}, minmax(0, 1fr))`
  const row = (date, at) => {
    const cells = recs.map(rec => dayView(rec.roster, date))
    const allFree = n > 1 && cells.every((c, i) => !c.busy && recs[i].has(date))
    const today = date === todayIso
    const weekend = ['Sat', 'Sun'].includes(dowOf(date))
    const riseI = riseFrom === null ? -1 : at - riseFrom
    const rises = riseI >= 0 && riseI < 14
    return (
      <div key={date} data-date={date} className={rises ? 'cp-roster-rise' : undefined} style={{
        ...(rises ? { '--rise-i': riseI } : {}), display: 'grid', gridTemplateColumns: allFree ? '52px minmax(0, 1fr)' : grid, gap, alignItems: 'stretch',
        padding: today ? '3px 0' : '2px 0', margin: today ? '8px 0' : 0, borderRadius: 1, background: today ? 'color-mix(in srgb, var(--cp-today) 12%, transparent)' : 'transparent',
        // the frame is drawn outside the row (3px of the same tint, then a 2px outline), so today's blocks line up with the others;
        // the corners grow with that distance, so 1px here gives about 4px on the frame
        boxShadow: today ? '0 0 0 3px color-mix(in srgb, var(--cp-today) 12%, transparent)' : 'none',
        outline: today ? '2px solid var(--cp-today)' : 'none', outlineOffset: 3,
      }}>
        <div style={{ fontFamily: mono, textAlign: 'center', paddingTop: today ? 8 : 5 }}>
          <div style={{ fontSize: today ? 22 : 16, fontWeight: 500, color: today ? 'var(--cp-today)' : weekend ? 'var(--cp-weekend)' : 'var(--cp-txt)' }}>{dayNum(date)}</div>
          <div style={{ fontSize: 10, letterSpacing: '0.08em', color: weekend ? 'var(--cp-weekend)' : 'var(--cp-dim)' }}>{dowOf(date).toUpperCase()}</div>
          {!today && !date.startsWith(month) && !(headed && months.includes(date.slice(0, 7))) && <div style={{ fontSize: 8, letterSpacing: '0.1em', color: 'var(--cp-dim)', marginTop: 1 }}>{shortDate(date).split(' ')[1].toUpperCase()}</div>}
          {today && <div style={{ fontSize: 8, letterSpacing: '0.1em', color: 'var(--cp-today)', marginTop: 3 }}>TODAY</div>}
        </div>
        {allFree
          ? <div className="cp-roster-fade" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontFamily: mono, fontSize: today ? 14 : 12, fontWeight: 500, letterSpacing: '0.1em', color: 'var(--cp-green)', background: 'color-mix(in srgb, var(--cp-green) 14%, var(--cp-bg2))', border: '1px solid color-mix(in srgb, var(--cp-green) 55%, transparent)', borderRadius: 4, minHeight: today ? 74 : 46 }}>
              ✦ {n === 2 ? 'BOTH FREE' : 'ALL FREE'}
            </div>
          : recs.map((rec, i) => <Block key={rec.id} rec={rec} cell={cells[i]} blank={headed && !cells[i].busy && !rec.has(date)} master={rec.id === masterId} big={today} narrow={narrow} leaving={leavingIds.includes(rec.id)} onOpen={onOpen} />)}
      </div>
    )
  }
  return (
      <div ref={boxRef} onScroll={onScroll} className="cp-roster-scroll" style={{ overflowY: 'auto', overflowX: 'hidden', border: '1px solid var(--cp-border)', borderRadius: 4 }}>
        <div style={{ padding: '0 8px' }}>
        <div ref={headRef} className="cp-roster-head" style={{ display: 'grid', gridTemplateColumns: grid, gap, position: 'sticky', top: 0, zIndex: 5, margin: '0 -8px', padding: '0 8px', background: 'var(--cp-bg2)' }}>
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {jumpTo && (
              <button onClick={jump} aria-label="Jump to today and the two days before" title="Jump to today and the two days before" className="cp-btn" style={{
                width: 28, height: 28, minWidth: 0, padding: 0, boxShadow: 'var(--cp-key)', color: 'var(--cp-today)', borderColor: 'var(--cp-today)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="2" y="3" width="12" height="11" rx="1" /><path d="M2 6.5h12M5 1.5v3M11 1.5v3" /><rect x="6" y="8.5" width="4" height="3" fill="currentColor" stroke="none" />
                </svg>
              </button>
            )}
          </span>
          {recs.map((rec, i) => {
            const master = rec.id === masterId
            const color = colorOf(rec.id)
            const p = rec.roster.person ?? {}
            return (
              <div key={rec.id} data-col={rec.id} className={leavingIds.includes(rec.id) ? LEAVING : undefined} style={{ minWidth: 0, position: 'relative', padding: `10px ${narrow ? 2 : 6}px 11px`, fontFamily: mono }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: narrow ? 4 : 7, minHeight: narrow ? 24 : 30 }}>
                  <span style={{ position: 'relative', flexShrink: 0, width: master ? (narrow ? 24 : 30) : (narrow ? 20 : 24), height: master ? (narrow ? 24 : 30) : (narrow ? 20 : 24), borderRadius: master ? 4 : '50%', boxSizing: 'border-box', border: `2px solid ${color}`, background: `color-mix(in srgb, ${color} 22%, var(--cp-bg3))` }}>
                    <span style={{ position: 'absolute', inset: 0, borderRadius: master ? 2 : '50%', overflow: 'hidden' }}><PixelAvatar person={p} square={master} /></span>
                  </span>
                  <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: narrow ? 10.5 : 12, fontWeight: 500, letterSpacing: '0.04em', color: 'var(--cp-txt)', ...(master ? { ...masterChip(color), ...(narrow ? { padding: '0 3px' } : {}) } : {}) }}>
                    {firstName(p.name).toUpperCase()}
                  </span>
                </div>
                <Collapse open={status}><Status rec={rec} nowMs={nowMs} /></Collapse>
                <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: master ? 3 : 2, borderRadius: 1, background: `linear-gradient(90deg, ${color}, color-mix(in srgb, ${color} 15%, transparent))` }} />
              </div>
            )
          })}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: FADE, paddingBottom: 6 }}>
          {dates.map((d, i) => headed && months.includes(d.slice(0, 7)) && d.slice(0, 7) !== dates[i - 1]?.slice(0, 7)
            ? <Fragment key={d}>
                <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.2em', color: 'var(--cp-acc)', borderBottom: '1px solid var(--cp-border)', padding: '10px 2px 5px', marginBottom: 2 }}>{monthLabel(d.slice(0, 7)).toUpperCase()}</div>
                {row(d, i)}
              </Fragment>
            : row(d, i))}
        </div>
        </div>
      </div>
  )
}
