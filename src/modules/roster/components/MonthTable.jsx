import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Face } from './PixelAvatar'
import SwapHead, { spots } from './SwapHead'
import Collapse from '../../../components/Collapse'
import { liveColumn, ProgressBar } from './CrewList'
import { Dot, Flt, WrapName, ColorEdge, cardBack, CardBar } from './ui'
import { animDurationMs } from '../../../useTransitionAnim'
import { dayView, tripRows, topRow, cellColorKind, shortName, sharedOff, linkGroups, nameGroups, FREE_KINDS } from '../../../utils/rosterCompare'
import { cityOfIata } from '../../../utils/rosterTime'
import { KIND_COLOR, dowOf, dayNum, blockText, dayBars, isQuiet, shortDate, monthLabel } from '../rosterUi'


const tap = { display: 'flex', alignItems: 'center', padding: 0, background: 'none', border: 'none', textAlign: 'left', fontFamily: 'inherit', WebkitTapHighlightColor: 'transparent' }
const OFF = ' cp-roster-off' // a column being hidden: it slides away to the right, where its avatar goes
const LEAVING = ' cp-roster-fade is-closing' // a column on its way out

// Space under the last row (`[data-room]`), just enough for `el` to reach the top: near the month's end the box would stop short and cut a block.
// Measured like settle below, against a 100px sample.
function makeRoom(box, head, el) {
  const room = box.querySelector('[data-room]')
  room.style.height = '100px'
  const { top, height } = room.getBoundingClientRect()
  const short = box.getBoundingClientRect().bottom - head.getBoundingClientRect().bottom - (top - el.getBoundingClientRect().top)
  room.style.height = `${Math.max(0, short / (height / 100))}px`
}

// Puts `el` right under the sticky header: a tile's own inset keeps it clear of the fade (.cp-roster-head::after). A correction loop on measured rects: under the app's CSS zoom iPad Safari
// scales offsetTop and scroll units, so no unit is trusted.
function settle(box, head, el) {
  makeRoom(box, head, el)
  for (let i = 0; i < 6; i++) {
    const gap = el.getBoundingClientRect().top - head.getBoundingClientRect().bottom
    if (Math.abs(gap) < 1) return
    box.scrollTop += gap
  }
}

const LINKS_KEY = 'cp_roster_links' // the columns chained to the next one ([0]: master and column 2, the start), this device only
// swaps between the two cells and the joined bar: both stay in the row, so each way fades at 1x
const faded = gone => ({ opacity: gone ? 0 : 1, visibility: gone ? 'hidden' : 'visible', transition: 'opacity var(--cp-dur), visibility var(--cp-dur)' })

// the chain between two headings, three links: a ring in each person's colour, joined by the middle link; when not linked the
// rings go grey and the middle link hangs unhooked from the left one
function LinkToggle({ on, width, left, right, label, onClick }) {
  const tint = color => ({ stroke: on ? color : 'var(--cp-muted)', transition: 'stroke var(--cp-dur), transform var(--cp-dur) var(--cb-spring)' })
  return (
    <button type="button" onClick={onClick} aria-pressed={on} aria-label={label} title={on ? 'Off days linked' : 'Off days not linked'} style={{
      width, height: 36, padding: 0, flexShrink: 0, background: 'none', border: 'none', cursor: 'pointer', WebkitTapHighlightColor: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <svg width={width} height={width * 14 / 40} viewBox="0 0 40 14" fill="none" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ display: 'block', overflow: 'visible' }}>
        <rect x="1.5" y="2.5" width="14.5" height="9" rx="4.5" style={tint(left)} />
        <rect x="24" y="2.5" width="14.5" height="9" rx="4.5" style={tint(right)} />
        <path d="M13 7h14" strokeWidth="3.6" style={{ ...tint('var(--cp-txt)'), transformOrigin: '13px 7px', transform: on ? 'none' : 'rotate(43deg) scaleX(.82)' }} />
      </svg>
    </button>
  )
}

const INSET = 4 // space above and below a tile that is not joined to its neighbour

