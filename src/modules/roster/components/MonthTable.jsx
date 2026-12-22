import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import PixelAvatar from './PixelAvatar'
import { animDurationMs } from '../../../useTransitionAnim'
import { dayCell, periodDates, routeShort, covers, jumpDate, cellColorKind, reportTz, releaseTz } from '../../../utils/rosterCompare'
import { msToLocal } from '../../../utils/rosterTime'
import { KIND_COLOR, KIND_LABEL, dowOf, dayNum, hm } from '../rosterUi'

const mono = 'var(--cb-font-mono)'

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

// What one block says. Times are local station times, as the roster prints them.
function blockText(rec, cell) {
  const r = rec.roster
  const lead = cell.own[0] ?? cell.carry[0]
  if (cell.kind === 'none') return { top: '—', bottom: '' }
  if (!lead) return { top: KIND_LABEL[cell.kind], bottom: cell.kind === 'ro' ? 'Request off' : '' }
  const start = reportTz(r, lead)
  const end = releaseTz(r, lead)
  if (lead.kind === 'flight') {
    const fin = cell.own.length ? '' : `↓ until ${hm(lead.release, end)}`
    const carryAfter = cell.own[0] && msToLocal(Date.parse(lead.release), end).date > cell.date
    return {
      top: `${lead.code} ${routeShort(lead)}`,
      bottom: fin || `${hm(lead.report, start)}–${hm(lead.release, end)}${carryAfter ? ' ⁺¹' : ''}`,
    }
  }
  if (lead.kind === 'standby') return { top: lead.code.split(' ')[0], bottom: cell.own.length ? `${hm(lead.report, start)}–${hm(lead.release, end)}` : `↓ until ${hm(lead.release, end)}` }
  if (lead.kind === 'training') return { top: lead.code, bottom: `${hm(lead.report, start)}–${hm(lead.release, end)}` }
  if (lead.kind === 'awol' || lead.kind === 'other') return { top: lead.code, bottom: 'to check' }
  return { top: KIND_LABEL[cell.kind], bottom: cell.kind === 'ro' ? 'Request off' : '' }
}

