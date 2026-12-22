import { useLayoutEffect, useRef } from 'react'
import { liveStatus, baseTzOf, routeShort, firstName, colorKind, flightProgress, reportTz, releaseTz } from '../../../utils/rosterCompare'
import { zoneOfIata } from '../../../utils/rosterTime'
import { animDurationMs, usePresence } from '../../../useTransitionAnim'
import Collapse from '../../../components/Collapse'
import { MenuChip } from '../../../components/LinkChips'
import PixelAvatar from './PixelAvatar'
import { KIND_COLOR, hm, untilText, shortDate } from '../rosterUi'

const mono = 'var(--cb-font-mono)'
const oneLine = { display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
const num = { fontWeight: 700, color: 'var(--cp-txt)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }
const dim = { fontSize: 9, letterSpacing: '0.04em', color: 'var(--cp-dim)' }
const SHOWN = 4 // rows shown above the month before "ALL n"

// off / leave: the lighter grey, the duty grey is too dim as text
const STATE = {
  flying: { text: 'IN FLIGHT', color: KIND_COLOR.flight, icon: '✈' },
  duty: { text: 'ON DUTY', color: KIND_COLOR.flight, icon: '●' },
  standby: { text: 'STANDBY', color: KIND_COLOR.standby, icon: '◔' },
  training: { text: 'TRAINING', color: KIND_COLOR.training, icon: '▣' },
  off: { text: 'OFF DUTY', color: 'var(--cp-muted)', icon: '✓' },
  layover: { text: 'LAYOVER', color: 'var(--cp-txt)', icon: '☾' },
  leave: { text: 'ON LEAVE', color: 'var(--cp-muted)', icon: '☀' },
  check: { text: 'TO CHECK', color: KIND_COLOR.awol, icon: '!' },
  out: { text: 'NO ROSTER', color: 'var(--cp-dim)', icon: '–' },
}

/** What a person is doing now and what comes next, ready to show. `head` · `tail` is the status line. */
export function liveColumn(rec, nowMs) {
  const r = rec.roster
  const s = liveStatus(r, nowMs)
  const st = s.state === 'training'
    ? { ...STATE.training, color: KIND_COLOR[colorKind('training', s.duty.code)] }
    : STATE[s.state]
  let head = `${st.icon} ${st.text}`
  let tail = ''
  let flight = null
  if (s.state === 'flying') {
    const { flt, from, to, dep, arr } = s.sector
    head = `${st.icon} ${flt}`
    tail = `${from}-${to}`
    flight = {
      flt, pct: flightProgress(s.sector, nowMs), lands: untilText(Date.parse(arr), nowMs),
      dep: `${from} ${hm(dep, zoneOfIata(from) ?? baseTzOf(r))}`, arr: `${hm(arr, zoneOfIata(to) ?? baseTzOf(r))} ${to}`,
    }
  } else if (s.state === 'duty') tail = s.where ? `in ${s.where}` : ''
  else if (s.state === 'standby' || s.state === 'training') tail = `until ${hm(s.duty.release, releaseTz(r, s.duty))}`
  else if (s.state === 'check') tail = s.duty.code
  else if (s.state === 'off' || s.state === 'layover') tail = s.where ?? ''
  const n = s.next
  const next = n && s.state !== 'out' ? {
    in: untilText(Date.parse(n.report), nowMs),
    color: KIND_COLOR[colorKind(n.kind, n.code)],
    code: n.code.split(' ')[0],
    what: n.kind === 'flight' ? `${n.code} ${routeShort(n)}` : n.code,
    when: `${shortDate(n.date)} ${hm(n.report, reportTz(r, n))}`,
  } : null
  return { r, st, head, tail, flight, next, none: s.state === 'out' ? 'This roster does not cover today' : 'No more duties on this roster' }
}

export function ProgressBar({ f, style }) {
  const color = KIND_COLOR.flight
  return (
    <span role="progressbar" aria-label={`${f.flt} flight progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={f.pct}
      style={{ display: 'block', height: 3, borderRadius: 2, background: `color-mix(in srgb, ${color} 24%, var(--cp-bg3))`, ...style }}>
      <span style={{ display: 'block', width: `${f.pct}%`, height: '100%', borderRadius: 2, background: color }} />
    </span>
  )
}

// Flying, in the details: departure and arrival (each in its airport's time) over the bar of the rostered time gone.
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

const Square = ({ color }) => <span aria-hidden="true" style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: color, marginRight: 5 }} />

function Row({ rec, color, nowMs, master, compared, wide, open, onToggle, onPick, menu }) {
  const c = liveColumn(rec, nowMs)
  const p = c.r.person ?? {}
  const name = firstName(p.name).toUpperCase()
  const who = [c.r.airline, p.rank].filter(Boolean).join(' · ')
  // closed, a flight says how long is left; open, the route (the times are in the details)
  const status = c.flight && !open ? `${c.head} · lands ${c.flight.lands}` : [c.head, c.tail].filter(Boolean).join(' · ')
  const countdown = usePresence(!open)
  const Head = master ? 'div' : 'button'
  const statusLine = (
    <span style={{ display: 'block', minWidth: 0 }}>
      <span key={c.st.text} className="cp-roster-fade" style={{ ...oneLine, ...(wide ? {} : { whiteSpace: 'normal' }), fontSize: 11, letterSpacing: '0.02em', color: c.st.color }}>{status}</span>
      {c.flight && !open && <ProgressBar f={c.flight} style={{ marginTop: 3 }} />}
    </span>
  )
  const nameLine = (
    <span style={{ ...oneLine, fontSize: 12.5, fontWeight: 500, letterSpacing: '0.06em', color: 'var(--cp-txt)' }}>
      {master ? '★ ' : ''}{name}{(wide || open) && <span style={{ ...dim, marginLeft: 7 }}>{who}</span>}
    </span>
  )
  return (
    <div className="cp-roster-row" data-compared={compared} style={{ '--p': color }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Head {...(master ? {} : { type: 'button', onClick: () => onPick(rec.id), 'aria-label': `Compare with ${p.name}` })} style={{
          flex: 1, minWidth: 0, display: 'grid', alignItems: 'center', gap: 9, padding: '7px 0', minHeight: 46,
          gridTemplateColumns: wide ? '30px minmax(0, 1.05fr) minmax(0, 1.3fr) minmax(0, 1.9fr)' : '30px minmax(0, 1fr) auto',
          background: 'none', border: 'none', textAlign: 'left', fontFamily: mono, color: 'var(--cp-txt)', cursor: master ? 'default' : 'pointer',
        }}>
          <span style={{ position: 'relative', width: 30, height: 30, borderRadius: '50%', boxSizing: 'border-box', border: `2px solid ${color}`, background: `color-mix(in srgb, ${color} 22%, var(--cp-bg3))` }}>
            <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', overflow: 'hidden' }}><PixelAvatar person={p} /></span>
          </span>
          {wide ? <>{nameLine}{statusLine}</> : <span style={{ minWidth: 0 }}>{nameLine}{statusLine}</span>}
          <span style={{ textAlign: 'right' }}>
            {countdown.mounted && c.next && (
              <span className={`cp-roster-fade${countdown.closing ? ' is-closing' : ''}`} style={{ display: 'flex', flexDirection: wide ? 'row-reverse' : 'column', alignItems: wide ? 'baseline' : 'flex-end', gap: wide ? 12 : 0 }}>
                <span style={{ ...num, fontSize: master ? 19 : 16, lineHeight: 1.25 }}>{c.next.in}</span>
                <span style={{ fontSize: 10.5, color: 'var(--cp-muted)', whiteSpace: 'nowrap' }}><Square color={c.next.color} />{wide ? `${c.next.code} · ${c.next.when}` : c.next.code}</span>
              </span>
            )}
          </span>
        </Head>
        <button type="button" onClick={() => onToggle(!open)} aria-expanded={open} aria-label={`Details for ${p.name}`} className="cp-btn" style={{
          boxShadow: 'var(--cp-key)', width: 30, height: 30, minWidth: 0, padding: 0, flexShrink: 0,
        }}><span aria-hidden="true" className="cp-roster-chev" style={{ transform: open ? 'rotate(180deg)' : 'none' }}>▾</span></button>
      </div>
      <Collapse open={open}>
        <div style={{ padding: '0 0 10px 39px', fontSize: 11.5, color: 'var(--cp-muted)', lineHeight: 1.45 }}>
          {c.flight && <div style={{ marginBottom: 8 }}><Progress f={c.flight} /></div>}
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14 }}>
            {c.next ? (
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '2px 14px' }}>
                <div>
                  <div style={{ ...dim, letterSpacing: '0.14em' }}>NEXT DUTY IN</div>
                  <div style={{ ...num, fontSize: master ? 23 : 20, lineHeight: 1.25 }}>{c.next.in}</div>
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ color: 'var(--cp-txt)' }}><Square color={c.next.color} />{c.next.what}</div>
                  <div>{c.next.when}</div>
                </div>
              </div>
            ) : <div style={{ flex: 1, color: 'var(--cp-dim)' }}>{c.none}</div>}
            <MenuChip trigger="⋮" ariaLabel={`Actions for ${p.name}`} beside items={menu} />
          </div>
        </div>
      </Collapse>
    </div>
  )
}

const tops = el => {
  const from = el.getBoundingClientRect().top
  return Object.fromEntries([...el.querySelectorAll('[data-rid]')].map(row => [row.dataset.rid, row.getBoundingClientRect().top - from]))
}

// Everyone imported, master first. Tapping a row moves it to the front, so it is compared with the master.
export default function CrewList({ people, comparedIds, colorOf, nowMs, side, wide, openRows, onToggle, all, onAll, leavingId, onPick, onMakeMaster, onRemove, onIcs, onImport, importDisabled, free }) {
  const listRef = useRef(null)
  const key = people.map(r => r.id).join('|')
  const before = useRef({ key, tops: null })
  // where the rows are now, read before React moves them
  if (before.current.key !== key) before.current = { key, tops: listRef.current && tops(listRef.current) }

  // rows glide from their old places to their new ones; a new one pops in
  useLayoutEffect(() => {
    const was = before.current.tops
    before.current.tops = null
    const ms = animDurationMs()
    if (!was || !ms) return
    const el = listRef.current
    const rows = [...el.querySelectorAll('[data-rid]')]
    rows.forEach(row => row.getAnimations().forEach(a => a.cancel()))
    const now = tops(el)
    const scale = el.getBoundingClientRect().height / el.offsetHeight || 1 // app zoom: screen px to app px
    const spring = getComputedStyle(document.documentElement).getPropertyValue('--cb-spring').trim() || 'ease'
    for (const row of rows) {
      const id = row.dataset.rid
      const dy = (was[id] - now[id]) / scale
      if (was[id] === undefined) row.animate([{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 1, transform: 'none' }], { duration: ms * 2, easing: spring })
      else if (Math.abs(dy) > 1) row.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: ms * 2.2, easing: spring })
    }
  }, [key])

  const folds = !side && people.length > SHOWN
  return (
    <div ref={listRef} className="cp-roster-list" style={{ position: side ? undefined : 'relative' }}>
      {people.map((rec, i) => {
        const master = i === 0
        return (
          <div key={rec.id} data-rid={rec.id} className={leavingId === rec.id ? 'cp-roster-pop is-closing' : undefined}>
            <Collapse open={!folds || all || i < SHOWN}>
              <Row rec={rec} color={colorOf(rec.id)} nowMs={nowMs} master={master} compared={comparedIds.includes(rec.id)} wide={wide}
                open={openRows[rec.id] ?? (side && master)} onToggle={open => onToggle(rec.id, open)} onPick={onPick}
                menu={[
                  master ? { label: 'Download calendar file', onClick: onIcs } : { label: 'Make master', onClick: () => onMakeMaster(rec.id) },
                  { label: 'Remove', color: 'var(--cp-red)', onClick: () => onRemove(rec.id) },
                ]} />
            </Collapse>
          </div>
        )
      })}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '9px 0 12px' }}>
        <div style={{ fontSize: 10, letterSpacing: '0.04em', color: 'var(--cp-dim)' }}>{free}</div>
        <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
          {folds && (
            <button type="button" onClick={onAll} aria-expanded={all} className="cp-btn" style={{ boxShadow: 'var(--cp-key)', padding: '8px 10px', whiteSpace: 'nowrap' }}>
              {all ? 'LESS ▴' : `ALL ${people.length} ▾`}
            </button>
          )}
          <button type="button" onClick={onImport} disabled={importDisabled} aria-label="Import roster" className="cp-btn" style={{
            boxShadow: 'var(--cp-key)', padding: '8px 10px', whiteSpace: 'nowrap', color: 'var(--cp-acc)', borderColor: 'var(--cp-acc)', background: 'var(--cp-accdim)', opacity: importDisabled ? 0.4 : 1,
          }}>+ IMPORT</button>
        </div>
      </div>
    </div>
  )
}