// The green bars of one row. A bar stays the same one while its group grows or shrinks, so it stretches there with its words centred;
// a new one slides in from the left, a dropped one slides back out. Nothing moves when the row first appears.
function Bars({ bars, n, dateCol, gap, narrow }) {
  const sig = bars.map(b => `${b.id}:${b.a}-${b.b}:${b.going}`).join()
  const [state, setState] = useState({ sig, list: bars })
  if (state.sig !== sig) {
    const before = new Map(state.list.map(b => [b.id, b]))
    const now = new Set(bars.map(b => b.id))
    setState({ sig, list: [
      ...bars.map(b => { const o = before.get(b.id); return { ...b, fresh: !o || o.going || o.fresh } }),
      ...state.list.filter(b => !now.has(b.id)).map(b => ({ ...b, going: true, dropped: true })),
    ] })
  }
  useEffect(() => {
    if (!state.list.some(b => b.dropped)) return
    const timer = setTimeout(() => setState(s => ({ ...s, list: s.list.filter(b => !b.dropped) })), animDurationMs())
    return () => clearTimeout(timer)
  }, [state])
  return state.list.map(bar => {
    const covered = bar.dropped && bars.some(c => c.a <= bar.a && c.b >= bar.b) // swallowed by a wider bar: holds still under it
    return (
      // the box stretches and clips; the bar slides inside it
      <div key={bar.id} className="cp-roster-barbox" style={{ position: 'absolute', overflow: 'hidden', borderRadius: 4, top: INSET, bottom: INSET, zIndex: covered ? 0 : 1,
        left: `calc(${dateCol + gap}px + (100% - ${dateCol}px) * ${bar.a} / ${n})`, width: `calc((100% - ${dateCol}px) * ${bar.b - bar.a + 1} / ${n} - ${gap}px)` }}>
        <div className={`cp-roster-bar${covered ? '' : bar.going ? ' is-closing' : bar.fresh ? ' is-new' : ''}`} style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--cb-font-mono)', fontSize: narrow ? 11 : 12, fontWeight: 700, letterSpacing: '0.06em', whiteSpace: 'nowrap', color: 'var(--cp-green)', background: 'color-mix(in srgb, var(--cp-green) 14%, var(--cp-bg2))', borderRadius: 4 }}>
          Free from duties
        </div>
      </div>
    )
  })
}
const NIGHT = 20 // the city's line between two flights with one night between them: half in each row

const Moon = () => <svg width="10" height="10" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M10.5 7.6A5 5 0 0 1 4.4 1.5a5 5 0 1 0 6.1 6.1z" /></svg>

// left edge and width of every column's heading
const colSpots = head => Object.fromEntries([...head.querySelectorAll('[data-col]')].map(el => {
  const r = el.getBoundingClientRect()
  return [el.dataset.col, { x: r.left, w: r.width }]
}))

// A route of four airports or more: whole where the cell has room, else 'KUL-KBR-KUL… · 4', its number left out if even that is too long.
// CSS does the measuring: where the whole route fits it takes the line, else it wraps out of sight and the short one fills the line.
const Long = ({ route }) => {
  const ports = route.split('-')
  const line = { display: 'flex', flexWrap: 'wrap', height: '1.35em', lineHeight: 1.35, overflow: 'hidden', whiteSpace: 'pre' }
  return (
    <span style={line}>
      <span aria-hidden="true" style={{ ...line, flex: '1 1 0', minWidth: 0, letterSpacing: '-0.04em' }}><span>{ports.slice(0, 3).join('-')}…</span><span> · {ports.length - 1}</span></span>
      <span style={{ flex: '99999 0 auto', letterSpacing: ports.length > 4 ? '-0.04em' : undefined }}>{route}</span>
    </span>
  )
}

// 'times · number' on a tile cut by a slash: the number is left out where it has no room (it wraps out of sight).
const Fits = ({ text }) => (
  <span style={{ display: 'flex', flexWrap: 'wrap', height: '1.35em', lineHeight: 1.35, overflow: 'hidden', whiteSpace: 'pre' }}>
    {text.split(' · ').map((part, i) => <span key={i}>{i ? ` · ${part}` : part}</span>)}
  </span>
)

