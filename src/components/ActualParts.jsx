import { useState } from 'react'
import { fmtHm } from '../utils/ofpTimes'
import { dutyStamp } from '../utils/dutyStamp'
import { fmtDeltaMin, fmtDeltaKg, chipTone, profileScale } from '../utils/actualCompare'
import Chevron from './Chevron'

// The pieces of the Flight Details tab's ACTUAL view (FlightDetailsTab.jsx). The planned tab is never changed:
// every piece here folds in beside the plan, in --cp-actual, and folds away again on PLANNED. The folds, the
// profile's drawing and the figures' staggered fade are the `.fd-*` rules in index.css (they run at the app's
// animation speed, and not at all when animations are off).

const mono = { fontFamily: 'var(--cb-font-mono)' }
const ACT = 'var(--cp-actual)'
const soft = pct => `color-mix(in srgb, ${ACT} ${pct}%, transparent)`
export const kgFmt = n => (n == null ? '—' : n.toLocaleString('en-US'))
export const utcHm = iso => /T(\d\d:\d\d)/.exec(iso ?? '')?.[1] ?? '—'
const stamp = ms => `${new Date(ms).toUTCString().slice(5, 22).toUpperCase()}Z`   // "26 NOV 2026 08:05Z"

// A section that folds open under the plan.
export function Ae({ open, children, style }) {
  return <div className="fd-ae" data-open={!!open} aria-hidden={!open} style={style}><div className="fd-in">{children}</div></div>
}

// A bit of text that grows in beside a plan figure (the aircraft type beside the tail's).
export function Ie({ open, children }) {
  return <span className="fd-ie" data-open={!!open}>&nbsp;· {children}</span>
}

// A difference chip: green or red by its sign. `kind` 'more-bad' (times, burn, ZFW, TOW: less or early is green) or
// 'plain' (block and arrival fuel: plus is green). No difference, no chip.
export function Delta({ value, unit = 'min', kind = 'more-bad' }) {
  const text = unit === 'min' ? fmtDeltaMin(value) : fmtDeltaKg(value)
  const tone = chipTone(value, kind)
  if (!text || !tone) return null
  const color = tone === 'good' ? 'var(--cp-green)' : 'var(--cp-red)'
  return <span style={{ ...mono, display: 'inline-block', fontSize: 10, letterSpacing: '0.04em', border: `1px solid ${color}`, color, borderRadius: 4, padding: '2px 5px', whiteSpace: 'nowrap' }}>{text}</span>
}

// "ACT 6:28 [−0:22]": the actual under its plan figure.
export function ActLine({ label = 'ACT', big, children, delta }) {
  if (children == null || children === '—') return null
  return (
    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 6px', marginTop: 5 }}>
      <span style={{ ...mono, fontSize: 8, fontWeight: 700, letterSpacing: '0.12em', color: ACT, opacity: 0.85 }}>{label}</span>
      <span style={{ ...mono, fontSize: big ? 15 : 13, color: ACT }}>{children}</span>
      {delta}
    </div>
  )
}

export function Pairs({ children, bare }) {
  return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(128px, 1fr))', gap: '10px 14px', ...(bare ? {} : { marginTop: 12, paddingTop: 10, borderTop: `1px dashed ${soft(45)}` }) }}>{children}</div>
}
export function Pair({ label, children }) {
  if (children == null || children === '—') return null
  return (
    <div>
      <div className="cp-label" style={{ margin: '0 0 4px', fontSize: 9 }}>{label}</div>
      <div style={{ ...mono, fontSize: 13, lineHeight: 1.25, color: ACT }}>{children}</div>
    </div>
  )
}

// The verdict between STD and STA, counted against the OFP's STA: EARLY / ON TIME / DELAY.
export function Verdict({ open, verdict }) {
  const color = verdict && (verdict.word === 'DELAY' ? 'var(--cp-red)' : 'var(--cp-green)')
  return (
    <div className="fd-endmid" data-open={!!open && !!verdict}>
      <div className="fd-in">
        {verdict && (
          <>
            <div style={{ ...mono, fontSize: 10, fontWeight: 700, letterSpacing: '0.14em', whiteSpace: 'nowrap', color }}>{verdict.word}</div>
            {verdict.word !== 'ON TIME' && <div style={{ ...mono, fontSize: 15, marginTop: 3, color }}>{fmtHm(verdict.min)}</div>}
          </>
        )}
      </div>
    </div>
  )
}

