import { useEffect, useMemo, useState } from 'react'
import { lookupAirport } from '../data/airports'
import { blockMinutes, fmtHm } from '../utils/ofpTimes'
import { pctOfLimit, weightLevel, fuelParts, fmtWc } from '../utils/flightDetailsCalc'
import { compareActual } from '../utils/actualCompare'
import { Field, TimeCol, Chip } from './OfpBits'
import ModeStrip from './ModeStrip'
import { Ae, Ie, Delta, ActLine, Pairs, Pair, Verdict, ActualProfile, ActualCrew, ActualBanner, crewCount, kgFmt } from './ActualParts'

// The Briefing's first tab, shown only for a flight that came from an imported OFP: the same
// boarding-pass summary as the import card, then fuel, weights, route and FIRs, alternates and
// the dispatch remarks. `d` is route.flightDetails (BriefingModule builds it from ofpDetails.js).
// Any section the OFP did not print is left out.
//
// PLANNED | ACTUAL (the Calculator's mode strip): ACTUAL leaves everything above as it is and folds CVR's recorded figures in
// beside the plan, in green (ActualParts.jsx): a green line under each plan figure, a flight profile under STD and STA, a
// strip of figures that have no plan twin in the card they belong to, and a crew card. `actual` is the save's attached
// CVR data (utils/cvrActual.js) or null; `onAttachActual()` looks it up and attaches it ({ ok, message }).

const panel = { border: '1px solid var(--cp-border)', borderRadius: 4, background: 'var(--cp-bg2)', padding: 14, marginBottom: 12 }
const grid2 = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(290px, 100%), 1fr))', gap: 12 }
const mono = { fontFamily: 'var(--cb-font-mono)' }
const dim = { color: 'var(--cp-dim)' }
const kg = n => (n == null ? '—' : n.toLocaleString('en-US'))

// Fuel types are told apart by hue, not by importance, so they are fixed colours rather than theme ones.
const FUEL_COLORS = {
  trip: '#2dd4bf', contingency: '#3b82f6', alternate: '#facc15', finalReserve: '#ec4899',
  tankering: '#fb923c', extra: '#a78bfa', taxi: '#cbd5e1',
}
const LEVEL_COLORS = { green: 'var(--cp-green)', amber: 'var(--cp-yellow)', red: 'var(--cp-red)' }
// One gradient over the whole limit, the bar showing as much of it as is used; the stops keep the legend true.
const WEIGHT_GRADIENT = 'linear-gradient(90deg, var(--cp-green) 50%, var(--cp-yellow) 75%, var(--cp-red) 90%)'

function Card({ title, children, style }) {
  return (
    <div style={{ ...panel, ...style }}>
      <div className="cp-label" style={{ margin: '0 0 8px', color: 'var(--cp-acc)' }}>{title}</div>
      {children}
    </div>
  )
}

function KV({ label, value, last }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '4px 0', borderBottom: last ? 'none' : '1px dashed var(--cp-border3)', fontSize: 12 }}>
      <span style={dim}>{label}</span>
      <span style={{ ...mono, textAlign: 'right', overflowWrap: 'anywhere' }}>{value}</span>
    </div>
  )
}

const withExtra = (base, extra) => (extra ? <>{base}{extra}</> : base)
const NOTE_STYLE = { ...mono, fontSize: 11, color: 'var(--cp-yellow)', marginTop: 10 }