function Block({ rec, cell, master, big, onOpen }) {
  const color = KIND_COLOR[cellColorKind(cell)]
  const t = blockText(rec, cell)
  const tappable = cell.duties.length > 0
  const common = {
    display: 'block', width: '100%', textAlign: 'left', borderRadius: 4, fontFamily: mono, cursor: tappable ? 'pointer' : 'default', overflow: 'hidden',
    padding: big ? '12px 12px' : master ? '8px 10px' : '6px 8px', minHeight: big ? 74 : master ? 46 : 38,
  }
  const style = master
    ? { ...common, background: `color-mix(in srgb, ${color} ${cell.busy ? 42 : 28}%, var(--cp-bg2))`, border: '1px solid transparent', borderLeft: `5px solid ${color}`, color: 'var(--cp-txt)' }
    : { ...common, background: 'transparent', border: `1px solid ${cell.kind === 'none' ? 'var(--cp-border)' : `color-mix(in srgb, ${color} 45%, var(--cp-border))`}`, color: 'var(--cp-dim)' }
  const inner = (
    <>
      <span style={{ display: 'block', fontSize: big ? 15 : master ? 13 : 11, fontWeight: master ? 700 : 500, letterSpacing: '0.04em', color: master ? 'var(--cp-txt)' : undefined, ...(big ? { whiteSpace: 'normal', overflowWrap: 'anywhere' } : { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }) }}>{t.top}</span>
      {t.bottom && <span style={{ display: 'block', fontSize: big ? 12 : master ? 11 : 10, marginTop: big ? 3 : 1, color: master ? 'var(--cp-txt)' : 'var(--cp-dim)', opacity: master ? 0.8 : 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.bottom}</span>}
    </>
  )
  return tappable
    ? <button onClick={() => onOpen(rec, cell)} className="cp-roster-block" style={style}>{inner}</button>
    : <div style={style}>{inner}</div>
}

// The month: one row per date, the master's block wide and solid, the compared ones outlined and muted.
// A date everyone is free becomes one full-width bar.
export default function MonthTable({ recs, colorOf, todayIso, onOpen, onMakeMaster, onRemove, onIcs }) {
  const dates = periodDates(recs[0].roster)
  const boxRef = useRef(null)
  const headRef = useRef(null)
  const jumpTo = jumpDate(dates, todayIso)
  const rowOf = date => boxRef.current?.querySelector(`[data-date="${date}"]`)
  // First row of the entrance animation (null: none). Set only after positioning: the rise moves rows with a
  // transform, which would spoil the measuring.
  const [riseFrom, setRiseFrom] = useState(null)
  const timer = useRef(0)
  // Opens on jumpTo. Once per mount: the caller remounts it (key) when the compared people change.
  useLayoutEffect(() => {
    const el = jumpTo && rowOf(jumpTo)
    if (el) settle(boxRef.current, headRef.current, el)
    setRiseFrom(Math.max(0, dates.indexOf(jumpTo)))
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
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
    // once it has stood still (or 1.5s), correct again and blink the days up to today twice
    let last = start, still = 0, waited = 0
    const watch = () => {
      still = box.scrollTop === last ? still + 50 : 0
      last = box.scrollTop
      waited += 50
      if (still < 100 && waited < 1500) { timer.current = setTimeout(watch, 50); return }
      settle(box, headRef.current, el)
      for (const d of dates.slice(dates.indexOf(jumpTo), dates.indexOf(todayIso) + 1)) {
        const row = rowOf(d)
        if (!row) continue
        row.classList.remove('cp-link-flash')
        void row.offsetWidth
        row.classList.add('cp-link-flash')
        row.addEventListener('animationend', () => row.classList.remove('cp-link-flash'), { once: true })
      }
    }
    timer.current = setTimeout(watch, 50)
  }
  const n = recs.length
  const grid = `52px repeat(${n}, minmax(0, 1fr))`
  const row = (date, at) => {
    const cells = recs.map(rec => dayCell(rec.roster, date))
    const allFree = n > 1 && cells.every((c, i) => !c.busy && covers(recs[i].roster, date))
    const today = date === todayIso
    const weekend = ['Sat', 'Sun'].includes(dowOf(date))
    const riseI = riseFrom === null ? -1 : at - riseFrom
    const rises = riseI >= 0 && riseI < 14
    return (
      <div key={date} data-date={date} className={rises ? 'cp-roster-rise' : undefined} style={{
        ...(rises ? { '--rise-i': riseI } : {}), display: 'grid', gridTemplateColumns: allFree ? '52px minmax(0, 1fr)' : grid, gap: 6, alignItems: 'stretch',
        padding: today ? '3px 0' : '2px 0', margin: today ? '8px 0' : 0, borderRadius: 1, background: today ? 'color-mix(in srgb, var(--cp-today) 12%, transparent)' : 'transparent',
        // the frame is drawn outside the row (3px of the same tint, then a 2px outline), so today's blocks line up with the others;
        // the corners grow with that distance, so 1px here gives about 4px on the frame
        boxShadow: today ? '0 0 0 3px color-mix(in srgb, var(--cp-today) 12%, transparent)' : 'none',
        outline: today ? '2px solid var(--cp-today)' : 'none', outlineOffset: 3,
      }}>
        <div style={{ fontFamily: mono, textAlign: 'center', paddingTop: today ? 8 : 5 }}>
          <div style={{ fontSize: today ? 22 : 16, fontWeight: 500, color: today ? 'var(--cp-today)' : weekend ? 'var(--cp-weekend)' : 'var(--cp-txt)' }}>{dayNum(date)}</div>
          <div style={{ fontSize: 10, letterSpacing: '0.08em', color: weekend ? 'var(--cp-weekend)' : 'var(--cp-dim)' }}>{dowOf(date).toUpperCase()}</div>
          {today && <div style={{ fontSize: 8, letterSpacing: '0.1em', color: 'var(--cp-today)', marginTop: 3 }}>TODAY</div>}
        </div>
        {allFree
          ? <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontFamily: mono, fontSize: today ? 14 : 12, fontWeight: 500, letterSpacing: '0.1em', color: 'var(--cp-green)', background: 'color-mix(in srgb, var(--cp-green) 14%, var(--cp-bg2))', border: '1px solid color-mix(in srgb, var(--cp-green) 55%, transparent)', borderRadius: 4, minHeight: today ? 74 : 46 }}>
              ✦ {n === 2 ? 'BOTH FREE' : 'ALL FREE'}
            </div>
          : recs.map((rec, i) => <Block key={rec.id} rec={rec} cell={cells[i]} master={i === 0} big={today} onOpen={onOpen} />)}
      </div>
    )
  }
  return (
    <div>
      <div ref={boxRef} className="cp-roster-scroll" style={{ position: 'relative', overflowY: 'auto', overflowX: 'hidden', border: '1px solid var(--cp-border)', borderRadius: 4 }}>
        <div style={{ padding: '0 8px' }}>
        <div ref={headRef} className="cp-roster-head" style={{ display: 'grid', gridTemplateColumns: grid, gap: 6, position: 'sticky', top: 0, zIndex: 5, margin: '0 -8px', padding: '0 8px', background: 'var(--cp-bg2)' }}>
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
            const master = i === 0
            const color = colorOf(rec.id)
            const p = rec.roster.person ?? {}
            return (
              <div key={rec.id} style={{
                minWidth: 0, position: 'relative', padding: '14px 30px 11px 10px', minHeight: 92, boxSizing: 'border-box',
              }}>
                <span style={{ display: 'block', position: 'relative', width: master ? 32 : 26, height: master ? 32 : 26, borderRadius: '50%', boxSizing: 'border-box', border: `2px solid ${color}`, background: `color-mix(in srgb, ${color} 22%, var(--cp-bg3))`, marginBottom: 6 }}>
                  <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', overflow: 'hidden' }}><PixelAvatar person={p} /></span>
                </span>
                <div style={{ fontFamily: mono, fontSize: master ? 'clamp(11.5px, 3.3vw, 14px)' : 'clamp(10.5px, 2.9vw, 12px)', fontWeight: 500, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--cp-txt)', lineHeight: 1.25, overflowWrap: 'anywhere' }}>
                  {p.name ?? 'UNKNOWN'}
                </div>
                <div style={{ fontFamily: mono, fontSize: master ? 11 : 10.5, letterSpacing: '0.1em', color: 'var(--cp-dim)', marginTop: 3 }}>
                  {[p.rank, p.staffNo].filter(Boolean).join(' · ')}
                </div>
                <div style={{ position: 'absolute', top: 8, right: 4, bottom: 7, width: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between' }}>
                  <button onClick={() => onRemove(rec.id)} aria-label={`Remove ${p.name}`} className="cp-btn" style={{
                    width: 24, height: 24, minWidth: 0, padding: 0, boxShadow: 'var(--cp-key)', border: '1px solid color-mix(in srgb, var(--cp-red) 40%, transparent)', background: 'color-mix(in srgb, var(--cp-red) 10%, var(--cb-surface-2))', color: 'var(--cp-red)', fontSize: 11, lineHeight: 1,
                  }}>✕</button>
                  {master && (
                    <button onClick={onIcs} aria-label="Download your roster as a calendar file" title="Download calendar (.ics)" className="cp-btn" style={{
                      width: 24, height: 24, minWidth: 0, padding: 0, boxShadow: 'var(--cp-key)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <rect x="2" y="3" width="12" height="11" rx="1" /><path d="M2 6.5h12M5 1.5v3M11 1.5v3M8 8.5v3.2M6.4 10.2L8 11.8l1.6-1.6" />
                      </svg>
                    </button>
                  )}
                  {!master && (
                    <button onClick={() => onMakeMaster(rec.id)} aria-label={`Make ${p.name} the master roster`} title="Make master" className="cp-btn" style={{
                      width: 24, height: 24, minWidth: 0, padding: 0, boxShadow: 'var(--cp-key)', fontSize: 13, lineHeight: 1,
                    }}>★</button>
                  )}
                </div>
                <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: master ? 3 : 2, borderRadius: 1, background: `linear-gradient(90deg, ${color}, color-mix(in srgb, ${color} 15%, transparent))` }} />
              </div>
            )
          })}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: FADE, paddingBottom: 6 }}>
          {dates.map((d, i) => row(d, i))}
        </div>
        {/* room under the last day, so the jump can put its day at the top whatever the date */}
        <div aria-hidden="true" className="cp-roster-scroll" />
        </div>
      </div>
    </div>
  )
}











