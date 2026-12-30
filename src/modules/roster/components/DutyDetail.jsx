import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Sheet from './Sheet'
import ModeStrip from '../../../components/ModeStrip'
import { dutyMap } from '../../../utils/rosterMap'
import { useCalculatorStore } from '../../../store/calculatorStore'
import { animDurationMs, useTransitionAnim } from '../../../useTransitionAnim'
import { dutyFtl } from '../../../utils/rosterFtl'
import { BUSY_KINDS, baseTzOf, colorKind, destOf, reportTz, releaseTz, reportPort, releasePort } from '../../../utils/rosterCompare'
import { zoneOfIata, cityOfIata, countryOfIata, placeOfIata, msToLocal, minToHm } from '../../../utils/rosterTime'
import { KIND_COLOR, KIND_LABEL, hm, shortDate, dowOf } from '../rosterUi'
import { CountryFlag } from './ui'

const body = { fontFamily: 'var(--cb-font-body)', fontSize: 12.5, lineHeight: 1.55, letterSpacing: 0 }

const FTL_COLOR = { ok: 'var(--cp-green)', tight: 'var(--cp-yellow)', over: 'var(--cp-red)' }
const dateOf = (iso, tz) => msToLocal(Date.parse(iso), tz).date
const spanText = min => (min < 60 ? `${min}m` : `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`)
const minutes = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 60000)

const CartoRouteMap = lazy(() => import('../../../components/CartoRouteMap'))

// The same map as the Briefing tab, held still so a finger on it scrolls the window.
function DutyMap({ map }) {
  const styleKey = useCalculatorStore(s => s.darkMode) ? 'dark' : 'light'
  return (
    <div className="cp-duty-map" style={{ height: 230, marginBottom: 14, border: '1px solid var(--cp-border)', borderRadius: 4, overflow: 'hidden', background: 'var(--cp-bg3)' }}>
      <Suspense fallback={null}>
        <CartoRouteMap {...map} styleKey={styleKey} isOffline={!navigator.onLine} lineColor={KIND_COLOR.flight} still />
      </Suspense>
    </div>
  )
}

// Local time large, UTC always in the same small gold box: the two can not be mistaken for each other.
const Utc = ({ iso }) => <span style={{ display: 'inline-block', border: '1px solid var(--cp-yellow)', color: 'var(--cp-yellow)', borderRadius: 4, padding: '0 5px', fontSize: 11, lineHeight: '17px', whiteSpace: 'nowrap' }}>UTC {iso.slice(11, 16)}</span>
// `day0`: the date the duty starts on; a later local date gets a +1. `hang`: the +1 takes no width.
const Local = ({ iso, tz, day0, size, hang }) => <span style={{ position: 'relative', fontSize: size, fontWeight: 700, lineHeight: 1, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{hm(iso, tz)}{dateOf(iso, tz) > day0 && <sup style={{ fontSize: 11, marginLeft: 2, ...(hang ? { position: 'absolute', left: '100%', top: 0, lineHeight: 1 } : { lineHeight: 0 }) }}>+1</sup>}</span>

const End = ({ label, port, iso, tz, day0 }) => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 46 }}>
    <span style={{ fontSize: 13 }}><b>{label}</b> <span style={{ color: 'var(--cp-dim)' }}>{port}</span></span>
    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Local iso={iso} tz={tz} day0={day0} size={17} /><Utc iso={iso} /></span>
  </div>
)

// Side view, nose to the right: from departure to arrival.
const Plane = () => (
  <svg width="30" height="13.75" viewBox="0 0 48 22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" style={{ flexShrink: 0 }}>
    <path d="M3 10L4.5 2H8l7 7h24c4 0 7 1.8 7 3s-3 2.5-7 2.5H29L19 20.5h-4l5-6H11c-4 0-7-2-8-4.5z" />
  </svg>
)

