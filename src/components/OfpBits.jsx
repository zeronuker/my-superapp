import { utcParts, localParts } from '../utils/ofpTimes'
import { getRoleStyle } from '../utils/metarSeverity'

// Shared by the Briefing tab's imported-OFP card and the Flight Details tab.

// `after`: anything drawn under the figure (the Flight Details tab's ACTUAL lines).
export function Field({ label, value, sub, flex = 1, after }) {
  return (
    <div style={{ flex, minWidth: 0 }}>
      <div className="cp-label" style={{ margin: '0 0 3px' }}>{label}</div>
      <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 14, letterSpacing: '0.04em' }}>{value ?? '—'}</div>
      {sub && <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 11, color: 'var(--cp-dim)', marginTop: 2, lineHeight: 1.35, overflowWrap: 'anywhere' }}>{sub}</div>}
      {after}
    </div>
  )
}

// STD or STA: the UTC time and date, then the local time (with offset) and date at that airport.
// `side`: the local time sits beside the UTC time instead of under it (Flight Details). On a narrow screen the offset
// moves from the time to the date line ("26 NOV · +08") and the year is dropped, so both still fit.
const noYear = date => date.replace(/ \d{4}$/, '')
const DateText = ({ date }) => <><span className="fd-wide">{date}</span><span className="fd-narrow">{noYear(date)}</span></>
export function TimeCol({ label, iso, tz, align, side }) {
  const u = iso && utcParts(iso)
  const l = iso && localParts(iso, tz)
  const small = { fontFamily: 'var(--cb-font-mono)', fontSize: 10, color: 'var(--cp-dim)', letterSpacing: '0.06em' }
  if (side) {
    return (
      <div style={{ textAlign: align }}>
        <div className="cp-label" style={{ margin: 0 }}>{label}</div>
        <div className="fd-tt" style={{ display: 'flex', gap: 16, justifyContent: align === 'right' ? 'flex-end' : 'flex-start' }}>
          <div>
            <div className="fd-t1" style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 16 }}>{u ? u.time : '—'}</div>
            {u && <div style={{ ...small, marginTop: 3 }}><DateText date={u.date} /> · UTC</div>}
          </div>
          {l && (
            <div>
              <div className="fd-t1" style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 16 }}>{l.time}<span className="fd-offs" style={{ fontSize: 11, color: 'var(--cp-dim)' }}> {l.offset}</span></div>
              <div style={{ ...small, marginTop: 3 }}><DateText date={l.date} /> · <span className="fd-wide">LOCAL</span><span className="fd-narrow">{l.offset.slice(0, 3)}</span></div>
            </div>
          )}
        </div>
      </div>
    )
  }
  return (
    <div style={{ textAlign: align }}>
      <div className="cp-label" style={{ margin: 0 }}>{label}</div>
      <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 16 }}>{u ? u.time : '—'}</div>
      {u && <div style={small}>{u.date} · UTC</div>}
      {l && (
        <>
          <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 13, marginTop: 8 }}>{l.time} {l.offset}</div>
          <div style={small}>{l.date} · LOCAL</div>
        </>
      )}
    </div>
  )
}

// An airport chip in the colour the weather cards and the map give its role
// (destination alternate 1/2, enroute alternate 1…5). `role` null = the FIR colour.
export function Chip({ code, role }) {
  const s = role ? getRoleStyle(role) : null
  return (
    <span style={{
      display: 'inline-block', padding: '3px 8px', marginRight: 6, borderRadius: 4,
      border: `1px solid ${s ? s.borderLatest : 'var(--cp-fir)'}`, color: s ? s.color : 'var(--cp-fir)',
      background: s ? s.bgLatest : 'transparent', fontFamily: 'var(--cb-font-mono)', fontSize: 12,
    }}>{code}</span>
  )
}
