import { monthLabel } from '../rosterUi'

const arrow = { boxShadow: 'var(--cp-key)', width: 40, height: 34, minWidth: 0, padding: 0, flexShrink: 0, fontSize: 18 }

// ‹ DEC 2026 ›: the month the Roster and Statistics tabs show. Only months that are imported.
export default function MonthArrows({ month, months, onChange }) {
  const at = months.indexOf(month)
  const go = (step, label, glyph) => (
    <button type="button" onClick={() => onChange(months[at + step])} disabled={!months[at + step]} aria-label={label} className="cp-btn"
      style={{ ...arrow, opacity: months[at + step] ? 1 : 0.35 }}>{glyph}</button>
  )
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12, flexShrink: 0 }}>
      {go(-1, 'Previous month', '‹')}
      <span key={month} className="cp-roster-fade" style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 14, fontWeight: 500, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--cp-txt)' }}>{monthLabel(month)}</span>
      {go(1, 'Next month', '›')}
    </div>
  )
}
