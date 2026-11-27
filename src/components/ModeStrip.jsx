import { TabIcon } from './TabIcon'

// The Calculator's mode strip as one shared piece (Prayer, Satellite, Aerodromes): a boxed row of tabs at the LEFT,
// the active one in the accent colour. On a phone the `cp-mode-*` rules in index.css make the tabs fill one even row.
// options: [{ id, label, icon?, color? }] — an `icon` (emoji) shows the tab's icon from the chosen icon set; a `color` (a CSS colour)
// replaces the accent for that tab's selected state (the Flight Details tab's ACTUAL).
// (The Calculator and B737 Performance still carry their own copy of this markup.)
export default function ModeStrip({ options, value, onChange, marginBottom = 20 }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'flex-start', marginBottom }}>
      <div className="cp-mode-strip cp-mode-strip-row" role="tablist" style={{
        display: 'inline-flex',
        background: 'var(--cp-bg3)',
        border: '1px solid var(--cp-border)',
        borderRadius: 6,
        padding: 3,
        gap: 3,
        maxWidth: '100%',
        overflowX: 'auto',
      }}>
        {options.map(({ id, label, icon, color }) => {
          const on = value === id
          const tone = color ?? 'var(--cp-acc)'
          return (
            <button key={id} role="tab" aria-selected={on} className="cp-mode-btn" onClick={() => onChange(id)} style={{
              fontFamily: 'var(--cb-font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.04em',
              padding: '7px 14px', borderRadius: 4,
              border: `1px solid ${on ? tone : 'transparent'}`,
              cursor: 'pointer',
              background: on ? (color ? `color-mix(in srgb, ${color} 14%, var(--cp-bg3))` : 'var(--cp-accdim)') : 'transparent',
              color: on ? tone : 'var(--cp-dim)',
              transition: 'all 0.12s',
              display: 'flex', alignItems: 'center', gap: 6,
              whiteSpace: 'nowrap', flexShrink: 0,
            }}>
              {icon && <TabIcon id={id} emoji={icon} size={13} />}
              {label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
