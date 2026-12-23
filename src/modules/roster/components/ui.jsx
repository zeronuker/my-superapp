// Small building blocks shared by the Roster tabs, in the app's own look (mono, dim 9px labels, 4px corners).
const mono = 'var(--cb-font-mono)'

export const Card = ({ children, style, accent, className }) => (
  <div className={className} style={{ border: `1px solid ${accent ?? 'var(--cp-border)'}`, background: 'var(--cp-bg2)', borderRadius: 4, padding: 12, marginBottom: 12, ...style }}>{children}</div>
)

export const Label = ({ children, style }) => (
  <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--cp-dim)', marginBottom: 6, ...style }}>{children}</div>
)

export const Tile = ({ label, value, sub }) => (
  <div style={{ border: '1px solid var(--cp-border)', background: 'var(--cp-bg3)', borderRadius: 4, padding: '8px 6px', minWidth: 0, textAlign: 'center' }}>
    <div style={{ fontFamily: mono, fontSize: 8.5, letterSpacing: '0.12em', color: 'var(--cp-dim)' }}>{label}</div>
    <div style={{ fontFamily: mono, fontSize: 18, fontWeight: 500, color: 'var(--cp-txt)', marginTop: 2 }}>{value}</div>
    {sub && <div style={{ fontFamily: mono, fontSize: 9, color: 'var(--cp-dim)', marginTop: 1 }}>{sub}</div>}
  </div>
)