function BoardingPass({ d, act, open }) {
  const { info } = d
  const a = act?.a, cmp = act?.cmp
  const block = info ? blockMinutes(info.std, info.sta) : null
  const small = { ...mono, fontSize: 10, color: 'var(--cp-dim)', marginBottom: 6 }
  const types = a?.flightTypes.filter(t => !/^revenue$/i.test(t)).map(t => t.toUpperCase()).join(' · ')
  return (
    <div style={panel}>
      <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
        <Field label="FLIGHT" value={d.flight} sub={withExtra(d.commercialNo, types && <Ie open={open}>{types}</Ie>)} />
        <Field label="TAIL" value={info?.tail} sub={withExtra(info?.type?.replace('/', '/​'), a?.type && <Ie open={open}>{a.type}</Ie>)} flex={1.7} />
        <Field label="OFP NO." value={info?.ofpNo} sub={d.routeNo && `RTE ${d.routeNo}`} />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '2px 0 10px', ...mono }}>
        <span style={{ fontSize: 22, letterSpacing: '0.06em' }}>{d.dep}</span>
        <span style={{ flex: 1, borderTop: '1.5px dashed var(--cp-dim)' }} />
        <span style={{ color: 'var(--cp-acc)', fontSize: 16, lineHeight: 1 }} aria-hidden="true">✈</span>
        <span style={{ flex: 1, borderTop: '1.5px dashed var(--cp-dim)' }} />
        <span style={{ fontSize: 22, letterSpacing: '0.06em' }}>{d.arr}</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
        <div>
          <div style={small}>{lookupAirport(d.dep)?.name}</div>
          <TimeCol label="STD" iso={info?.std} tz={d.depTz} align="left" side />
        </div>
        {act && <Verdict open={open} verdict={cmp.verdict} />}
        <div style={{ textAlign: 'right' }}>
          <div style={small}>{lookupAirport(d.arr)?.name}</div>
          <TimeCol label="STA" iso={info?.sta} tz={d.arrTz} align="right" side />
        </div>
      </div>
      {act && (
        <Ae open={open}>
          <ActualProfile a={a} cmp={cmp} open={open} />
          {cmp.times === 'wrong' && <div style={NOTE_STYLE}>CVR's times for this flight are not in order, so the profile and time differences are left out.</div>}
          {cmp.times === 'none' && <div style={{ ...NOTE_STYLE, color: 'var(--cp-dim)' }}>CVR has no actual times for this flight yet.</div>}
        </Ae>
      )}
      <div style={{ display: 'flex', gap: 10, margin: '12px 0 0', padding: '10px 0 0', borderTop: '1px solid var(--cp-border3)' }}>
        <Field label="BLOCK" value={fmtHm(block)}
          after={act && cmp.blockMin != null && <Ae open={open}><ActLine delta={<Delta value={cmp.blockDelta} />}>{fmtHm(cmp.blockMin)}</ActLine></Ae>} />
        <Field label="TRIP" value={fmtHm(info?.tripMin)}
          after={act && cmp.flightMin != null && <Ae open={open}><ActLine>{fmtHm(cmp.flightMin)}</ActLine></Ae>} />
        <Field label="COST INDEX" value={d.costIndex} />
        <Field label="DISTANCE" value={info?.distNm != null ? `${info.distNm.toLocaleString('en-US')} NM` : null} sub={d.gcdNm != null && `GCD ${d.gcdNm.toLocaleString('en-US')}`} />
      </div>
    </div>
  )
}

