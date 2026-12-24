// Viewing other sync codes: the row that switches between your roster and theirs, and the box to add a code.
const mono = 'var(--cb-font-mono)'

const chip = on => ({
  display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0, fontSize: 10, letterSpacing: '0.08em', padding: '8px 10px',
  boxShadow: 'var(--cp-key)', ...(on ? { color: 'var(--cp-acc)', borderColor: 'var(--cp-acc)', background: 'var(--cp-accdim)' } : {}),
})

export function CodeRow({ chips, current, hasOwn, onPick, onAdd }) {
  const button = (key, on, label, click) => (
    <button key={key} type="button" className="cp-btn cp-roster-fade" aria-pressed={on} onClick={click} style={chip(on)}>{label}</button>
  )
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, minWidth: 0 }}>
      {hasOwn && button('own', !current, 'MY ROSTER', () => onPick(null))}
      {/* tapping the open one closes it */}
      {chips.map(c => button(c.code, current === c.code, c.label, () => onPick(current === c.code ? null : c.code)))}
      {button('add', false, '+ CODE', onAdd)}
    </div>
  )
}

export function CodeBox({ chips, value, onChange, onView, onScan, onForget, busy, error }) {
  return (
    <div style={{ fontFamily: 'var(--cb-font-mono)', textAlign: 'left' }}>
      <div style={{ fontSize: 9, letterSpacing: '0.16em', color: 'var(--cp-dim)', marginBottom: 6 }}>VIEW A ROSTER BY SYNC CODE</div>
      <form style={{ display: 'flex', gap: 8 }} onSubmit={e => { e.preventDefault(); onView(value) }}>
        <input className="cp-input" value={value} onChange={e => onChange(e.target.value)} placeholder="XXXX-XXXX-XXXX" aria-label="Sync code"
          autoCapitalize="characters" autoCorrect="off" style={{ flex: 1, minWidth: 0 }} />
        <button type="submit" className="cp-btn" disabled={busy || !value.trim()} style={{ flexShrink: 0, minWidth: 64, padding: '8px 10px' }}>{busy ? '…' : 'VIEW'}</button>
      </form>
      <button type="button" className="cp-btn" onClick={onScan} style={{ width: '100%', marginTop: 8, padding: '8px 10px' }}>SCAN QR</button>
      {error && <div className="cp-roster-fade" style={{ fontSize: 11, color: 'var(--cp-red)', marginTop: 8 }}>{error}</div>}
      {chips.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
          {chips.map(c => (
            <span key={c.code} className="cp-roster-fade" style={{ display: 'inline-flex', alignItems: 'center', fontSize: 10, border: '1px solid var(--cp-border2)', background: 'var(--cp-bg3)', borderRadius: 4 }}>
              <button type="button" onClick={() => onView(c.code)} disabled={busy} style={{ background: 'none', border: 'none', color: 'var(--cp-txt)', font: 'inherit', padding: '7px 4px 7px 9px', cursor: 'pointer' }}>{c.label} · {c.code}</button>
              <button type="button" onClick={() => onForget(c.code)} aria-label={`Forget ${c.code}`} style={{ background: 'none', border: 'none', color: 'var(--cp-dim)', font: 'inherit', fontSize: 13, padding: '5px 9px', cursor: 'pointer' }}>×</button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
