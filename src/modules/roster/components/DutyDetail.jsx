import { lazy, Suspense } from 'react'
import Sheet from './Sheet'
import { dutyMap } from '../../../utils/rosterMap'
import { useCalculatorStore } from '../../../store/calculatorStore'
import { dutyFtl } from '../../../utils/rosterFtl'
import { baseTzOf, routeOf, colorKind, reportTz, releaseTz, reportPort, releasePort } from '../../../utils/rosterCompare'
import { zoneOfIata, msToLocal } from '../../../utils/rosterTime'
import { KIND_COLOR, KIND_LABEL, hm, utcHm, shortDate, dowOf } from '../rosterUi'
import { minToHm } from '../../../utils/rosterTime'

const mono = 'var(--cb-font-mono)'
const row = { display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 12, padding: '4px 0', borderBottom: '1px solid var(--cp-border)' }

// Everything the roster says about one day's duties: times (local station and UTC), each sector, crew, anything to check.
const FTL_COLOR = { ok: 'var(--cp-green)', tight: 'var(--cp-yellow)', over: 'var(--cp-red)', error: 'var(--cp-dim)' }
const FTL_TEXT = { ok: 'WITHIN LIMIT', tight: 'CLOSE TO LIMIT', over: 'OVER LIMIT' }

function Ftl({ r, duty }) {
  const f = dutyFtl(r, duty)
  if (!f) return null
  const color = FTL_COLOR[f.state]
  return (
    <div style={{ margin: '8px 0', padding: '8px 10px', border: `1px solid color-mix(in srgb, ${color} 55%, transparent)`, borderLeft: `4px solid ${color}`, borderRadius: 4 }}>
      <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: '0.16em', color: 'var(--cp-dim)' }}>FTL · CAAM CAD 1901</div>
      {f.state === 'error'
        ? <div style={{ fontFamily: 'var(--cb-font-body)', fontSize: 11, color: 'var(--cp-dim)', marginTop: 3 }}>Could not check this duty: {f.error}</div>
        : <>
            <div style={{ fontFamily: mono, fontSize: 12, fontWeight: 500, color, marginTop: 3 }}>{FTL_TEXT[f.state]} · {f.marginMin >= 0 ? `${minToHm(f.marginMin)} spare` : `${minToHm(-f.marginMin)} over`}</div>
            <div style={{ fontFamily: mono, fontSize: 10.5, color: 'var(--cp-txt)', marginTop: 3 }}>
              Planned FDP {minToHm(f.plannedMin)} · maximum {minToHm(f.maxMin)} (table {f.table}, report band {f.band}){f.restMin != null ? ` · rest before ${minToHm(f.restMin)}` : ''}
            </div>
            <div style={{ fontFamily: 'var(--cb-font-body)', fontSize: 10.5, color: 'var(--cp-dim)', marginTop: 4, lineHeight: 1.5 }}>
              Per duty only, acclimatised to base, standard crew. Weekly and monthly limits are not checked.
            </div>
          </>}
    </div>
  )
}

const CartoRouteMap = lazy(() => import('../../../components/CartoRouteMap'))

// The same map as the Briefing tab, held still so a finger on it scrolls the window.
function DutyMap({ map }) {
  const styleKey = useCalculatorStore(s => s.darkMode) ? 'dark' : 'light'
  return (
    <div style={{ height: 230, marginBottom: 8, border: '1px solid var(--cp-border)', borderRadius: 4, overflow: 'hidden', background: 'var(--cp-bg3)' }}>
      <Suspense fallback={null}>
        <CartoRouteMap {...map} styleKey={styleKey} isOffline={!navigator.onLine} lineColor={KIND_COLOR.flight} still />
      </Suspense>
    </div>
  )
}

