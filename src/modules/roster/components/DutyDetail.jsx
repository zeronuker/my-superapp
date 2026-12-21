import Sheet from './Sheet'
import { baseTzOf, routeOf } from '../../../utils/rosterCompare'
import { zoneOfIata, msToLocal } from '../../../utils/rosterTime'
import { KIND_COLOR, KIND_LABEL, hm, utcHm, shortDate, dowOf } from '../rosterUi'

const mono = 'var(--cb-font-mono)'
const row = { display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 12, padding: '4px 0', borderBottom: '1px solid var(--cp-border)' }

// Everything the roster says about one day's duties: times (base-local and UTC), each sector, crew, anything to check.
export default function DutyDetail({ detail, onClose }) {
  const open = !!detail
  const { rec, cell } = detail ?? {}
  const r = rec?.roster
  const tz = r ? baseTzOf(r) : 'UTC'
  return (
    <Sheet open={open} onClose={onClose}
      title={cell ? `${dowOf(cell.date).toUpperCase()} ${shortDate(cell.date).toUpperCase()}` : ''}
      subtitle={r ? `${r.person?.name ?? ''} · ${KIND_LABEL[cell.kind]}` : ''}>
      {cell && cell.duties.length === 0 && <div style={{ fontSize: 12, color: 'var(--cp-dim)' }}>No duty on this day.</div>}
      {cell && cell.duties.map((d, i) => (
        <div key={i} style={{ marginBottom: 14 }}>
          <div style={{ fontFamily: mono, fontSize: 12, fontWeight: 500, color: KIND_COLOR[d.kind], marginBottom: 4 }}>
            {d.code}{d.kind === 'flight' ? ` · ${routeOf(d)}` : ''}{d.label ? ` · ${d.label}` : ''}
          </div>
          {(d.kind === 'awol' || d.kind === 'other') && (
            <div style={{ fontSize: 11, color: 'var(--cp-red)', marginBottom: 6 }}>The roster marks this "{d.code}": check it with crewing. It is not counted as a free day.</div>
          )}
          <div style={row}><span style={{ color: 'var(--cp-dim)' }}>{d.kind === 'flight' ? 'Report' : 'Starts'}</span><span style={{ fontFamily: mono }}>{hm(d.report, tz)} ({utcHm(d.report)})</span></div>
          <div style={row}><span style={{ color: 'var(--cp-dim)' }}>{d.kind === 'flight' ? 'Release' : 'Ends'}</span><span style={{ fontFamily: mono }}>{hm(d.release, tz)} ({utcHm(d.release)}){msToLocal(Date.parse(d.release), tz).date > msToLocal(Date.parse(d.report), tz).date ? ' ⁺¹' : ''}</span></div>
          {d.sectors.map((s, k) => (
            <div key={k} style={{ ...row, flexDirection: 'column', gap: 2 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: mono, fontWeight: 500 }}>
                <span>{s.flt} {s.from}–{s.to}{s.dh ? ' · DH' : ''}</span>
                <span style={{ color: 'var(--cp-dim)', fontWeight: 400 }}>{s.ac ?? ''}</span>
              </div>
              <div style={{ fontFamily: mono, fontSize: 11, color: 'var(--cp-dim)' }}>
                {hm(s.dep, zoneOfIata(s.from) ?? tz)} {s.from} → {hm(s.arr, zoneOfIata(s.to) ?? tz)} {s.to} (local) · {utcHm(s.dep)}–{utcHm(s.arr)}
              </div>
            </div>
          ))}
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
      ))}
    </Sheet>
  )
}
