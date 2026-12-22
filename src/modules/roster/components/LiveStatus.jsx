import { liveStatus, baseTzOf, routeShort, firstName, colorKind, flightProgress, reportTz, releaseTz } from '../../../utils/rosterCompare'
import { zoneOfIata } from '../../../utils/rosterTime'
import PixelAvatar from './PixelAvatar'
import { KIND_COLOR, hm, untilText, shortDate } from '../rosterUi'

const mono = 'var(--cb-font-mono)'
const label = { fontSize: 9, letterSpacing: '0.14em', color: 'var(--cp-dim)' }
const oneLine = { display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }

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

function column(rec, nowMs) {
  const r = rec.roster
  const s = liveStatus(r, nowMs)
  const st = s.state === 'training'
    ? { ...STATE.training, color: KIND_COLOR[colorKind('training', s.duty.code)] }
    : STATE[s.state]
  let detail = ''
  let flight = null
  if (s.state === 'flying') {
    const { flt, from, to, dep, arr } = s.sector
    detail = `${flt} ${from}-${to}`
    flight = {
      flt, pct: flightProgress(s.sector, nowMs), lands: untilText(Date.parse(arr), nowMs),
      dep: `${from} ${hm(dep, zoneOfIata(from) ?? baseTzOf(r))}`, arr: `${hm(arr, zoneOfIata(to) ?? baseTzOf(r))} ${to}`,
    }
  } else if (s.state === 'duty') detail = s.where ? `in ${s.where}` : ''
  else if (s.state === 'standby' || s.state === 'training') detail = `until ${hm(s.duty.release, releaseTz(r, s.duty))}`
  else if (s.state === 'check') detail = s.duty.code
  else if (s.state === 'off' || s.state === 'layover') detail = s.where ?? ''
  const n = s.next
  const next = n && s.state !== 'out' ? {
    in: untilText(Date.parse(n.report), nowMs),
    color: KIND_COLOR[colorKind(n.kind, n.code)],
    what: n.kind === 'flight' ? `${n.code} ${routeShort(n)}` : n.code,
    when: `${shortDate(n.date)} ${hm(n.report, reportTz(r, n))}`,
  } : null
  return { r, st, detail, flight, next, none: s.state === 'out' ? 'This roster does not cover today' : 'No more duties on this roster' }
}

// Flying: departure and arrival (each in its airport's time) over a bar of the rostered time gone.
function Progress({ f }) {
  const color = KIND_COLOR.flight
  return (
    <div style={{ fontSize: 11, color: 'var(--cp-muted)', fontVariantNumeric: 'tabular-nums' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0 6px', color: 'var(--cp-txt)' }}>
        <span style={{ whiteSpace: 'nowrap' }}>{f.dep}</span>
        <span style={{ whiteSpace: 'nowrap', marginLeft: 'auto' }}>{f.arr}</span>
      </div>
      <div role="progressbar" aria-label={`${f.flt} flight progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={f.pct}
        style={{ height: 4, borderRadius: 2, margin: '8px 0 7px', background: `color-mix(in srgb, ${color} 24%, var(--cp-bg3))` }}>
        <div style={{ position: 'relative', width: `${f.pct}%`, height: '100%', borderRadius: 2, background: color }}>
          <span style={{ position: 'absolute', right: -5, top: -3, width: 10, height: 10, boxSizing: 'border-box', borderRadius: '50%', background: color, border: '2px solid var(--cp-bg2)' }} />
        </div>
      </div>
      Lands in {f.lands}
    </div>
  )
}

// LIVE STATUS: the master and every compared roster side by side.
export default function LiveStatus({ recs, colorOf, nowMs, freeNext, width }) {
  const narrow = width / recs.length < 220
  return (
    <div style={{ border: '1px solid var(--cp-border)', background: 'var(--cp-bg2)', borderRadius: 4, marginBottom: 14, padding: 14, fontFamily: mono }}>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${recs.length}, minmax(0, 1fr))`, gap: '14px 12px' }}>
        {recs.map((rec, i) => {
          const c = column(rec, nowMs)
          const master = i === 0
          const color = colorOf(rec.id)
          return (
            <div key={rec.id} style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0, overflowWrap: 'anywhere' }}>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 9, minHeight: 51, paddingBottom: 10, boxSizing: 'border-box' }}>
                <span style={{
                  position: 'relative', width: master ? 38 : 30, height: master ? 38 : 30, borderRadius: '50%', flexShrink: 0, boxSizing: 'border-box',
                  background: `color-mix(in srgb, ${color} 22%, var(--cp-bg3))`, border: `${master ? 3 : 1}px solid ${color}`,
                }}><span style={{ position: 'absolute', inset: 0, borderRadius: '50%', overflow: 'hidden' }}><PixelAvatar person={c.r.person} /></span></span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ ...oneLine, fontSize: master ? 13 : 11, fontWeight: 500, letterSpacing: '0.06em', color: 'var(--cp-txt)' }}>
                    {master ? '★ ' : ''}{firstName(c.r.person?.name).toUpperCase()}
                  </span>
                  <span style={{ ...oneLine, fontSize: 9, color: 'var(--cp-dim)', letterSpacing: '0.04em' }}>
                    {c.r.airline} · {c.r.person?.rank ?? ''}
                  </span>
                </span>
                <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: master ? 3 : 2, borderRadius: 1, background: `linear-gradient(90deg, ${color}, color-mix(in srgb, ${color} 15%, transparent))` }} />
              </div>
              <div key={c.st.text} className="cp-roster-fade" style={{ fontSize: master ? 13.5 : 12, fontWeight: 500, letterSpacing: '0.05em', color: c.st.color }}>
                {c.st.icon} {c.st.text}{c.detail && ` · ${c.detail}`}
              </div>
              {c.flight && <Progress f={c.flight} />}
              {c.next ? (
                <div>
                  <div style={label}>NEXT DUTY IN</div>
                  <div style={{ fontSize: master ? (narrow ? 21 : 25) : (narrow ? 17 : 19), lineHeight: 1.25, fontWeight: 700, color: 'var(--cp-txt)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{c.next.in}</div>
                  <div style={{ fontSize: 12, lineHeight: 1.45, color: 'var(--cp-muted)' }}>
                    <div style={{ color: 'var(--cp-txt)' }}><span aria-hidden="true" style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: c.next.color, marginRight: 6 }} />{c.next.what}</div>
                    <div>{c.next.when}</div>
                  </div>
                </div>
              ) : <div style={{ fontSize: 11, color: 'var(--cp-dim)', lineHeight: 1.45 }}>{c.none}</div>}
            </div>
          )
        })}
      </div>
      {recs.length > 1 && (
        <div style={{ borderTop: '1px solid var(--cp-border2)', marginTop: 14, paddingTop: 10, fontSize: 10, letterSpacing: '0.06em', color: 'var(--cp-dim)' }}>
          ✦ FREE TOGETHER: {freeNext ? <span style={{ color: 'var(--cp-green)' }}>{freeNext}</span> : 'none left this month'}
        </div>
      )}
    </div>
  )
}
