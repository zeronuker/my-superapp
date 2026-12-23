// Small building blocks shared by the Roster tabs, in the app's own look (mono, dim 9px labels, 4px corners).
const mono = 'var(--cb-font-mono)'

export const Card = ({ children, style, accent, className }) => (
  <div className={className} style={{ border: `1px solid ${accent ?? 'var(--cp-border)'}`, background: 'var(--cp-bg2)', borderRadius: 4, padding: 12, marginBottom: 12, ...style }}>{children}</div>
)

export const Label = ({ children, style }) => (
  <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--cp-dim)', marginBottom: 6, ...style }}>{children}</div>
)

// `fit`: the text scales with the box round the tiles (give it containerType 'inline-size'), for many tiles across.
export const Tile = ({ label, value, sub, fit }) => (
  <div style={{ border: '1px solid var(--cp-border)', background: 'var(--cp-bg3)', borderRadius: 4, padding: fit ? '8px 2px' : '8px 6px', minWidth: 0, textAlign: 'center' }}>
    <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: fit ? 'clamp(6px, 2.2cqi, 8.5px)' : 8.5, letterSpacing: fit ? '0.02em' : '0.12em', color: 'var(--cp-dim)' }}>{label}</div>
    <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: fit ? 'clamp(11px, 4.4cqi, 18px)' : 18, fontWeight: 500, color: 'var(--cp-txt)', marginTop: 2 }}>{value}</div>
    {sub && <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: fit ? 'clamp(6px, 2.3cqi, 9px)' : 9, color: 'var(--cp-dim)', marginTop: 1 }}>{sub}</div>}
  </div>
)