function FuelCard({ fuel, act, open }) {
  const parts = fuelParts(fuel)
  const af = act?.a.fuel, cf = act?.cmp.fuel
  // The actual under a plan figure: [label, plan, colour, actual, difference chip kind]
  const top = [['BLOCK FUEL', fuel.block, 'var(--cp-acc)', af?.offBlock, cf?.blockDelta], ['EST T/OFF FUEL', fuel.takeoff], ['ARRIVAL FUEL', fuel.arrival != null && { kg: fuel.arrival }, undefined, af?.onBlock, cf?.arrivalDelta]]
  const burnPct = af?.burn != null && af.offBlock > 0 ? Math.max(0, Math.min(100, (af.burn / af.offBlock) * 100)) : null
  const why = af && [['Tankering', af.tankering], ['Weather', af.weather], ['Traffic', af.traffic], ['Tech', af.tech], ['Round up', af.roundUp], ['Over fill', af.overfill], ['Fuel in tanks', af.inTanks]]
    .filter(([, n]) => n > 0).map(([l, n]) => `${l} ${kgFmt(n)}`).join(' · ')
  return (
    <Card title="FUEL (KG)">
      <div style={{ display: 'flex', gap: 10 }}>
        {top.map(([label, f, color, actual, delta]) => (
          <div key={label} style={{ flex: 1, minWidth: 0 }}>
            <div className="cp-label" style={{ margin: '0 0 2px', letterSpacing: '0.03em', whiteSpace: 'nowrap' }}>{label}</div>
            <div style={{ ...mono, fontSize: 20, color }}>{f ? kg(f.kg) : '—'}</div>
            <div style={{ ...mono, fontSize: 11, ...dim }}>{f?.min != null ? fmtHm(f.min) : '\u00a0'}</div>
            {act && actual != null && <Ae open={open}><ActLine big delta={<Delta value={delta} unit="kg" kind="plain" />}>{kgFmt(actual)}</ActLine></Ae>}
          </div>
        ))}
      </div>
      <div role="img" aria-label="Block fuel split by type" style={{ display: 'flex', gap: 4, height: 14, margin: '10px 0' }}>
        {parts.map(p => <i key={p.key} style={{ display: 'block', height: '100%', flexGrow: p.kg, flexBasis: 0, minWidth: 2, background: FUEL_COLORS[p.key] }} />)}
      </div>
      {parts.map((p, i) => (
        <div key={p.key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0', fontSize: 12, borderBottom: i < parts.length - 1 ? '1px dashed var(--cp-border3)' : 'none' }}>
          <b style={{ width: 10, height: 10, borderRadius: 2, flex: 'none', background: FUEL_COLORS[p.key] }} />
          <span style={{ flex: 1, ...dim }}>{p.label}</span>
          <span style={{ ...mono, width: 56, textAlign: 'right' }}>{kg(p.kg)}</span>
          <span style={{ ...mono, width: 40, textAlign: 'right', ...dim }}>{fmtHm(p.min) ?? ''}</span>
        </div>
      ))}
      <div style={{ ...dim, fontSize: 11, marginTop: 6 }}>Min diversion fuel {kg(fuel.minDiversion.kg)} ({fmtHm(fuel.minDiversion.min)})</div>
      {act && af.offBlock != null && (
        <Ae open={open}>
          {burnPct != null && (
            <div role="img" aria-label="Actual burn against fuel left on block" style={{ display: 'flex', gap: 4, height: 14, margin: '12px 0 4px' }}>
              <i style={{ display: 'block', height: '100%', flexGrow: burnPct, flexBasis: 0, background: 'var(--cp-actual)' }} />
              <i style={{ display: 'block', height: '100%', flexGrow: 100 - burnPct, flexBasis: 0, background: 'var(--cp-border)' }} />
            </div>
          )}
          <Pairs bare>
            <Pair label="BURN">{af.burn != null && <>{kgFmt(af.burn)}<span style={{ marginLeft: 6 }}><Delta value={cf.burnDelta} unit="kg" /></span></>}</Pair>
            <Pair label="UPLIFT">{af.uplift != null && `${kgFmt(af.uplift)} L`}</Pair>
            {af.extraAboveMbf > 0 && <Pair label="EXTRA ABOVE MBF">{kgFmt(af.extraAboveMbf)}</Pair>}
            {why && <Pair label="WHY THE EXTRA">{why}</Pair>}
            {af.extraBurnNotes.length > 0 && <Pair label="EXTRA BURN">{af.extraBurnNotes.join(' · ')}</Pair>}
          </Pairs>
        </Ae>
      )}
    </Card>
  )
}

// `actual` ({ kg, delta }): a tick on the same bar where the actual weight falls, and the actual under it.
function WeightBar({ label, w, actual, open }) {
  const pct = pctOfLimit(w.kg, w.max)
  const level = weightLevel(pct)
  const apct = actual ? pctOfLimit(actual.kg, w.max) : null
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
        <span style={dim}>{label}</span>
        <span style={mono}>{kg(w.kg)}{w.max != null && ` / ${kg(w.max)}`}{pct != null && ` · ${pct.toFixed(1)}%`}</span>
      </div>
      {level && (
        <div style={{ position: 'relative', height: 6, background: 'var(--cp-bg3)', borderRadius: 4, marginTop: 3 }}>
          <i style={{ display: 'block', height: '100%', borderRadius: 4, width: '100%', background: WEIGHT_GRADIENT, clipPath: `inset(0 ${100 - Math.min(100, pct)}% 0 0 round 4px)` }} />
          {apct != null && <u className="fd-mk" data-open={!!open} style={{ position: 'absolute', top: -4, left: `${Math.min(100, apct)}%`, width: 3, height: 14, marginLeft: -1, borderRadius: 2, background: 'var(--cp-actual)', boxShadow: '0 0 0 2px var(--cp-bg2)' }} />}
        </div>
      )}
      {actual && <Ae open={open}><ActLine delta={<Delta value={actual.delta} unit="kg" />}>{kgFmt(actual.kg)}</ActLine></Ae>}
    </div>
  )
}

