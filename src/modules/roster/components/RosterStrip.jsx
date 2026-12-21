import { initialsOf, firstName } from '../../../utils/rosterCompare'
import { personColor, AIRLINE } from '../rosterUi'

const mono = 'var(--cb-font-mono)'

function Avatar({ roster, color, size, master, compared, onClick, label }) {
  return (
    <button onClick={onClick} aria-label={label} className="cp-roster-avatar" style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, flexShrink: 0, minWidth: master ? 64 : 54,
      background: 'none', border: 'none', cursor: master ? 'default' : 'pointer', padding: '2px 0',
      opacity: master || compared ? 1 : 0.55, transition: 'opacity 0.15s',
    }}>
      <span style={{
        position: 'relative', width: size, height: size, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontFamily: mono, fontWeight: 700, fontSize: size * 0.34, color: 'var(--cp-txt)',
        background: `color-mix(in srgb, ${color} 18%, var(--cp-bg3))`,
        border: `${master ? 3 : compared ? 2 : 1}px solid ${master || compared ? color : 'var(--cp-border2)'}`,
        boxShadow: master ? `0 0 0 3px color-mix(in srgb, ${color} 22%, transparent)` : 'none',
      }}>
        {initialsOf(roster.person?.name)}
        <span title={AIRLINE[roster.airline]} style={{
          position: 'absolute', right: -1, bottom: -1, width: 9, height: 9, borderRadius: '50%',
          background: roster.airline === 'FY' ? 'var(--cp-orange)' : 'var(--cp-acc)', border: '2px solid var(--cp-bg)',
        }} />
      </span>
      <span style={{ fontFamily: mono, fontSize: 9, letterSpacing: '0.06em', color: master ? 'var(--cp-acc)' : 'var(--cp-dim)', whiteSpace: 'nowrap' }}>
        {master ? '★ ' : ''}{firstName(roster.person?.name).toUpperCase()}
      </span>
    </button>
  )
}

// The master pinned on the left (big, ringed, ★), a divider, then the other rosters. Tapping one moves it to the
// front, so it is compared with the master; the first `compareN` after the master are the compared ones.
export default function RosterStrip({ master, others, colorOf, compareN, onPick, onImport, importDisabled }) {
  return (
    <div className="cp-roster-strip" style={{
      display: 'flex', alignItems: 'flex-start', gap: 10, overflowX: 'auto', scrollbarWidth: 'none', padding: '6px 2px 8px',
      borderBottom: '1px solid var(--cp-border)', marginBottom: 14,
    }}>
      {master && <Avatar roster={master.roster} color={colorOf(master.id)} size={50} master label={`${master.roster.person?.name} (master)`} />}
      {others.length > 0 && <span aria-hidden="true" style={{ width: 1, alignSelf: 'stretch', background: 'var(--cp-border2)', flexShrink: 0 }} />}
      {others.map((rec, i) => (
        <span key={rec.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flexShrink: 0 }}>
          {i === compareN && <span aria-hidden="true" style={{ width: 1, height: 44, background: 'var(--cp-border2)', alignSelf: 'center', borderLeft: '1px dashed var(--cp-border2)' }} />}
          <Avatar roster={rec.roster} color={colorOf(rec.id)} size={38} compared={i < compareN}
            onClick={() => onPick(rec.id)} label={`Compare with ${rec.roster.person?.name}`} />
        </span>
      ))}
      <button onClick={onImport} disabled={importDisabled} className="cp-btn" style={{
        flexShrink: 0, minWidth: 74, marginLeft: 'auto', alignSelf: 'center', boxShadow: 'var(--cp-key)', position: 'sticky', right: 0, zIndex: 1,
        color: 'var(--cp-acc)', borderColor: 'var(--cp-acc)', background: 'var(--cp-accdim)', letterSpacing: '0.1em',
      }}>+ IMPORT</button>
    </div>
  )
}