function Leg({ s, n, tz, day0 }) {
  const city = (port, align) => (
    <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, textAlign: align }}>
      <CountryFlag country={countryOfIata(port)} width={17} />
      <span>{cityOfIata(port)}</span>
    </span>
  )
  const side = (port, iso, align) => (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: align, gap: 6 }}>
      <Local iso={iso} tz={zoneOfIata(port) ?? tz} day0={day0} size={23} hang />
      <Utc iso={iso} />
    </div>
  )
  return (
    <div className="cp-card-bg3" style={{ borderRadius: 4, padding: '12px 14px 14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 11, color: 'var(--cp-muted)', marginBottom: 10 }}>
        {n && <span style={{ width: 16, height: 16, lineHeight: '14px', boxSizing: 'border-box', textAlign: 'center', fontSize: 9, color: 'var(--cp-txt)', borderRadius: '50%', border: `1px solid ${KIND_COLOR.flight}` }}>{n}</span>}
        <span style={{ color: 'var(--cp-txt)', fontWeight: 500 }}>{s.flt}</span><span>{s.from}-{s.to}</span>
        {s.dh && <span style={{ border: '1px solid var(--cp-border)', borderRadius: 4, padding: '0 5px', color: 'var(--cp-muted)' }}>DH</span>}
        <span style={{ marginLeft: 'auto' }}>{s.ac ?? ''}</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginBottom: 6, fontSize: 12, color: 'var(--cp-muted)' }}>
        {city(s.from, 'left')}
        {city(s.to, 'right')}
      </div>
      {/* time columns are fixed, so every leg's line is as long as the card allows and the same whatever the city names */}
      <div style={{ display: 'grid', gridTemplateColumns: '72px minmax(0, 1fr) 72px', gap: 8 }}>
        {side(s.from, s.dep, 'flex-start')}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <span aria-hidden="true" style={{ display: 'flex', alignItems: 'center', gap: 5, width: '100%', height: 23, color: KIND_COLOR.flight }}>
            <span style={{ flex: 1, height: 2, borderRadius: 1, background: 'currentColor' }} />
            <Plane />
            <span style={{ flex: 1, height: 2, borderRadius: 1, background: 'currentColor' }} />
          </span>
          <span style={{ fontSize: 11, lineHeight: '19px', color: 'var(--cp-muted)', whiteSpace: 'nowrap' }}>{spanText(s.block ?? minutes(s.dep, s.arr))}</span>
        </div>
        {side(s.to, s.arr, 'flex-end')}
      </div>
    </div>
  )
}

function Times({ r, d, numbered }) {
  const from = reportTz(r, d), to = releaseTz(r, d)
  const day0 = dateOf(d.report, from)
  const flight = d.kind === 'flight'
  return (
    <>
      <End label={flight ? 'Report' : 'Starts'} port={reportPort(d) ?? r.person?.base} iso={d.report} tz={from} day0={day0} />
      {d.sectors.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, margin: '6px 0' }}>
          {d.sectors.map((s, i) => (
            <div key={i}>
              {i > 0 && <div style={{ textAlign: 'center', fontSize: 11.5, color: 'var(--cp-dim)', marginBottom: 8 }}>{spanText(minutes(d.sectors[i - 1].arr, s.dep))} on the ground</div>}
              <Leg s={s} n={numbered && i + 1} tz={baseTzOf(r)} day0={day0} />
            </div>
          ))}
        </div>
      )}
      <End label={flight ? 'Release' : 'Ends'} port={releasePort(d) ?? r.person?.base} iso={d.release} tz={to} day0={day0} />
    </>
  )
}

const line = { display: 'flex', alignItems: 'center', gap: 14, minHeight: 42, borderBottom: '1px solid var(--cp-border2)', fontSize: 12.5 }