export default function DutyDetail({ detail, onClose }) {
  const open = !!detail
  const { rec, cell, master } = detail ?? {}
  const r = rec?.roster
  const tz = r ? baseTzOf(r) : 'UTC'
  const layover = cell?.kind === 'layover'
  return (
    <Sheet open={open} onClose={onClose} large
      title={cell ? `${dowOf(cell.date).toUpperCase()} ${shortDate(cell.date).toUpperCase()}` : ''}
      subtitle={r ? `${r.person?.name ?? ''} · ${KIND_LABEL[cell.kind]}` : ''}>
      {cell && !layover && cell.duties.length === 0 && <div style={{ fontFamily: 'var(--cb-font-body)', fontSize: 12, color: 'var(--cp-dim)' }}>No duty on this day.</div>}
      {layover && <div style={{ fontFamily: 'var(--cb-font-body)', fontSize: 13, color: 'var(--cp-txt)', marginBottom: 14 }}>Layover in {cell.at}{cell.landed ? `, landed ${cell.landed} local` : ''}.</div>}
      {cell?.stay && <div style={{ fontFamily: 'var(--cb-font-body)', fontSize: 13, color: 'var(--cp-txt)', marginBottom: 14 }}>Night stop in {cell.stay}.</div>}
      {cell && cell.duties.map((d, i) => {
        const from = reportTz(r, d), to = releaseTz(r, d)
        // the airport is named when its clock is not the base's
        const at = (zone, port) => (zone === tz ? '' : ` ${port}`)
        const map = d.kind === 'flight' ? dutyMap(d) : null
        return (
        <div key={i} style={{ marginBottom: 14 }}>
          {map && <DutyMap map={map} />}
          <div style={{ fontFamily: mono, fontSize: 12, fontWeight: 500, color: KIND_COLOR[colorKind(d.kind, d.code)], marginBottom: 4 }}>
            {d.code}{d.kind === 'flight' ? ` · ${routeOf(d)}` : ''}{d.label ? ` · ${d.label}` : ''}
          </div>
          {(d.kind === 'awol' || d.kind === 'other') && (
            <div style={{ fontFamily: 'var(--cb-font-body)', fontSize: 11, color: 'var(--cp-red)', marginBottom: 6 }}>The roster marks this "{d.code}": check it with crewing. It is not counted as a free day.</div>
          )}
          <div style={row}><span style={{ color: 'var(--cp-dim)' }}>{d.kind === 'flight' ? 'Report' : 'Starts'}</span><span style={{ fontFamily: mono }}>{hm(d.report, from)}{at(from, reportPort(d))} ({utcHm(d.report)})</span></div>
          <div style={row}><span style={{ color: 'var(--cp-dim)' }}>{d.kind === 'flight' ? 'Release' : 'Ends'}</span><span style={{ fontFamily: mono }}>{hm(d.release, to)}{at(to, releasePort(d))} ({utcHm(d.release)}){msToLocal(Date.parse(d.release), to).date > msToLocal(Date.parse(d.report), from).date ? ' ⁺¹' : ''}</span></div>
          {d.sectors.map((s, k) => (
            <div key={k} style={{ ...row, flexDirection: 'column', gap: 2 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: mono, fontWeight: 500 }}>
                <span>{map && <span style={{ display: 'inline-block', width: 16, height: 16, lineHeight: '14px', boxSizing: 'border-box', textAlign: 'center', fontSize: 9, borderRadius: '50%', border: `1px solid ${KIND_COLOR.flight}`, marginRight: 6 }}>{k + 1}</span>}{s.flt} {s.from}–{s.to}{s.dh ? ' · DH' : ''}</span>
                <span style={{ color: 'var(--cp-dim)', fontWeight: 400 }}>{s.ac ?? ''}</span>
              </div>
              <div style={{ fontFamily: mono, fontSize: 11, color: 'var(--cp-dim)' }}>
                {hm(s.dep, zoneOfIata(s.from) ?? tz)} {s.from} → {hm(s.arr, zoneOfIata(s.to) ?? tz)} {s.to} (local) · {utcHm(s.dep)}–{utcHm(s.arr)}
              </div>
            </div>
          ))}
          {master && d.kind === 'flight' && <Ftl r={r} duty={d} />}
          {d.crew.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <div style={{ fontFamily: mono, fontSize: 10, letterSpacing: '0.1em', color: 'var(--cp-acc)', marginBottom: 3 }}>CREW</div>
              {d.crew.map((c, k) => (
                <div key={k} style={{ fontSize: 11, color: 'var(--cp-txt)', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span>{c.name}</span>
                  <span style={{ fontFamily: mono, color: 'var(--cp-dim)' }}>{c.rank}{c.pic ? ' · PIC' : ''}{c.dhc ? ' · DHC' : ''}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        )
      })}
    </Sheet>
  )
}