// Off block, taxi out, take off, landing, taxi in, on block: a flight profile drawn to scale (a short taxi is short, a long
// cruise is long) with a thin line from each part down to its figure, so the six figures stay evenly spaced and readable.
// The climb and descent shapes are for looks only (CVR has no climb time). Nothing when the times are missing or wrong.
export function ActualProfile({ a, cmp, open }) {
  const scale = profileScale(a)
  if (!scale) return null
  const pTo = scale.takeOff, pLd = scale.landing
  const G = 44, C = 8, H = 82, c = Math.min(5, (pLd - pTo) / 4)   // ground and cruise level in the drawing
  const air = `M${pTo} ${G} C${pTo + c * 0.6} ${G} ${pTo + c * 0.4} ${C} ${pTo + c} ${C} L${pLd - c} ${C} C${pLd - c * 0.4} ${C} ${pLd - c * 0.6} ${G} ${pLd} ${G}`
  const leads = [[0, 8.33, 'e'], [pTo / 2, 25, 't'], [pTo, 41.67, 'e'], [pLd, 58.33, 'e'], [(pLd + 100) / 2, 75, 't'], [100, 91.67, 'e']]
  const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' }
  const dot = (x, ring) => (
    <i key={x} style={{ position: 'absolute', left: `${x}%`, top: 39.5, width: 9, height: 9, marginLeft: -4.5, borderRadius: '50%', boxSizing: 'border-box',
      ...(ring ? { background: 'var(--cp-bg2)', border: `2px solid ${ACT}` } : { background: ACT, boxShadow: '0 0 0 3px var(--cp-bg2)' }) }} />
  )
  const ev = (label, value, delta) => (
    <div style={{ textAlign: 'center', minWidth: 0 }}>
      <div className="fd-al2" style={{ ...mono, fontSize: 8, lineHeight: 1.2, letterSpacing: '0.08em', color: 'var(--cp-dim)' }}>{label}</div>
      <div className="fd-av2" style={{ ...mono, fontSize: 15, lineHeight: 1.3, color: ACT, marginTop: 3 }}>{value}</div>
      {delta && <div style={{ marginTop: 5 }}>{delta}</div>}
    </div>
  )
  const tx = (label, min) => (
    <div style={{ textAlign: 'center', minWidth: 0 }}>
      <div className="fd-al2" style={{ ...mono, fontSize: 8, lineHeight: 1.2, letterSpacing: '0.08em', color: 'var(--cp-dim)' }}>{label}</div>
      <div className="fd-av3" style={{ ...mono, fontSize: 11, lineHeight: 1.3, color: ACT, opacity: 0.85, marginTop: 3 }}>{fmtHm(min) ?? '—'}</div>
    </div>
  )
  return (
    <div style={{ marginTop: 14, padding: '12px 6px 0', borderTop: `1px dashed ${soft(45)}` }}>
      <div className="fd-prof" data-open={!!open} role="img"
        aria-label={`Flight profile, to scale: off block ${utcHm(a.offBlock)}, take off ${utcHm(a.takeOff)}, landing ${utcHm(a.landing)}, on block ${utcHm(a.onBlock)} UTC`}>
        <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }}>
          <path d={`${air} Z`} style={{ fill: soft(13), stroke: 'none' }} />
          <path d={`M0 ${G} L${pTo} ${G} M${pLd} ${G} L100 ${G}`} vectorEffect="non-scaling-stroke" style={{ ...line, stroke: soft(60), strokeWidth: 1.5, strokeDasharray: '3 4' }} />
          <path d={air} vectorEffect="non-scaling-stroke" style={{ ...line, stroke: ACT, strokeWidth: 2.2, filter: `drop-shadow(0 0 4px ${soft(55)})` }} />
          {leads.map(([x1, x2, k]) => (
            <path key={`${k}${x2}`} d={`M${x1} ${G} C${x1} ${G + 20} ${x2} ${G + 18} ${x2} ${H}`} vectorEffect="non-scaling-stroke"
              style={{ ...line, stroke: k === 'e' ? soft(75) : soft(45), strokeWidth: k === 'e' ? 1.2 : 1, ...(k === 't' ? { strokeDasharray: '2 3' } : {}) }} />
          ))}
        </svg>
        {dot(0)}{dot(pTo, true)}{dot(pLd, true)}{dot(100)}
        <span style={{ ...mono, position: 'absolute', left: '50%', top: -3, transform: 'translateX(-50%)', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', color: ACT, background: 'var(--cp-bg2)', padding: '3px 6px', borderRadius: 4, whiteSpace: 'nowrap' }}>
          ✈{cmp.flightMin != null && ` ${fmtHm(cmp.flightMin)}`}
        </span>
      </div>
      <div className="fd-cols" data-open={!!open} style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '0 2px', marginTop: 8 }}>
        {ev('OFF BLOCK', utcHm(a.offBlock), <Delta value={cmp.offDelta} />)}
        {tx('TAXI OUT', a.taxiOutMin)}
        {ev('TAKE OFF', utcHm(a.takeOff))}
        {ev('LANDING', utcHm(a.landing))}
        {tx('TAXI IN', a.taxiInMin)}
        {ev('ON BLOCK', utcHm(a.onBlock), <Delta value={cmp.onDelta} />)}
      </div>
    </div>
  )
}