function Limits({ f }) {
  if (f.state === 'error') return <div style={{ ...body, color: 'var(--cp-dim)' }}>Could not check this duty: {f.error}</div>
  const color = FTL_COLOR[f.state]
  const rows = [['Rest before', f.restMin != null && minToHm(f.restMin)], ['CAD 1901 table', f.table], ['Report band', f.band]]
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
        <span style={{ fontSize: 12.5, fontWeight: 500 }}>Flight duty limit</span>
        <span style={{ color, fontWeight: 700, fontSize: 13 }}>{f.marginMin >= 0 ? `${spanText(f.marginMin)} spare${f.state === 'tight' ? ', close to limit' : ''}` : `${spanText(-f.marginMin)} over`}</span>
      </div>
      <div aria-hidden="true" style={{ height: 8, borderRadius: 2, background: 'var(--cp-bgalt)', margin: '9px 0 7px', overflow: 'hidden' }}>
        <div style={{ width: `${Math.min(100, (f.plannedMin / f.maxMin) * 100)}%`, height: '100%', background: color }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, color: 'var(--cp-muted)', fontSize: 11.5 }}><span>Planned {minToHm(f.plannedMin)}</span><span>Maximum {minToHm(f.maxMin)}</span></div>
      <div style={{ marginTop: 14 }}>
        {rows.filter(([, v]) => v).map(([k, v]) => <div key={k} style={{ ...line, justifyContent: 'space-between' }}><span style={{ color: 'var(--cp-muted)' }}>{k}</span><span style={{ fontWeight: 500, textAlign: 'right' }}>{v}</span></div>)}
      </div>
      <p style={{ ...body, color: 'var(--cp-dim)', margin: '12px 0 0' }}>Per duty only, acclimatised to base, standard crew. Weekly and monthly limits are not checked.</p>
    </>
  )
}

const Crew = ({ crew }) => crew.map((c, i) => (
  <div key={i} style={line}>
    <span style={{ width: 34, flexShrink: 0, color: 'var(--cp-dim)' }}>{c.rank}</span>
    <span style={{ flex: 1, minWidth: 0, fontWeight: 500 }}>{c.name}</span>
    <span style={{ color: 'var(--cp-muted)' }}>{[c.pic && 'PIC', c.dhc && 'DHC'].filter(Boolean).join(' · ')}</span>
  </div>
))

const TABS = [{ id: 'times', label: 'FLIGHT' }, { id: 'crew', label: 'CREW' }, { id: 'limits', label: 'LIMITS' }]

const BedZzz = ({ label }) => (
  <svg width="25" height="23.3" viewBox="0 -6 30 28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={label} style={{ flexShrink: 0, color: 'var(--cp-away)' }}>
    <path d="M3 8v12M3 16h18v4M21 16v-1.5a2.5 2.5 0 0 0-2.5-2.5H11v4" />
    <circle cx="7" cy="12.5" r="1.8" />
    <path d="M11.5 5.5h2.8l-2.8 3.2h2.8M17 0h3.8l-3.8 4.3h3.8M23.5 -5h4.8l-4.8 5.5h4.8" />
  </svg>
)

// Where the night is spent: "Kota Kinabalu, Malaysia" behind a sleeping icon.
const Stay = ({ port, label, flag, note, style }) => (
  <div style={{ ...body, fontSize: 13, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, ...style }}>
    <BedZzz label={label} />
    {flag && <CountryFlag country={countryOfIata(port)} width={17} />}
    <span>{placeOfIata(port)}</span>
    {note && <span style={{ color: 'var(--cp-dim)' }}>· {note}</span>}
  </div>
)