// One person's day. A duty is a tile (yours in its whole colour, other people's tinted behind a full-colour edge), a free day plain text. `trip` (tripRows) puts one thin frame round the days of a trip:
// filled = flying, empty = away, with the city written in the gap. Rows touch, so the frame runs on from row to row;
// `under` = the row above ends in a night's line, half of which hangs into this one.
function Cell({ rec, cell, trip = {}, under, blank, master, narrow, small, phone, leaving = '', joined, onOpen }) {
  const kind = cellColorKind(cell)
  const color = KIND_COLOR[kind]
  const away = cell.kind === 'layover'
  const quiet = blank || (!away && isQuiet(cell))
  // a rest day: a box of its own on an otherwise empty day, a slash across the tile on one that also shows a departure
  const resting = !blank && cell.rest
  const restBox = resting && quiet
  const [top, ...lines] = blank ? ['No roster'] : restBox ? ['REST DAY', resting.why] : blockText(rec, cell, narrow)
  // a phone leaves the flight number to the duty window, however slim its columns
  const rest = phone && narrow && !restBox ? lines.filter((text, i) => i === 0 || text.startsWith('DH ')) : lines
  const { up, down } = trip
  const label = trip.label ?? (away && !up && !down ? { port: cell.at, place: 'mid' } : null)
  const night = !away && label?.place === 'seam'
  const px = narrow ? 5 : small ? 9 : 12
  // nobody's tile is dimmed: yours is solid, the others' tinted behind an edge with the second line as bright as the first
  const fill = master ? color : `color-mix(in srgb, ${color} var(--cp-tile-soft), var(--cp-bg2))`
  const tile = master
    ? { background: fill, color: 'var(--cb-on-acc)', '--cp-muted': 'var(--cb-on-acc)', '--cp-border': 'var(--cb-on-acc)' }
    : { background: fill, boxShadow: `inset 4px 0 0 ${color}`, '--cp-muted': 'var(--cp-txt)' }
  // two separate duties departing on one date: a thin bar each, in the same row
  const bars = !blank && !away && dayBars(rec.roster, cell)
  // a departure, then rest: the tile is cut by a slash, the duty left of it and REST right of it
  const split = !bars && resting && !restBox && (narrow ? { lean: 7, gap: 1, size: 8, spacing: 0 } : { lean: 14, gap: 4, size: 11, spacing: '0.06em' })
  const cut = { display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }
  const round = (a, b) => `${a ? 0 : 4}px ${a ? 0 : 4}px ${b ? 0 : 4}px ${b ? 0 : 4}px`
  const line = '2px solid var(--cp-away)'
  const dashed = line.replace('solid', 'dashed')
  const style = {
    position: 'relative', display: 'flex', flexDirection: 'column', width: '100%', minWidth: 0, minHeight: 52, boxSizing: 'border-box', textAlign: 'left', fontFamily: 'var(--cb-font-mono)', letterSpacing: 0,
    padding: `${up === 'join' ? (under ? NIGHT / 2 : 0) : INSET}px 0 ${down === 'join' ? (night ? NIGHT / 2 : 0) : INSET}px`, border: 'none', background: 'none', color: 'var(--cp-txt)',
    ...(joined !== undefined && faded(joined)), // only a shared day off has a bar to make way for
  }
  // the days away have room for the nights: under the city where the column is slim
  const nights = away && label?.nights && `${label.nights} ${label.nights === 1 ? 'night' : 'nights'}`
  const slim = narrow || small
  const tall = nights && slim ? 34 : NIGHT
  const city = label && (
    <span style={{
      display: 'flex', alignItems: 'center', gap: 6, height: tall, lineHeight: 1.35, padding: `0 ${px}px`, minWidth: 0, fontSize: narrow ? 10 : 11, fontWeight: 500, color: master ? 'var(--cp-away)' : 'var(--cp-txt)', whiteSpace: 'nowrap',
      ...(label.place === 'seam' ? { position: 'absolute', left: 0, right: 0, bottom: -tall / 2, zIndex: 1 } : label.place === 'mid' ? { margin: 'auto 0' } : {}),
    }}>
      <Moon /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{narrow ? label.port : cityOfIata(label.port)}{nights && <span style={{ display: slim ? 'block' : 'inline', color: 'var(--cp-muted)', fontWeight: 400 }}> {nights}</span>}</span>
    </span>
  )
  const words = !away && (
    <>
      <span style={{ ...cut, ...(restBox ? { fontSize: narrow ? 11 : 14, fontWeight: 700 } : quiet ? { fontSize: narrow ? 10 : 12, color: blank ? 'var(--cp-dim)' : 'var(--cp-muted)' } : { fontSize: narrow ? 11 : master && !small ? 14 : 12.5, fontWeight: master ? 700 : 500 }) }}>{/^\w{3}(-\w{3}){3,}$/.test(top) ? <Long route={top} /> : top}</span>
      {rest.map((text, i) => (/^DH /.test(text)
        ? <span key={i} style={{ ...cut, alignSelf: 'flex-start', maxWidth: '100%', boxSizing: 'border-box', marginTop: 2, padding: '0 5px', fontSize: narrow ? 9 : 10, color: 'var(--cp-muted)', border: '1px solid var(--cp-border)', borderRadius: 4 }}>{text}</span>
        : <span key={i} style={{ ...cut, fontSize: narrow ? 9.5 : 11, letterSpacing: narrow ? '-0.045em' : undefined, color: 'var(--cp-muted)' }}>{small ? text.split(' · ')[0] : split ? <Fits text={text} /> : text}</span>))}
    </>
  )
  const inner = (
    <>
      {bars && (
        <span style={{ flex: 1, minHeight: narrow ? 46 : 42, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          {bars.map((bar, i) => (
            <span key={i} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, padding: `0 ${px}px 0 ${master ? px : px + 2}px`, borderRadius: 4, lineHeight: 1.3, ...tile }}>
              <span style={{ ...cut, minWidth: 0, fontSize: narrow ? 10 : 12, fontWeight: master ? 700 : 500 }}>{/^\w{3}(-\w{3}){3,}$/.test(bar.route) ? <Long route={bar.route} /> : bar.route}</span>
              {/* the time is left out where the column has no room for both */}
              {!narrow && <span style={{ flexShrink: 0, fontSize: 10.5, color: 'var(--cp-muted)' }}>{bar.time}</span>}
            </span>
          ))}
        </span>
      )}
      {!away && !bars && (
        <span style={{
          flex: 1, minHeight: narrow ? 46 : 42, minWidth: 0, display: 'flex', flexDirection: split ? 'row' : 'column', justifyContent: 'center', gap: split ? 0 : 1, padding: split ? 0 : quiet || master ? `2px ${px}px` : `2px ${px}px 2px ${px + 2}px`, boxSizing: 'border-box',
          ...(restBox ? { border: '1.5px dashed var(--cp-muted)', borderRadius: 4, background: 'color-mix(in srgb, var(--cp-muted) 7%, var(--cp-bg2))' } : quiet ? {} : { borderRadius: round(up === 'join', down === 'join' || label?.place === 'end'), ...(split ? { background: 'color-mix(in srgb, var(--cp-muted) 9%, var(--cp-bg2))' } : tile) }),
          ...(split && { overflow: 'hidden' }),
        }}>
          {split ? <>
            <span style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 1, padding: `2px ${split.gap}px 2px ${master ? px : px + 2}px`, ...tile }}>{words}</span>
            <span aria-hidden="true" style={{ position: 'relative', width: split.lean, flexShrink: 0 }}>
              <span style={{ position: 'absolute', inset: 0, background: fill, clipPath: 'polygon(0 0, 100% 0, 0 100%)' }} />
              <span style={{ position: 'absolute', inset: 0, background: 'var(--cp-muted)', clipPath: 'polygon(calc(100% - 1px) 0, 100% 0, 1px 100%, 0 100%)' }} />
            </span>
            <span style={{ flex: '1 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: `0 ${split.gap}px`, fontSize: split.size, fontWeight: 700, letterSpacing: split.spacing, color: 'var(--cp-muted)' }}>REST</span>
          </> : words}
        </span>
      )}
      {city}
      {(up || down) && <span aria-hidden="true" style={{
        position: 'absolute', left: 0, right: 0, top: up === 'join' ? 0 : INSET, bottom: down === 'join' ? 0 : INSET, pointerEvents: 'none', borderRadius: round(up, down),
        borderLeft: line, borderRight: line, borderTop: up === 'join' ? 'none' : up ? dashed : line, borderBottom: down === 'join' ? 'none' : down ? dashed : line,
      }} />}
    </>
  )
  return cell.duties.length > 0 || away
    ? <button type="button" data-col={rec.id} onClick={() => onOpen(rec, cell)} aria-label={away ? `Layover in ${cityOfIata(cell.at)}${nights ? `, ${nights}` : ''}` : undefined} className={`cp-roster-block${leaving}`} style={{ ...style, cursor: 'pointer' }}>{inner}</button>
    : <div data-col={rec.id} className={leaving} style={style}>{inner}</div>
}