function WeightsCard({ w, act, open }) {
  const paxCargo = w.pax != null && w.cargo != null ? ` (pax ${kg(w.pax)} · cargo ${kg(w.cargo)})` : ''
  const legend = [['green', 'up to 70%'], ['amber', '71 to 80%'], ['red', '81%+']]
  const a = act?.a, cmp = act?.cmp
  const actualOf = (kgValue, delta) => (a && kgValue != null ? { kg: kgValue, delta } : null)
  return (
    <Card title="WEIGHTS (KG)">
      <KV label="DOW" value={kg(w.dow)} />
      <KV label={`Payload${paxCargo}`} value={kg(w.payload)} last />
      <div style={{ marginTop: 10 }}>
        {[['ZFW', w.zfw, actualOf(a?.zfw, cmp?.zfwDelta)], ['TOW', w.tow, actualOf(a?.tow, cmp?.towDelta)], ['LDW', w.ldw]].map(([label, x, actual]) => x && <WeightBar key={label} label={label} w={x} actual={actual} open={open} />)}
      </div>
      {a && (a.pax != null || a.rtow != null) && (
        <Ae open={open}>
          <Pairs bare><Pair label="PAX">{a.pax != null ? String(a.pax) : null}</Pair><Pair label="REGULATED TOW">{a.rtow != null ? kgFmt(a.rtow) : null}</Pair></Pairs>
        </Ae>
      )}
      <div style={{ display: 'flex', gap: 14, marginTop: 10, fontSize: 11, ...dim }}>
        {legend.map(([k, text]) => (
          <span key={k}><b style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, marginRight: 5, background: LEVEL_COLORS[k] }} />{text}</span>
        ))}
      </div>
    </Card>
  )
}

