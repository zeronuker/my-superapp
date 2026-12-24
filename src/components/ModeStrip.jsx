import { TabIcon } from './TabIcon'
import { useGlide } from './useGlide'

// The Calculator's mode strip as one shared piece (Prayer, Satellite, Aerodromes): a boxed row of tabs at the LEFT,
// the active one in the accent colour. On a phone the `cp-mode-*` rules in index.css make the tabs fill one even row.
// options: [{ id, label, icon?, color? }] — an `icon` (emoji) shows the tab's icon from the chosen icon set; a `color` (a CSS colour)
// replaces the accent for that tab's selected state (the Flight Details tab's ACTUAL).
// (The Calculator and B737 Performance still carry their own copy of this markup.)
export default function ModeStrip({ options, value, onChange, marginBottom = 20 }) {
  // One highlight glides to the chosen tab (useGlide); the tabs themselves stay plain.
  const { rowRef, indicator } = useGlide(value, { box: true })
  const tint = options.find(o => o.id === value)?.color
  return (
    <div style={{ display: 'flex', justifyContent: 'flex-start', marginBottom }}>
      <div ref={rowRef} className="cp-mode-strip cp-mode-strip-row" role="tablist" style={{
        '--mode-tone': tint ?? 'var(--cp-acc)',
        '--mode-fill': tint ? `color-mix(in srgb, ${tint} 14%, var(--cp-bg3))` : 'var(--cp-accdim)',
        position: 'relative',
        display: 'inline-flex',
        background: 'var(--cp-bg3)',
        border: '1px solid var(--cp-border)',
        borderRadius: 4,
        padding: 3,
        gap: 3,
        maxWidth: '100%',
        overflowX: 'auto',
      }}>
        {indicator}
        {options.map(({ id, label, icon, color }) => {
          const on = value === id
          const tone = color ?? 'var(--cp-acc)'
          return (
            <button key={id} role="tab" aria-selected={on} className="cp-mode-btn" onClick={() => onChange(id)} style={{
              fontFamily: 'var(--cb-font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.04em',
              padding: '7px 14px', borderRadius: 4,
              border: '1px solid transparent',
              cursor: 'pointer',
              background: 'transparent',
              color: on ? tone : 'var(--cp-dim)',
              transition: 'all 0.12s',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              whiteSpace: 'nowrap', flexShrink: 0, position: 'relative', zIndex: 1,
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