// One duty: its map on top, whatever the tab, then the tabs it has something for (one only: no strip).
function Duty({ r, d, master, named }) {
  const [tab, setTab] = useState('times')
  const box = useRef(null)
  const [minHeight, setMinHeight] = useState() // the tallest tab so far: the window never shrinks, so its tabs stay under the finger
  const from = useRef(0)
  const pick = id => { from.current = box.current.offsetHeight; setMinHeight(from.current); setTab(id) }
  // a taller tab: the window grows to it instead of jumping
  useLayoutEffect(() => {
    const ms = animDurationMs()
    const to = box.current.offsetHeight
    if (!ms || !from.current || to <= from.current) return
    const easing = getComputedStyle(document.documentElement).getPropertyValue('--cb-ease').trim() || 'ease'
    box.current.animate([{ height: `${from.current}px` }, { height: `${to}px` }], { duration: ms, easing })
  }, [tab])
  const animStyle = useCalculatorStore(s => s.settings.animStyle)
  const anim = useTransitionAnim(tab, TABS.map(t => t.id), animStyle)
  const flight = d.kind === 'flight'
  const map = useMemo(() => (flight ? dutyMap(d) : null), [flight, d]) // kept: a new one draws the map again
  const ftl = master && flight ? dutyFtl(r, d) : null
  const tabs = TABS.filter(t => t.id === 'times' || (t.id === 'limits' ? ftl : d.crew.length > 0)).map(t => (t.id === 'times' && !flight ? { ...t, label: 'DUTY' } : t))
  return (
    <div className={map ? 'cp-duty-flight' : undefined} style={{ marginBottom: 18 }}>
      {named && <div style={{ fontSize: 13, fontWeight: 700, color: KIND_COLOR[colorKind(d.kind, d.code)], marginBottom: 8 }}>{d.code}{flight ? ` to ${cityOfIata(destOf(r, d))}` : ''}</div>}
      {map && <DutyMap map={map} />}
      {d.label && <div style={{ fontSize: 12, color: 'var(--cp-muted)', marginBottom: 6 }}>{d.label}</div>}
      {(d.kind === 'awol' || d.kind === 'other') && (
        <div style={{ ...body, color: 'var(--cp-red)', marginBottom: 6 }}>The roster marks this "{d.code}": check it with crewing. It is not counted as a free day.</div>
      )}
      {tabs.length > 1 && <div className="cp-duty-tabs"><ModeStrip options={tabs} value={tab} onChange={pick} marginBottom={12} /></div>}
      <div ref={box} style={{ overflow: 'clip', minHeight }}>
        <div key={tab} className={anim.className} style={anim.style}>
          {tab === 'times' ? <Times r={r} d={d} numbered={!!map} /> : tab === 'limits' ? <Limits f={ftl} /> : <Crew crew={d.crew} />}
        </div>
      </div>
    </div>
  )
}

// Everything the roster says about one day's duties: where it goes, times (local station and UTC), each sector, limits, crew, anything to check.
export default function DutyDetail({ detail, onClose }) {
  const { rec, cell, master } = detail ?? {}
  const r = rec?.roster
  const layover = cell?.kind === 'layover'
  const lead = cell?.duties.find(d => d.kind === cell.kind)
  const place = layover ? cell.at : lead?.kind === 'flight' && destOf(r, lead)
  const date = cell && `${dowOf(cell.date)} ${shortDate(cell.date)}`
  const title = cell && (place ? cityOfIata(place) : KIND_LABEL[cell.kind] === '—' ? date : KIND_LABEL[colorKind(cell.kind, lead?.code)])
  const facts = cell && [title !== date && date, layover ? 'Layover' : lead && BUSY_KINDS.has(lead.kind) && lead.code, lead?.sectors[0]?.ac, r.person?.name]
  return (
    <Sheet open={!!detail} onClose={onClose} large
      title={title ? title.toUpperCase() : ''}
      subtitle={cell ? facts.filter(Boolean).join(' · ').toUpperCase() : ''}>
      <div style={{ fontFamily: 'var(--cb-font-mono)', letterSpacing: 0, color: 'var(--cp-txt)' }}>
        {cell && !layover && cell.duties.length === 0 && <div style={{ ...body, color: 'var(--cp-dim)' }}>No duty on this day.</div>}
        {cell?.duties.map((d, i) => <Duty key={`${rec.id}|${d.report}|${i}`} r={r} d={d} master={master} named={cell.duties.length > 1} />)}
        {/* at the foot of the window, under the day's duties */}
        {layover && <Stay port={cell.at} label="Layover in" flag note={cell.landed && `landed ${cell.landed} local`} style={{ marginTop: cell.duties.length ? -6 : 0 }} />}
        {cell?.stay && <Stay port={cell.stay} label="Night stop in" style={{ marginTop: -6 }} />}
      </div>
    </Sheet>
  )
}
