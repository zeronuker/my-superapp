const mono = 'var(--cb-font-mono)'

// The title block at the top of the Duty Log and Briefing list pages: title, accent subtitle, and
// an action button on the right. Shared so the two modules stay identical.
export function ModuleHeader({ title, subtitle, action, back, large = false }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center', ...(large ? { flexWrap: 'wrap', gap: 8 } : {}),
      borderBottom: large ? '2px solid var(--cp-acc)' : '1px solid var(--cp-border)', paddingBottom: large ? 12 : 10, marginBottom: 14,
    }}>
      <div>
        {back}
        <div style={large
          ? { fontFamily: 'var(--cb-font-display)', fontSize: 28, fontWeight: 700, letterSpacing: '0.08em', lineHeight: 1.1, color: 'var(--cp-txt)' }
          : { fontFamily: mono, fontSize: 13, fontWeight: 500, letterSpacing: '0.12em', color: 'var(--cp-txt)' }}>{title}</div>
        <div style={{ fontFamily: mono, fontSize: large ? 12 : 9, letterSpacing: '0.16em', color: 'var(--cp-acc)', marginTop: large ? 3 : 0 }}>{subtitle}</div>
      </div>
      {action}
    </div>
  )
}

