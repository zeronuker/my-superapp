// Small building blocks shared by the Roster tabs, in the app's own look (mono, dim 9px labels, 4px corners).
const mono = 'var(--cb-font-mono)'

export const Card = ({ children, style, accent, className }) => (
  <div className={className} style={{ border: `1px solid ${accent ?? 'var(--cp-border)'}`, background: 'var(--cp-bg2)', borderRadius: 4, padding: 12, marginBottom: 12, ...style }}>{children}</div>
)

export const Label = ({ children, style }) => (
  <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--cp-dim)', marginBottom: 6, ...style }}>{children}</div>
)

export const Tile = ({ label, value, sub }) => (
  <div style={{ border: '1px solid var(--cp-border)', background: 'var(--cp-bg3)', borderRadius: 4, padding: '8px 10px', minWidth: 0 }}>
    <div style={{ fontFamily: mono, fontSize: 8.5, letterSpacing: '0.12em', color: 'var(--cp-dim)' }}>{label}</div>
    <div style={{ fontFamily: mono, fontSize: 18, fontWeight: 500, color: 'var(--cp-txt)', marginTop: 2 }}>{value}</div>
    {sub && <div style={{ fontFamily: mono, fontSize: 9, color: 'var(--cp-dim)', marginTop: 1 }}>{sub}</div>}
  </div>
)

// A labelled bar: width = value / max.
export const Bar = ({ label, value, max, color = 'var(--cp-acc)', text }) => (
  <div style={{ display: 'grid', gridTemplateColumns: '84px minmax(0, 1fr) 36px', alignItems: 'center', gap: 8, marginBottom: 5, fontFamily: mono, fontSize: 10 }}>
    <span style={{ color: 'var(--cp-dim)', letterSpacing: '0.08em' }}>{label}</span>
    <span style={{ height: 8, background: 'var(--cp-bg3)', borderRadius: 2, overflow: 'hidden' }}>
      <span style={{ display: 'block', height: '100%', width: `${max ? Math.max(value ? 3 : 0, (value / max) * 100) : 0}%`, background: color, transition: 'width var(--cp-dur) var(--cb-ease)' }} />
    </span>
    <span style={{ textAlign: 'right', color: 'var(--cp-txt)' }}>{text ?? value}</span>
  </div>
)

export const Chip = ({ children, color = 'var(--cp-acc)' }) => (
  <span style={{
    display: 'inline-block', fontFamily: mono, fontSize: 9.5, letterSpacing: '0.06em', padding: '3px 7px', borderRadius: 4,
    color, border: `1px solid color-mix(in srgb, ${color} 55%, transparent)`, background: `color-mix(in srgb, ${color} 12%, transparent)`,
  }}>{children}</span>
)