function RouteCard({ d }) {
  return (
    <Card title="ROUTE AND FIRs">
      <div><Chip code={d.dep} role="DEPARTURE" /><Chip code={d.arr} role="ARRIVAL" /></div>
      <div style={{ ...mono, fontSize: 12, lineHeight: 1.7, marginTop: 6, overflowWrap: 'anywhere' }}>{d.route}</div>
      {d.firs.length > 0 && (
        <div style={{ borderTop: '1px solid var(--cp-border3)', paddingTop: 10, marginTop: 12 }}>
          <div className="cp-label" style={{ margin: '0 0 6px' }}>FIRs IN ORDER · TIME INTO FLIGHT</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: '8px 4px' }}>
            {d.firs.map((f, i) => (
              <div key={f.icao} style={{ display: 'flex', alignItems: 'flex-start', gap: 4 }}>
                <div style={{ textAlign: 'center' }}>
                  <Chip code={f.icao} />
                  <div style={{ ...mono, fontSize: 11, ...dim }}>{fmtHm(f.min) ?? ' '}</div>
                </div>
                {i < d.firs.length - 1 && <span style={{ ...dim, paddingTop: 4, fontSize: 11 }}>›</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  )
}

function AlternatesCard({ d }) {
  const stats = a => [
    ['DIST', a.distNm != null && `${a.distNm} NM`], ['LEVEL', a.fl != null && `FL${a.fl}`], ['W/C', a.wc != null && `${fmtWc(a.wc)} kt`],
    ['TIME', fmtHm(a.min)], ['FUEL', a.fuel != null && kg(a.fuel)], ['MORA', a.mora != null && `${kg(a.mora)} ft`],
  ].filter(([, v]) => v)
  // The OFP can plan more alternates than the flight plan files (it lists four, the FPL names two): show the filed ones.
  const filed = d.destAlts ?? d.alternates.slice(0, 2).map(a => a.icao)
  const shown = d.alternates.filter(a => filed.includes(a.icao))
  const unfiled = d.alternates.filter(a => !filed.includes(a.icao))
  const notes = [
    unfiled.length > 0 && `The OFP lists ${unfiled.length} more: ${unfiled.map(a => a.icao).join(', ')}.`,
    d.takeoffAlt && `Take-off alternate: ${d.takeoffAlt}.`, d.edto && `EDTO/ETP: ${d.edto}.`,
  ].filter(Boolean)
  return (
    <Card title="ALTERNATES">
      {shown.map((a, i) => (
        <div key={a.icao} style={{ borderTop: i ? '1px solid var(--cp-border3)' : 'none', paddingTop: i ? 12 : 0, marginBottom: 12 }}>
          <div><Chip code={a.icao} role={`DESTINATION ALTERNATE ${i + 1}`} /><span style={{ fontSize: 11, ...dim }}>ALT {i + 1}{lookupAirport(a.icao)?.name && ` · ${lookupAirport(a.icao).name}`}</span></div>
          <div style={{ ...mono, fontSize: 12, lineHeight: 1.7, marginTop: 6, overflowWrap: 'anywhere' }}>{a.route}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(78px, 1fr))', gap: 8, marginTop: 8 }}>
            {stats(a).map(([label, value]) => <Field key={label} label={label} value={value} />)}
          </div>
        </div>
      ))}
      {d.enrouteAlts.length > 0 && (
        <div style={{ borderTop: shown.length ? '1px solid var(--cp-border3)' : 'none', paddingTop: shown.length ? 10 : 0 }}>
          <div className="cp-label" style={{ margin: '0 0 6px' }}>ENROUTE</div>
          {d.enrouteAlts.map((c, i) => <Chip key={c} code={c} role={`ENROUTE ALTERNATE ${i + 1}`} />)}
        </div>
      )}
      {notes.length > 0 && <div style={{ fontSize: 11, marginTop: 8, ...dim }}>{notes.join(' ')}</div>}
    </Card>
  )
}

function RemarksCard({ r }) {
  const rows = [
    r.occ.length > 0 && ['OCC contact', r.occ.join(' · ')],
    r.melCdl && ['MEL/CDL', r.melCdl],
    ...r.notes.map(n => [`Note ${n.n}`, n.text]),
    r.notam && ['NOTAM', r.notam],
  ].filter(Boolean)
  if (!rows.length) return null
  return (
    <Card title="DISPATCH REMARKS" style={{ marginBottom: 0 }}>
      {rows.map(([label, value], i) => <KV key={label} label={label} value={value} last={i === rows.length - 1} />)}
    </Card>
  )
}

const HOLD_MS = 700   // the spinner stays long enough to be seen
const sleep = ms => new Promise(r => setTimeout(r, ms))

export default function FlightDetailsTab({ d, actual = null, onAttachActual, canAttach = false, readOnly = false }) {
  const hasAlternates = d.alternates.length > 0 || d.enrouteAlts.length > 0 || d.takeoffAlt || d.edto
  const [view, setView] = useState('planned')
  const [busy, setBusy] = useState('')       // '' | 'attaching' | 'refreshing'
  const [note, setNote] = useState('')       // why an attach did not work
  const [reveal, setReveal] = useState(false)
  const cmp = useMemo(() => (actual ? compareActual(d, actual) : null), [d, actual])
  const act = actual ? { a: actual, cmp } : null
  // The recorded figures fold in a moment after the view changes (two frames, so the folded state paints first).
  const showing = view === 'actual' && !!actual && busy !== 'attaching'
  useEffect(() => {
    if (!showing) { setReveal(false); return undefined }
    let r2
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setReveal(true)) })
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2) }
  }, [showing])
  const attach = async () => {
    if (busy || !onAttachActual) return
    setNote(''); setBusy(actual ? 'refreshing' : 'attaching')
    const [r] = await Promise.all([onAttachActual(), sleep(HOLD_MS)])
    if (!r.ok) setNote(r.message || 'Could not attach the actual data.')
    setBusy('')
  }
  return (
    <>
      <ModeStrip marginBottom={12} value={view} onChange={setView}
        options={[{ id: 'planned', label: 'PLANNED' }, { id: 'actual', label: 'ACTUAL', color: 'var(--cp-actual)' }]} />
      <Ae open={view === 'actual'}>
        <ActualBanner actual={actual} busy={busy} note={note} canAttach={canAttach} readOnly={readOnly} onAttach={attach} />
      </Ae>
      <BoardingPass d={d} act={act} open={reveal} />
      {(d.fuel || d.weights) && (
        <div style={grid2}>
          {d.fuel && <FuelCard fuel={d.fuel} act={act} open={reveal} />}
          {d.weights && <WeightsCard w={d.weights} act={act} open={reveal} />}
        </div>
      )}
      {act && (
        <Ae open={reveal}>
          <Card title={`CREW (${crewCount(actual.crew)})`}><ActualCrew crew={actual.crew} duty={actual.duty} /></Card>
        </Ae>
      )}
      <RouteCard d={d} />
      {hasAlternates && <AlternatesCard d={d} />}
      <RemarksCard r={d.remarks} />
      {act && (
        <Ae open={reveal}>
          <div style={{ ...mono, fontSize: 10, lineHeight: 1.5, letterSpacing: '0.04em', color: 'var(--cp-dim)', marginTop: 10 }}>
            <span style={{ fontSize: 8, fontWeight: 700, letterSpacing: '0.12em', color: 'var(--cp-actual)' }}>ACT</span> Source: CVR reports export · OFP {actual.ofpNo}
          </div>
        </Ae>
      )}
    </>
  )
}