// A column's heading while the crew list is hidden: the status, flight progress and countdown the list would show.
function Status({ rec, nowMs }) {
  const c = liveColumn(rec, nowMs)
  const line = { display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
  const part = { ...line, display: 'inline-block', maxWidth: '100%', verticalAlign: 'top' }
  return (
    <div style={{ paddingTop: 6 }}>
      {/* one line where it fits, else the second part goes under the first */}
      <span key={c.st.text} className="cp-roster-fade" style={{ display: 'block', minHeight: '2.6em', fontSize: 10.5, lineHeight: 1.3, letterSpacing: 0, color: 'var(--cp-muted)' }}>
        {c.flight ? <Flt flt={c.flight.flt} route={c.tail} /> : <><Dot color={c.st.color} /><span style={part}>{c.head}{c.tail ? ',' : ''}</span> {c.tail && <span style={part}>{c.tail}</span>}</>}
      </span>
      {c.flight && <ProgressBar f={c.flight} style={{ marginTop: 3 }} />}
      {c.next && <span style={{ ...line, marginTop: 3, fontSize: 13, fontWeight: 700, color: 'var(--cp-txt)', fontVariantNumeric: 'tabular-nums' }}>{c.next.in}</span>}
    </div>
  )
}

// The month: one row per date, the master's tile stronger than the others'. Neighbouring columns can be chained into groups: a day
// everyone in a group has off becomes one bar across it.
// `swap` (a phone): the headings are buttons, see SwapHead.
// The today button scrolls to today; with today not in the table, `onHome` (null when the current month is the one picked) brings up the
// current month, whose new table sees `glide.current` set: it comes in from its first day, then scrolls to today.
// `dock`: the hidden people { key, person, color }, faded down the right edge. A tap on an avatar there or in a heading (not the
// master's, who is never hidden): onToggle(key).
export default function MonthTable({ recs, dock, dockPx, hiding, onToggle, dates, months, masterId, colorOf, todayIso, nowMs, narrow, small, status, swap, leavingIds, onHome, glide, onOpen, cascade }) {
  const month = dates[0]?.slice(0, 7)
  // a heading before each month's first day, once more than one is in the table
  const headed = new Set(months.filter(m => dates.some(d => d.startsWith(m)))).size > 1
  const boxRef = useRef(null)
  const headRef = useRef(null)
  const hasToday = dates.includes(todayIso)
  const [gliding] = useState(() => glide.current && hasToday && animDurationMs() > 0)
  const opensOnToday = hasToday && !onHome && !gliding // another month opens at its first day
  const rowOf = date => boxRef.current?.querySelector(`[data-date="${date}"]`)
  // First row of the entrance animation (null: none). Set only after positioning: the rise moves rows with a
  // transform, which would spoil the measuring.
  const [riseFrom, setRiseFrom] = useState(null)
  const timer = useRef(0)
  const firstRef = useRef(dates[0]) // the date at the top of the box
  const locked = useRef(false) // while columns are re-arranging, scrolling is the table's own doing
  const relay = useRef(0)
  // the row today's view starts at (topRow): going back is allowed while today's row still ends inside the box
  const jumpRow = () => {
    const room = boxRef.current.getBoundingClientRect().bottom - headRef.current.getBoundingClientRect().bottom
    const end = rowOf(todayIso).getBoundingClientRect().bottom
    return topRow(dates, todayIso, trips, recs.findIndex(r => r.id === masterId), i => end - rowOf(dates[i]).getBoundingClientRect().top <= room)
  }

  // Opens on today's view, else at the top.
  useLayoutEffect(() => {
    const openAt = opensOnToday ? jumpRow() : null
    if (openAt) {
      firstRef.current = openAt
      settle(boxRef.current, headRef.current, rowOf(openAt))
    }
    setRiseFrom(Math.max(0, dates.indexOf(openAt)))
    glide.current = false
    if (gliding) timer.current = setTimeout(jump, animDurationMs() + (cascade ? 13 * 45 : 0)) // once its rows are in (.cp-roster-rise)
  }, [])
  useEffect(() => () => { clearTimeout(timer.current); clearTimeout(relay.current) }, [])
  const onScroll = () => {
    if (locked.current) return
    const under = headRef.current.getBoundingClientRect().bottom + 1
    for (const d of dates) {
      if (rowOf(d)?.getBoundingClientRect().bottom > under) { firstRef.current = d; return }
    }
  }

  const n = recs.length
  const gap = narrow || status ? 4 : swap ? 6 : 8
  // links belong to the column places, not to people: whoever moves in takes them over
  const cards = n > 1
  const [links, setLinks] = useState(() => {
    try { const saved = JSON.parse(localStorage.getItem(LINKS_KEY)); if (Array.isArray(saved)) return saved } catch (_) { /* unreadable: the start */ }
    return [0]
  })
  const flip = i => {
    const next = links.includes(i) ? links.filter(x => x !== i) : [...links, i]
    setLinks(next)
    try { localStorage.setItem(LINKS_KEY, JSON.stringify(next)) } catch (_) { /* private mode: for this visit only */ }
  }
  const named = useRef([])
  named.current = nameGroups(linkGroups(links, n), named.current)
  const groups = named.current
  const linkPx = narrow ? 30 : 36 // a chain's width: half in each of the two cards
  // the chain before column i
  const chain = i => <LinkToggle on={links.includes(i - 1)} width={linkPx} left={colorOf(recs[i - 1].id)} right={colorOf(recs[i].id)}
    label={`Link off days of ${recs[i - 1].roster.person?.name} and ${recs[i].roster.person?.name}`} onClick={() => flip(i - 1)} />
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

  // where the columns stood, read before React moves them: they glide and stretch from there
  const cols = useRef({ ids })
  if (cols.current.ids !== ids) cols.current = { ids, from: headRef.current && colSpots(headRef.current) }
  // where the avatars were, read before React moves them: one that is hidden or brought back flies between its heading and the right edge
  const outerRef = useRef(null)
  const docked = dock.map(p => p.key).join('|')
  const before = useRef({ docked })
  if (before.current.docked !== docked) before.current = { docked, was: before.current.docked.split('|'), spots: outerRef.current && spots(outerRef.current) }
  useLayoutEffect(() => {
    const { spots: from, was } = before.current
    before.current.spots = null
    const ms = animDurationMs()
    if (!from || !ms || swap) return
    const to = spots(outerRef.current)
    const spring = getComputedStyle(document.documentElement).getPropertyValue('--cb-spring').trim() || 'ease'
    for (const el of outerRef.current.querySelectorAll('[data-face]')) {
      const id = el.dataset.face
      const a = from[id], b = to[id]
      if (!was.includes(id) && !docked.split('|').includes(id)) continue // in a heading all along: moves with it
      if (!a) { el.animate([{ opacity: 0 }, {}], { duration: ms, easing: 'ease' }); continue }
      const by = i => `${((a[i] - b[i]) / b[2]) * 100}%` // of the face itself, so the app's zoom does not matter
      el.animate([{ transform: `translate(${by(0)}, ${by(1)}) scale(${a[2] / b[2]})`, zIndex: 3, opacity: was.includes(id) ? 0.55 : 1 }, { transform: 'none', zIndex: 3 }], { duration: ms * 2.2, easing: spring })
    }
  }, [docked])
  // Columns that changed place or width glide there (heading and the blocks on screen); newly shown ones fade in.
  useLayoutEffect(() => {
    const was = cols.current.from
    cols.current.from = null
    const flew = before.current.was // the avatars at the right edge before this change
    before.current.was = null
    const ms = animDurationMs()
    if (!was || !ms) return
    const view = boxRef.current.getBoundingClientRect()
    const onScreen = [...boxRef.current.querySelectorAll('[data-date]')].filter(row => {
      const r = row.getBoundingClientRect()
      return r.bottom > view.top && r.top < view.bottom
    })
    const spring = getComputedStyle(document.documentElement).getPropertyValue('--cb-spring').trim() || 'ease'
    const blocks = [headRef.current, ...onScreen].flatMap(row => [...row.querySelectorAll('[data-col]')])
    blocks.forEach(el => el.getAnimations().forEach(a => a.cancel()))
    const now = colSpots(headRef.current)
    for (const el of blocks) {
      const a = was[el.dataset.col], b = now[el.dataset.col]
      if (!a && flew?.includes(recs.find(r => r.id === el.dataset.col).key)) {
        // brought back: in from the right; of its heading only the name, the avatar flies in by itself
        (el.querySelector('[data-name]') ?? el).animate([{ opacity: 0, transform: 'translateX(28px)' }, { opacity: 1, transform: 'none' }], { duration: ms * 2.2, easing: spring })
      } else if (!a) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: 'ease' })
      // in shares of the column's new width, so the app's zoom does not matter
      // no heading to measure (the phone's swap heading): nothing to glide to
      else if (b && (a.x !== b.x || a.w !== b.w)) el.animate([{ width: `${(a.w / b.w) * 100}%`, marginLeft: `${((a.x - b.x) / b.w) * 100}%` }, { width: '100%', marginLeft: '0%' }], { duration: ms * 2.2, easing: spring })
    }
  }, [ids])
  // Scroll the box (not the page) to today; already there: nothing happens.
  const jump = () => {
    if (!rowOf(todayIso)) return
    const box = boxRef.current
    const el = rowOf(jumpRow())
    clearTimeout(timer.current)
    flushSync(() => setRiseFrom(null))
    const start = box.scrollTop
    settle(box, headRef.current, el)
    if (!animDurationMs()) return
    const target = box.scrollTop
    if (Math.abs(target - start) < 2) return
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
  const dateCol = swap ? 40 : 52
  const grid = `${dateCol}px repeat(${n}, minmax(0, 1fr))`
  const starts = date => headed && months.includes(date.slice(0, 7)) // the date belongs to a month that has a heading
  const heading = new Set(dates.filter((d, i) => starts(d) && d.slice(0, 7) !== dates[i - 1]?.slice(0, 7)))
  const views = recs.map(rec => dates.map(date => dayView(rec.roster, date)))
  const trips = recs.map((rec, i) => tripRows(rec.roster, views[i], heading))
  // the entrance goes row by row for the first 14, but the rows of a trip rise together: its frame never comes apart
  let step = -1
  const steps = dates.map((date, at) => {
    if (at < (riseFrom ?? Infinity)) return -1
    if (step < 0 || !trips.some(t => t.get(date)?.up === 'join')) step++
    return step
  })
  const lastStep = steps[(riseFrom ?? 0) + 13] ?? Infinity
  const out = r => leavingIds.includes(r.id) || (!!hiding && hiding === r.key) // a column on its way out
  const row = (date, at) => {
    const cells = views.map(v => v[at])
    const active = groups.filter(({ a, b }) => sharedOff(cells.slice(a, b + 1)))
    // a bar stays while two of its group do (the next column moves in under it), else it leaves with the column
    const bars = active.map(g => ({ ...g, going: recs.slice(g.a, g.b + 1).filter(r => !out(r)).length < 2 }))
    const today = date === todayIso
    const weekend = ['Sat', 'Sun'].includes(dowOf(date))
    const rises = cascade && steps[at] >= 0 && steps[at] <= lastStep
    return (
      <div key={date} data-date={date} className={rises ? 'cp-roster-rise' : undefined} style={{
        ...(rises ? { '--rise-i': steps[at] } : {}), position: 'relative', display: 'grid', gridTemplateColumns: grid, columnGap: gap, alignItems: 'stretch',
        borderRadius: 4,
      }}>
        {/* today: its date is a solid block, level with the tiles */}
        <div style={{ fontFamily: 'var(--cb-font-mono)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', letterSpacing: 0, ...(today && { margin: `${INSET}px 0`, borderRadius: 4, background: 'var(--cp-today)' }) }}>
          <div style={{ fontSize: 16, lineHeight: 1.3, fontWeight: today ? 700 : 500, color: today ? 'var(--cp-bg2)' : weekend ? 'var(--cp-weekend)' : 'var(--cp-txt)' }}>{dayNum(date)}</div>
          <div style={{ fontSize: 9.5, letterSpacing: '0.06em', color: today ? 'var(--cp-bg2)' : weekend ? 'var(--cp-weekend)' : 'var(--cp-dim)' }}>{today ? 'TODAY' : dowOf(date).toUpperCase()}</div>
          {!today && !date.startsWith(month) && !starts(date) && <div style={{ fontSize: 8, letterSpacing: '0.1em', color: 'var(--cp-dim)' }}>{shortDate(date).split(' ')[1].toUpperCase()}</div>}
        </div>
        {recs.map((rec, i) => <Cell key={rec.id} rec={rec} cell={cells[i]} trip={trips[i].get(date)} under={views[i][at - 1]?.kind !== 'layover' && trips[i].get(dates[at - 1])?.label?.place === 'seam'}
          blank={headed && !cells[i].busy && !rec.has(date)} master={rec.id === masterId} narrow={narrow} small={small} phone={!!swap} leaving={hiding === rec.key && hiding ? OFF : leavingIds.includes(rec.id) ? LEAVING : ''} joined={cards && FREE_KINDS.has(cells[i].kind) ? active.some(({ a, b }) => i >= a && i <= b) : undefined} onOpen={onOpen} />)}
        <Bars bars={bars} n={n} dateCol={dateCol} gap={gap} narrow={narrow} />
      </div>
    )
  }
  const strip = dock.length ? dockPx : 0
  return (
    <div ref={outerRef}>
      <div ref={boxRef} onScroll={onScroll} className="cp-roster-scroll" style={{ overflowY: 'auto', overflowX: 'hidden', border: '1px solid var(--cp-border)', borderRadius: 4 }}>
        <div style={{ padding: `0 ${8 + strip}px 0 8px` }}>
        <div ref={headRef} className="cp-roster-head" style={{ display: 'grid', gridTemplateColumns: grid, columnGap: gap, position: 'sticky', top: 0, zIndex: 5, margin: `0 ${-8 - strip}px 0 -8px`, padding: `0 ${8 + strip}px 0 8px`, background: 'var(--cp-bg2)', borderBottom: '1px solid var(--cp-border)' }}>
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {(hasToday || onHome) && (
              <button onClick={hasToday ? jump : onHome} aria-label="Jump to today and the two days before" title="Jump to today and the two days before" className="cp-btn" style={{
                width: 28, height: 28, minWidth: 0, padding: 0, boxShadow: 'var(--cp-key)', color: 'var(--cp-today)', borderColor: 'var(--cp-today)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="2" y="3" width="12" height="11" rx="1" /><path d="M2 6.5h12M5 1.5v3M11 1.5v3" /><rect x="6" y="8.5" width="4" height="3" fill="currentColor" stroke="none" />
                </svg>
              </button>
            )}
          </span>
          {swap ? <SwapHead {...swap} narrow={narrow} link={cards && chain(1)} linkPx={linkPx} gap={gap} /> : recs.map((rec, i) => {
            const master = rec.id === masterId
            const p = rec.roster.person ?? {}
            const Name = master ? 'div' : 'button' // the master cannot be hidden: nothing to tap
            const stacked = cards && small // slim columns with chains: the face above the name, the chains beside the face
            const buttonPad = narrow ? 6 : 8
            const side = narrow ? 2 : 0
            const half = linkPx / 2 - gap / 2 // how far a chain reaches into a card
            const look = { ...tap, width: '100%', gap: narrow ? 4 : 8, padding: `4px 2px 4px ${buttonPad}px`, position: 'relative', zIndex: 2, ...(stacked && { flexDirection: 'column', gap: 2, padding: '4px 1px', textAlign: 'center' }) }
            return (
              <div key={rec.id} data-col={rec.id} data-key={rec.key} className={leavingIds.includes(rec.id) && hiding !== rec.key ? LEAVING : undefined} style={{
                position: 'relative', minWidth: 0, fontFamily: 'var(--cb-font-mono)',
                ...(cards
                  ? { ...cardBack(colorOf(rec.id)), margin: '6px 0 2px', paddingTop: 6, paddingBottom: 6, paddingLeft: stacked || !i ? side : half + 4 - buttonPad, paddingRight: stacked || i === n - 1 ? side : half + 2 }
                  : { paddingTop: 12, paddingBottom: 4, paddingLeft: side, paddingRight: side }),
              }}>
                {cards ? <CardBar color={colorOf(rec.id)} /> : <ColorEdge top={6} color={colorOf(rec.id)} />}
                {/* between this card and the one before, half on each */}
                {cards && i > 0 && <span className={`cp-roster-fade${out(rec) ? ' is-closing' : ''}`} style={{ position: 'absolute', left: -(gap + linkPx) / 2, ...(stacked ? { top: narrow ? 3 : 5 } : { top: 0, bottom: 0 }), display: 'flex', alignItems: 'center', zIndex: 3 }}>{chain(i)}</span>}
                <Name {...(!master && { type: 'button', onClick: () => onToggle(rec.key), disabled: n < 2, 'aria-label': `Hide ${p.name}` })} style={master ? look : { ...look, cursor: n < 2 ? 'default' : 'pointer' }}>
                  <Face data-face={rec.key} person={p} color={colorOf(rec.id)} size={narrow ? 22 : 26} />
                  <span data-name className={hiding === rec.key ? LEAVING : undefined} style={{ minWidth: 0, alignSelf: stacked ? 'stretch' : undefined, lineHeight: 1.25, fontSize: narrow ? 10.5 : 13, letterSpacing: 0, fontWeight: master ? 700 : 400, color: 'var(--cp-txt)' }}><WrapName name={shortName(p.name)} /></span>
                </Name>
                <div style={{ position: 'relative', zIndex: 2, paddingLeft: narrow ? 6 : 8 }}><Collapse open={status}><Status rec={rec} nowMs={nowMs} /></Collapse></div>
              </div>
            )
          })}
        </div>
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', paddingBottom: 6 }}>
          {dates.map((d, i) => heading.has(d)
            ? <Fragment key={d}>
                <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.2em', color: 'var(--cp-acc)', borderBottom: '1px solid var(--cp-border)', padding: '10px 2px 5px', marginBottom: 2 }}>{monthLabel(d.slice(0, 7)).toUpperCase()}</div>
                {row(d, i)}
              </Fragment>
            : row(d, i))}
        </div>
        <div data-room aria-hidden="true" />
        </div>
      </div>
      {dock.length > 0 && (
        <div style={{ position: 'absolute', top: 6, right: 4, maxHeight: 'calc(100% - 12px)', zIndex: 6, display: 'flex', flexDirection: 'column' }}>
          {dock.map(p => (
            <button key={p.key} type="button" onClick={() => onToggle(p.key)} aria-label={`Show ${p.person?.name}`} title={shortName(p.person?.name)} style={{ ...tap, justifyContent: 'center', width: dockPx, flex: '0 1 36px', minHeight: 0, cursor: 'pointer' }}>
              <Face data-face={p.key} person={p.person} color={p.color} size={28} style={{ opacity: 0.55 }} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
