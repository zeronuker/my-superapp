import Select from '@brand/Select'
import Collapse from '../../../components/Collapse'
import { MONTHS, pickYear } from '../../../utils/rosterMonths'

// Month and year picker, laid out like the eLogbook's: "this month", then ‹ month · year ›. Only months that are imported.
// `months` is sorted ('YYYY-MM'); `short` = three-letter month names (narrow screens).
// `home` = show "this month"; the Roster tab has it in its table instead.
export default function MonthPicker({ month, months, thisMonth, home, short, onChange }) {
  const at = months.indexOf(month)
  const year = month.slice(0, 4)
  const years = [...new Set(months.map(m => m.slice(0, 4)))]
  const btn = (label, disabled, onClick, path) => (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className="cp-btn" style={{
      boxShadow: 'var(--cp-key)', width: 36, height: 36, minWidth: 0, padding: 0, flexShrink: 0,
      display: 'flex', alignItems: 'center', justifyContent: 'center', color: disabled ? 'var(--cp-dim)' : 'var(--cp-acc)', opacity: disabled ? 0.4 : 1,
    }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
    </button>
  )
  const select = {
    height: 36, background: 'var(--cp-bg2)', border: '1px solid var(--cp-border)', borderRadius: 4, color: 'var(--cp-acc)',
    fontFamily: 'var(--cb-font-mono)', fontSize: short ? 13 : 15, fontWeight: 700, letterSpacing: '0.08em', padding: short ? '0 6px' : '0 10px',
  }
  return (
    <div className={short ? 'cp-month-box' : undefined}>
    <div className="cp-month-row" style={{ display: 'flex', alignItems: 'center', gap: short ? 6 : 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
        {/* the padding is room for the button's edge and shadow */}
        <Collapse horizontal open={home} style={{ margin: '-4px 0 -4px -4px' }}>
          <div style={{ padding: `4px ${short ? 6 : 8}px 4px 4px` }}>
            {btn('Go to this month', month === thisMonth, () => onChange(null), 'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM16 2v4M8 2v4M3 10h18')}
          </div>
        </Collapse>
        {btn('Previous month', !months[at - 1], () => onChange(months[at - 1]), 'M15 18l-6-6 6-6')}
      </div>
      <div className="cp-month-lists" style={{ display: 'flex', gap: short ? 6 : 8, minWidth: 0, ...(short ? { flex: 1 } : {}) }}>
      <Select aria-label="Month" value={month} onChange={onChange} style={{ ...select, minWidth: short ? 0 : 140, ...(short ? { flex: 1 } : {}) }}
        options={months.filter(m => m.startsWith(year)).map(m => {
          const name = MONTHS[Number(m.slice(5)) - 1]
          return { value: m, label: (short ? name.slice(0, 3) : name).toUpperCase() }
        })} />
      <Select aria-label="Year" value={year} onChange={y => onChange(pickYear(months, month, y))} style={{ ...select, minWidth: short ? 0 : 90, ...(short ? { flex: 1 } : {}) }}
        options={years.map(y => ({ value: y, label: y }))} />
      </div>
      {btn('Next month', !months[at + 1], () => onChange(months[at + 1]), 'M9 18l6-6-6-6')}
    </div>
    </div>
  )
}
