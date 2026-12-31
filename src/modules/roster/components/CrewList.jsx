import { useEffect, useLayoutEffect, useRef } from 'react'
import { liveStatus, baseTzOf, routeShort, destOf, shortName, colorKind, flightProgress, reportTz, releaseTz } from '../../../utils/rosterCompare'
import { zoneOfIata, cityOfIata, minToHm } from '../../../utils/rosterTime'
import { personKey } from '../../../utils/rosterMonths'
import { monthBlock, blockColor } from '../../../utils/rosterStats'
import { animDurationMs, usePresence } from '../../../useTransitionAnim'
import Collapse from '../../../components/Collapse'
import { MenuChip } from '../../../components/LinkChips'
import { Face } from './PixelAvatar'
import { KIND_COLOR, hm, untilText, shortDate, dowOf, dutyTimes } from '../rosterUi'
import Chevron from '../../../components/Chevron'
import { Fade, Dot, Flt } from './ui'

const oneLine = { display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
const num = { fontWeight: 700, color: 'var(--cp-txt)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }
const dim = { fontSize: 9, letterSpacing: '0.04em', color: 'var(--cp-dim)' }
const label = { ...dim, fontSize: 10, letterSpacing: '0.14em' }
const SHOWN = 4 // rows shown above the month before "ALL n"
const CARD = 'cp-card-bg3 cp-roster-live' // a live card's face: follows Settings, Card style
const MINE = ' cp-roster-mine' // your own card: a top bar in your column heading's gradient
const onCard = { color: 'var(--cp-muted)' } // dim text is too faint on it

const STATE = {
  flying: { text: 'In flight', color: KIND_COLOR.flight },
  duty: { text: 'On duty', color: KIND_COLOR.flight },
  standby: { text: 'Standby', color: KIND_COLOR.standby },
  training: { text: 'Training', color: KIND_COLOR.training },
  off: { text: 'Off duty', color: KIND_COLOR.off },
  layover: { text: 'Layover', color: KIND_COLOR.layover },
  leave: { text: 'On leave', color: KIND_COLOR.leave },
  check: { text: 'To check', color: KIND_COLOR.awol },
  out: { text: 'No roster', color: 'var(--cp-dim)' },
}

/** What a person is doing now and what comes next, ready to show. `head`, `tail` make the status line. */
export function liveColumn(rec, nowMs) {
  const r = rec.roster
  const s = liveStatus(r, nowMs)
  const st = s.state === 'training'
    ? { ...STATE.training, color: KIND_COLOR[colorKind('training', s.duty.code)] }
    : STATE[s.state]
  const city = s.where ? cityOfIata(s.where) : ''
  let head = st.text
  let tail = ''
  let flight = null
  if (s.state === 'flying') {
    const { flt, from, to, dep, arr } = s.sector
    const depAt = hm(dep, zoneOfIata(from) ?? baseTzOf(r))
    const arrAt = hm(arr, zoneOfIata(to) ?? baseTzOf(r))
    head = flt
    tail = `${from}-${to}`
    flight = {
      flt, pct: flightProgress(s.sector, nowMs), lands: untilText(Date.parse(arr), nowMs),
      depAt, arrAt, dep: `${from} ${depAt}`, arr: `${arrAt} ${to}`,
    }
  } else if (s.state === 'duty' || s.state === 'off' || s.state === 'layover') tail = city
  else if (s.state === 'standby') tail = dutyTimes(r, s.duty)
  else if (s.state === 'training') tail = `until ${hm(s.duty.release, releaseTz(r, s.duty))}`
  else if (s.state === 'check') tail = s.duty.code
  const n = s.next
  const day = n && `${dowOf(n.date)} ${shortDate(n.date)}`
  const time = n && hm(n.report, reportTz(r, n))
  const flying = n?.kind === 'flight' && n.sectors.length > 0
  const times = n?.kind === 'standby' ? dutyTimes(r, n) : null
  const next = n && s.state !== 'out' ? {
    in: untilText(Date.parse(n.report), nowMs),
    color: KIND_COLOR[colorKind(n.kind, n.code)],
    code: n.code.split(' ')[0],
    to: flying ? `to ${destOf(r, n)}` : n.code.split(' ')[0],
    what: flying ? routeShort(n) : times ? n.code.split(' ')[0] : n.code,
    flt: flying ? n.code : null,
    times,
    when: `${day}, ${times ?? `${n.kind === 'flight' ? 'report' : 'starts'} ${time}`}`,
    brief: times ? day : `${day}, ${time}`, // a phone has a standby's times beside its code
  } : null
  const standby = s.state === 'standby' && `SBY ${tail}`
  const min = monthBlock(r, nowMs)
  const block = min === null ? null : { hours: minToHm(min), color: blockColor(min) }
  // a phone's short way to say it
  const short = s.state === 'layover' ? `${head} ${s.where}` : standby || st.text
  return { r, st, block, head, tail, short, status: standby || [head, tail].filter(Boolean).join(', '), flight, next, none: s.state === 'out' ? 'This roster does not cover today' : 'No more duties on this roster' }
}

export function ProgressBar({ f, style }) {
  const color = KIND_COLOR.flight
  return (
    <span role="progressbar" aria-label={`${f.flt} flight progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={f.pct}
      style={{ display: 'block', height: 3, borderRadius: 2, background: `color-mix(in srgb, ${color} 24%, var(--cp-bg3))`, ...style }}>
      <span style={{ display: 'block', width: `${f.pct}%`, height: '100%', borderRadius: 2, background: color, transition: 'width var(--cp-dur) var(--cb-ease)' }} />
    </span>
  )
}

// This month's block hours, coloured by how near the month's share of the year's 900 they are. `bare` (the phone): the figure alone, larger.
const Block = ({ b, bare, className, style }) => (
  <span className={className} style={{ textAlign: 'right', flexShrink: 0, whiteSpace: 'nowrap', ...style }}>
    <span style={{ ...num, color: b.color, fontSize: bare ? 22 : 18, lineHeight: 1.1 }}>{b.hours}</span>
    {!bare && <span style={{ ...dim, ...onCard, display: 'block' }}>BLOCK HOURS</span>}
  </span>
)

// Flying: departure and arrival (each in its airport's time) over the bar of the rostered time gone.
function Progress({ f }) {
  return (
    <div style={{ fontSize: 11, color: 'var(--cp-muted)', fontVariantNumeric: 'tabular-nums' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0 6px', color: 'var(--cp-txt)' }}>
        <span style={{ whiteSpace: 'nowrap' }}>{f.dep}</span>
        <span style={{ whiteSpace: 'nowrap', marginLeft: 'auto' }}>{f.arr}</span>
      </div>
      <ProgressBar f={f} style={{ height: 4, margin: '7px 0' }} />
      Lands in {f.lands}
    </div>
  )
}

// The next duty: a flight's number and route, anything else a dot in its colour and its code.
const What = ({ next }) => (next.flt ? <Flt flt={next.flt} route={next.what} /> : <><Dot color={next.color} />{next.what}</>)

const whoOf = c => [c.r.airline, c.r.person?.rank].filter(Boolean).join(' · ')
const statusLine = (c, extra, wrap) => <span key={`${c.head}${!!extra}`} className="cp-roster-fade" style={{ ...(wrap ? { display: 'block' } : oneLine), fontSize: 11.5, color: 'var(--cp-muted)' }}>{c.flight ? <Flt flt={c.flight.flt} route={c.tail} /> : <><Dot color={c.st.color} />{c.status}</>}{extra}</span>
const menuOf = (menu, name, props) => menu.length > 0 && <MenuChip trigger="⋮" ariaLabel={`Actions for ${name}`} items={menu} triggerStyle={{ fontSize: 16 }} {...props} />

// The master: one large card, everything in sight. `wide` (above the month on an upright tablet) lays it out in one line.
function MasterCard({ rec, color, nowMs, wide, menu }) {
  const c = liveColumn(rec, nowMs)
  const p = c.r.person ?? {}
  const flight = c.flight && <Progress f={c.flight} />
  return (
    <div className={CARD + MINE} style={{ borderRadius: 4, padding: wide ? '12px 8px 12px 14px' : '14px 8px 8px 14px', marginBottom: 8, display: 'flex', flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'center' : undefined, gap: wide ? 12 : 0, position: 'relative' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: wide ? '1 1 0' : undefined }}>
        <Face person={p} color={color} size={42} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>{shortName(p.name)} <span style={{ ...dim, ...onCard, fontWeight: 400, marginLeft: 4, whiteSpace: 'nowrap' }}>{whoOf(c)}</span></div>
          {statusLine(c, '', true)}
        </div>
        {!wide && c.block && <Block b={c.block} style={{ alignSelf: 'flex-start', marginRight: 6 }} />}
      </div>
      {wide
        ? <Fade show={flight} style={{ flex: '1 1 0', minWidth: 0 }}>{flight}</Fade>
        : <Collapse open={!!flight}>{flight && <div style={{ padding: '14px 8px 0 0' }}>{flight}</div>}</Collapse>}
      {/* the menu ends the line, or sits in the bottom right corner */}
      <div style={wide ? { display: 'contents' } : { display: 'flex', alignItems: 'flex-end', gap: 8 }}>
      <div style={{ minWidth: 0, margin: wide ? 0 : '14px 0 8px', flex: wide ? (c.flight ? '1.4 1 0' : '0 1 auto') : 1, display: wide ? 'flex' : 'block', alignItems: 'center', gap: 16 }}>
        {c.next ? <>
          <div style={{ flexShrink: 0 }}>
            <div style={{ ...label, ...onCard }}>NEXT DUTY IN</div>
            <div style={{ ...num, fontSize: wide ? 24 : 30, lineHeight: 1.2 }}>{c.next.in}</div>
          </div>
          <div style={{ minWidth: 0, marginTop: wide ? 0 : 8 }}>
            <div style={{ fontSize: 14, fontWeight: 500 }}><What next={c.next} /></div>
            <div style={{ fontSize: 12, color: 'var(--cp-muted)', marginTop: 3 }}>{c.next.when}</div>
          </div>
        </> : <div style={{ fontSize: 12, ...onCard }}>{c.none}</div>}
      </div>
      {wide && c.block && <Block b={c.block} />}
      {menuOf(menu, p.name)}
      </div>
    </div>
  )
}

// A phone shows one person's card at a time (keyed by person: the new one fades in).
export function PhoneCard({ rec, color, nowMs, master, menu, leaving }) {
  const c = liveColumn(rec, nowMs)
  const p = c.r.person ?? {}
  const right = c.flight ? [c.flight.lands, 'to landing'] : c.next && [c.next.in, 'to next duty']
  return (
    <div className={`${CARD} cp-roster-fade${leaving ? ' is-closing' : ''}${master ? MINE : ''}`} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 12, minHeight: 76, boxSizing: 'border-box', borderRadius: 4, padding: '8px 8px 8px 12px', marginBottom: 12, letterSpacing: 0 }}>
      <Face person={p} color={color} size={42} />
      {/* the words fade when what they are doing changes; the card itself stays, with its menu */}
      <div key={c.head} className="cp-roster-fade" style={{ flex: 1, minWidth: 0 }}>
        {/* the block hours hold the top right; what they are doing drops under a name with no room beside it */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
          <div style={{ flex: 1, minWidth: 0, fontSize: 13 }}><b>{shortName(p.name)}</b><span style={{ fontSize: 11.5, color: c.st === STATE.layover ? 'var(--cp-away)' : 'var(--cp-muted)' }}> · <span style={{ display: 'inline-block' }}>{c.short}</span></span></div>
          {c.block && <Block b={c.block} bare />}
        </div>
        {/* large text: the countdown goes under the words instead of squeezing them (88px = a three-airport route) */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px', marginTop: 2 }}>
          <div style={{ flex: '1 1 88px', minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 500 }}>
              {c.flight ? <Flt flt={c.flight.flt} route={c.tail} /> : c.next && <><What next={c.next} />{c.next.times && <> <span style={{ whiteSpace: 'nowrap' }}>{c.next.times}</span></>}</>}
            </div>
            {c.flight ? <>
              <ProgressBar f={c.flight} style={{ margin: '6px 0 3px' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontVariantNumeric: 'tabular-nums', ...onCard }}><span>{c.flight.depAt}</span><span>{c.flight.arrAt}</span></div>
            </> : <div style={{ fontSize: 11, ...onCard }}>{c.next?.brief ?? c.none}</div>}
          </div>
          {right && <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: 'auto' }}>
            <div style={{ ...num, fontSize: 16 }}>{right[0]}</div>
            <div style={{ fontSize: 11, ...onCard }}>{right[1]}</div>
          </div>}
        </div>
      </div>
      {menuOf(menu, p.name)}
    </div>
  )
}

/** The phone's crew menu, under the small faces and never past the table's box (its parent). Tap a person to show them. `shown`: the ids in the table now. */
export function CrewMenu({ open, onClose, people, colorOf, nowMs, shown, onPick }) {
  const presence = usePresence(open)
  const ref = useRef(null)
  // the table may be low on the screen: the page moves so the whole menu shows
  useEffect(() => { if (open && presence.mounted) ref.current?.scrollIntoView({ block: 'nearest', behavior: animDurationMs() ? 'smooth' : 'auto' }) }, [open, presence.mounted])
  if (!presence.mounted) return null
  return (
    <>
      {open && <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 9 }} />}
      <div ref={ref} role="menu" aria-label="Crew" className={`cp-drop-in${presence.closing ? ' is-closing' : ''}`} style={{
        position: 'absolute', right: 4, top: 64, zIndex: 10, width: 290, maxWidth: 'calc(100% - 8px)', maxHeight: 'max(180px, calc(100% - 70px))', boxSizing: 'border-box', overflowY: 'auto', overscrollBehavior: 'contain', scrollMarginBottom: 14, // it is still sliding in when measured
        background: 'var(--cp-bg3)', border: '1px solid var(--cp-border)', borderRadius: 4, boxShadow: 'var(--cb-sh2)',
      }}>
        {people.map((rec, i) => {
          const c = liveColumn(rec, nowMs)
          const p = c.r.person ?? {}
          const current = shown.includes(rec.id)
          return (
            <button key={rec.id} type="button" role="menuitem" onClick={() => onPick(rec)} aria-current={current || undefined} style={{ width: '100%', minHeight: 44, display: 'flex', alignItems: 'center', gap: 9, padding: '4px 10px', background: current ? 'var(--cp-accdim)' : 'none', border: 'none', borderTop: i ? '1px solid var(--cp-border2)' : 'none', color: 'var(--cp-txt)', fontFamily: 'var(--cb-font-mono)', letterSpacing: 0, textAlign: 'left', cursor: 'pointer' }}>
              <Face person={p} color={colorOf(rec.id)} size={26} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ ...oneLine, fontSize: 12, fontWeight: i ? 500 : 700 }}>{shortName(p.name)}</span>
                {statusLine(c)}
              </span>
              {c.next && <span style={{ ...num, fontSize: 12 }}>{c.next.in}</span>}
            </button>
          )
        })}
      </div>
    </>
  )
}

// Everyone else: a slim line, its details folded away.
function Row({ rec, color, nowMs, compared, off, wide, open, onToggle, onPick, menu }) {
  const c = liveColumn(rec, nowMs)
  const p = c.r.person ?? {}
  const countdown = usePresence(!open)
  const blockShown = usePresence(open)
  const whoShown = usePresence(wide || open)
  // closed, a flight says how long is left; open, the details do
  const status = (
    <span style={{ display: 'block', minWidth: 0 }}>
      {statusLine(c, c.flight && !open ? `, lands ${c.flight.lands}` : '', open)}
      {c.flight && countdown.mounted && <span className={`cp-roster-fade${countdown.closing ? ' is-closing' : ''}`} style={{ display: 'block' }}><ProgressBar f={c.flight} style={{ marginTop: 3 }} /></span>}
    </span>
  )
  const name = (
    <span style={{ ...(open ? { display: 'block' } : oneLine), fontSize: 13.5, fontWeight: 500 }}>
      {shortName(p.name)} {whoShown.mounted && <span className={`cp-roster-fade${whoShown.closing ? ' is-closing' : ''}`} style={{ ...dim, fontWeight: 400, marginLeft: 3, whiteSpace: 'nowrap' }}>{whoOf(c)}</span>}
    </span>
  )
  return (
    <div className="cp-roster-row" data-compared={compared} data-off={off} style={{ '--p': color }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button type="button" onClick={() => onPick(rec.id)} aria-label={off ? `Show ${p.name} in the table` : `Compare with ${p.name}`} style={{
          flex: 1, minWidth: 0, display: 'grid', alignItems: 'center', gap: 12, padding: '8px 0', minHeight: 56,
          gridTemplateColumns: wide ? '34px minmax(0, 1.4fr) minmax(0, 1.5fr) minmax(0, 1.55fr)' : '34px minmax(0, 1fr) auto',
          background: 'none', border: 'none', textAlign: 'left', fontFamily: 'var(--cb-font-mono)', letterSpacing: 0, color: 'var(--cp-txt)', cursor: 'pointer',
        }}>
          <Face person={p} color={color} size={34} />
          {wide ? <>{name}{status}</> : <span style={{ minWidth: 0 }}>{name}{status}</span>}
          <span style={{ display: 'grid', justifyItems: 'end', textAlign: 'right', minWidth: 0 }}>
            {countdown.mounted && c.next && (
              <span className={`cp-roster-fade${countdown.closing ? ' is-closing' : ''}`} style={{ gridArea: '1 / 1', display: 'flex', flexDirection: wide ? 'row-reverse' : 'column', alignItems: wide ? 'baseline' : 'flex-end', gap: wide ? 12 : 0 }}>
                <span style={{ ...num, fontSize: 15, lineHeight: 1.3 }}>{c.next.in}</span>
                <span style={{ ...oneLine, fontSize: 11, color: 'var(--cp-dim)' }}>{c.next.to}</span>
              </span>
            )}
            {blockShown.mounted && c.block && <Block b={c.block} className={`cp-roster-fade${blockShown.closing ? ' is-closing' : ''}`} style={{ gridArea: '1 / 1' }} />}
          </span>
        </button>
        <button type="button" onClick={() => onToggle(!open)} aria-expanded={open} aria-label={`Details for ${p.name}`} className="cp-btn" style={{
          background: 'none', border: 'none', boxShadow: 'none', width: 28, height: 40, minWidth: 0, padding: 0, flexShrink: 0,
        }}><Chevron open={open} className="cp-roster-chev" style={{ fontSize: 11 }} /></button>
      </div>
      <Collapse open={open}>
        <div style={{ padding: '0 0 12px 46px', fontSize: 11.5, letterSpacing: 0, color: 'var(--cp-muted)', lineHeight: 1.45 }}>
          {c.flight && <div style={{ marginBottom: 8 }}><Progress f={c.flight} /></div>}
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14 }}>
            {c.next ? (
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '2px 14px' }}>
                <div>
                  <div style={label}>NEXT DUTY IN</div>
                  <div style={{ ...num, fontSize: 20, lineHeight: 1.25 }}>{c.next.in}</div>
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ color: 'var(--cp-txt)' }}><What next={c.next} /></div>
                  <div>{c.next.when}</div>
                </div>
              </div>
            ) : <div style={{ flex: 1, color: 'var(--cp-dim)' }}>{c.none}</div>}
            {menuOf(menu, p.name, { beside: true })}
          </div>
        </div>
      </Collapse>
    </div>
  )
}

/** A person's ⋮ menu. */
export const crewMenu = (rec, master, { onIcs, onMakeMaster, onRemove }) => [
  master ? { label: 'Calendar file (.ics)', onClick: onIcs } : { label: 'Make master', onClick: () => onMakeMaster(rec.id) },
  { label: 'Remove', color: 'var(--cp-red)', onClick: () => onRemove(rec.id) },
]

const tops = el => {
  const from = el.getBoundingClientRect().top
  return Object.fromEntries([...el.querySelectorAll('[data-rid]')].map(row => [row.dataset.rid, row.getBoundingClientRect().top - from]))
}
const folded = el => new Set([...el.querySelectorAll('[data-folded="true"]')].map(row => row.dataset.rid)) // behind ALL

// Everyone imported, master first. Tapping a row moves it to the front, so it is compared with the master.
export default function CrewList({ people, comparedIds, off, colorOf, nowMs, side, wide, openRows, onToggle, all, onAll, leavingId, onPick, onMakeMaster, onRemove, onIcs, footer, readOnly }) {
  const listRef = useRef(null)
  const key = people.map(r => personKey(r.roster)).join('|')
  const before = useRef({ key, tops: null })
  // where the rows are now, read before React moves them
  if (before.current.key !== key) before.current = { key, tops: listRef.current && tops(listRef.current), folded: listRef.current && folded(listRef.current) }

  // rows glide from their old places to their new ones; a new one pops in
  useLayoutEffect(() => {
    const { tops: was, folded: wasFolded } = before.current
    before.current.tops = null
    const ms = animDurationMs()
    if (!was || !ms) return
    const el = listRef.current
    const rows = [...el.querySelectorAll('[data-rid]')]
    rows.forEach(row => row.getAnimations().forEach(a => a.cancel()))
    const now = tops(el)
    const scale = el.getBoundingClientRect().height / el.offsetHeight || 1 // app zoom: screen px to app px
    const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || 'ease'
    const spring = css('--cb-spring')
    // a row dropping behind ALL or coming out: the rest move in step with the fold (same time and curve), so nothing bounces
    const hid = folded(el)
    const folding = hid.size !== wasFolded.size || [...hid].some(id => !wasFolded.has(id))
    const glide = folding ? { duration: ms, easing: css('--cb-ease') } : { duration: ms * 2.2, easing: spring }
    for (const row of rows) {
      const id = row.dataset.rid
      const dy = (was[id] - now[id]) / scale
      if (was[id] !== undefined && hid.has(id) && !wasFolded.has(id)) {
        // it fades where it was: the row unfolding above pushes it down by its own height, so that is taken back
        row.animate([{ transform: `translateY(${dy}px)` }, { transform: `translateY(${dy - row.getBoundingClientRect().height / scale}px)` }], glide)
        continue
      }
      if (was[id] === undefined) row.animate([{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 1, transform: 'none' }], { duration: ms * 2, easing: spring })
      else if (Math.abs(dy) > 1) row.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], glide)
    }
  }, [key])

  // hidden from the table, or back in it: the row dims or lights up while it moves. Not a CSS transition: React moving the row would cancel it
  const lastOff = useRef(off)
  const offKey = off.join('|')
  useLayoutEffect(() => {
    const was = lastOff.current
    lastOff.current = off
    const ms = animDurationMs()
    if (!ms) return
    for (const el of listRef.current.querySelectorAll('[data-rid]')) {
      const dim = off.includes(el.dataset.rid)
      const row = el.querySelector('.cp-roster-row')
      if (!row || dim === was.includes(el.dataset.rid)) continue
      const timing = { duration: ms * 2.2, easing: 'ease' }
      row.firstElementChild.animate([{ opacity: dim ? 1 : 0.5 }, {}], timing)
      row.animate([{ opacity: dim ? 1 : 0 }, {}], { ...timing, pseudoElement: '::before' })
    }
  }, [offKey])

  const folds = !side && people.length > SHOWN
  return (
    <div ref={listRef} className="cp-roster-list" style={{ position: side ? undefined : 'relative', letterSpacing: 0 }}>
      {people.map((rec, i) => {
        const master = i === 0
        const menu = readOnly ? [] : crewMenu(rec, master, { onIcs, onMakeMaster, onRemove })
        const who = personKey(rec.roster) // not the record: another month is still the same row
        return (
          <div key={who} data-rid={who} data-folded={!master && folds && !all && i >= SHOWN} className={leavingId === rec.id ? 'cp-roster-pop is-closing' : undefined}>
            {/* keyed: a row that becomes the master's card, or the other way round, fades in */}
            {master
              ? <div key="card" className="cp-roster-fade"><MasterCard rec={rec} color={colorOf(rec.id)} nowMs={nowMs} wide={wide} menu={menu} /></div>
              : <div key="row" className="cp-roster-fade">
                  <Collapse open={!folds || all || i < SHOWN}>
                    <Row rec={rec} color={colorOf(rec.id)} nowMs={nowMs} compared={comparedIds.includes(rec.id)} off={off.includes(who)} wide={wide}
                      open={!!openRows[who]} onToggle={open => onToggle(who, open)} onPick={onPick} menu={menu} />
                  </Collapse>
                </div>}
          </div>
        )
      })}
      <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '9px 0 12px' }}>
        <Fade show={folds}>
          <button type="button" onClick={onAll} aria-expanded={all} className="cp-btn" style={{ boxShadow: 'var(--cp-key)', padding: '8px 10px', whiteSpace: 'nowrap' }}>
            {all ? 'LESS' : `ALL ${people.length}`} <Chevron open={all} style={{ marginLeft: 4 }} />
          </button>
        </Fade>
      </div>
      {footer}
    </div>
  )
}