// The crew: pilots (who flew and who monitored), anyone else CVR lists (instructor, engineer, observers), then the cabin crew,
// which stays folded until tapped. Returns the card's inside; the tab draws the card.
const ROLE = { INSTRUCTOR: 'INS', ENGINEER: 'ENG' }
export const crewCount = crew => crew.pilots.length + crew.others.length + crew.cabin.length
// `duty` ({ report, end }, ISO UTC, what the pilot filed on the flight's report): shown above the crew.
export function ActualCrew({ crew, duty }) {
  const [cabin, setCabin] = useState(false)
  const row = (key, c, pos, tag) => (
    <div key={key} style={{ display: 'grid', gridTemplateColumns: 'minmax(40px, 52px) minmax(0, 1fr) 34px 36px', gap: 6, padding: '6px 0', borderTop: '1px dashed var(--cp-border3)', fontSize: 12 }}>
      <span style={{ ...mono, color: 'var(--cp-dim)', whiteSpace: 'nowrap' }}>{c.id ?? ''}</span>
      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{c.name ?? '—'}{tag}</span>
      <span style={{ ...mono, color: 'var(--cp-dim)' }}>{c.rank ?? ''}</span>
      <span style={{ ...mono, color: ACT, fontWeight: 600 }}>{pos}</span>
    </div>
  )
  const tag = t => <span style={{ ...mono, display: 'inline-block', marginLeft: 5, fontSize: 8, fontWeight: 700, letterSpacing: '0.08em', border: `1px solid ${ACT}`, color: ACT, borderRadius: 4, padding: '2px 4px', verticalAlign: 1 }}>{t}</span>
  return (
    <>
      {duty && (
        <div style={{ ...mono, display: 'flex', flexWrap: 'wrap', gap: '4px 14px', marginBottom: 8, fontSize: 10, lineHeight: 1.4, letterSpacing: '0.04em', color: 'var(--cp-dim)' }}>
          <span>REPORT <b style={{ color: ACT, fontWeight: 500 }}>{dutyStamp(duty.report)}</b></span>
          <span>END <b style={{ color: ACT, fontWeight: 500 }}>{dutyStamp(duty.end)}</b></span>
          <span>UTC</span>
        </div>
      )}
      {crew.pilots.map(p => row(p.pos, p, p.pos, p.pf ? tag('PF') : p.pm ? tag('PM') : null))}
      {crew.others.map((o, i) => row(`o${i}`, o, ROLE[o.role] ?? o.role))}
      {crew.cabin.length > 0 && (
        <>
          <button type="button" className="cp-btn" aria-expanded={cabin} onClick={() => setCabin(v => !v)}
            style={{ ...mono, marginTop: 8, width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, letterSpacing: '0.08em', color: 'var(--cp-dim)', background: 'transparent', border: '1px dashed var(--cp-border)', borderRadius: 4, padding: '0 10px', minHeight: 40 }}>
            <span>Cabin crew ({crew.cabin.length})</span><Chevron open={cabin} className="fd-chev" />
          </button>
          <Ae open={cabin}>{crew.cabin.map(c => row(c.pos, c, c.pos))}</Ae>
        </>
      )}
    </>
  )
}

// The strip above the cards in the ACTUAL view: where the figures came from, REFRESH / ATTACH, and why a try did not work.
export function ActualBanner({ actual, busy, note, canAttach, onAttach, readOnly }) {
  const btn = { ...mono, fontSize: 10, letterSpacing: '0.08em', padding: '8px 10px', marginLeft: 'auto', flexShrink: 0, minWidth: 96 }
  const badge = <span style={{ ...mono, fontSize: 10, fontWeight: 700, letterSpacing: '0.16em', color: 'var(--cp-bg)', background: ACT, borderRadius: 4, padding: '5px 8px' }}>ACTUAL</span>
  const small = { ...mono, fontSize: 10, lineHeight: 1.4, color: 'var(--cp-dim)', letterSpacing: '0.04em' }
  return (
    <div style={{ border: `1px solid ${ACT}`, background: `color-mix(in srgb, ${ACT} 10%, var(--cp-bg2))`, borderRadius: 4, padding: '9px 11px', marginBottom: 12 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 10px' }}>
        {badge}
        {busy ? (
          <span role="status" style={{ ...small, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span className="cp-spinner" aria-hidden="true" />
            <b style={{ color: 'var(--cp-txt)', fontWeight: 500 }}>{busy === 'attaching' ? 'Looking in the CVR export…' : 'Checking the CVR export…'}</b>
          </span>
        ) : actual ? (
          <>
            <span style={small}><b style={{ color: 'var(--cp-txt)', fontWeight: 500 }}>From CVR</b>{actual.sentAt && ` · sent ${stamp(actual.sentAt)}`}{actual.attachedAt && ` · attached ${stamp(actual.attachedAt)}`}</span>
            {canAttach && <button type="button" className="cp-btn" onClick={onAttach} style={btn}>↻ REFRESH</button>}
          </>
        ) : (
          <>
            <span style={small}><b style={{ color: 'var(--cp-txt)', fontWeight: 500 }}>No actual data yet.</b> {readOnly ? 'This cloud copy has none.' : 'Run the SuperApp OFP bookmark after the flight, then tap ATTACH.'}</span>
            {canAttach && <button type="button" className="cp-btn" onClick={onAttach} style={btn}>+ ATTACH FROM CVR</button>}
          </>
        )}
      </div>
      {note && <div role="status" style={{ fontSize: 11, color: 'var(--cp-yellow)', marginTop: 8 }}>{note}</div>}
    </div>
  )
}
