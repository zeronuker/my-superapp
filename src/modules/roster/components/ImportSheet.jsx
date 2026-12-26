import Sheet from './Sheet'
import { FORMAT_LABEL, monthLabel, shortDate } from '../rosterUi'

const mono = 'var(--cb-font-mono)'

// What was read from each file, and every row the app could not read or that did not add up: nothing fails quietly.
export default function ImportSheet({ results, onClose }) {
  return (
    <Sheet open={!!results} onClose={onClose} title="IMPORT RESULT" subtitle="WHAT THE APP READ" maxWidth={520}>
      {(results ?? []).map((res, i) => {
        if (res.error) {
          return (
            <div key={i} style={{ marginBottom: 12, padding: 10, border: '1px solid color-mix(in srgb, var(--cp-red) 50%, transparent)', borderRadius: 4 }}>
              <div style={{ fontFamily: mono, fontSize: 11, color: 'var(--cp-red)', wordBreak: 'break-all' }}>✕ {res.name}</div>
              <div style={{ fontFamily: 'var(--cb-font-body)', fontSize: 12, color: 'var(--cp-txt)', marginTop: 4 }}>{res.error}</div>
            </div>
          )
        }
        const r = res.roster
        const flying = r.duties.filter(d => d.kind === 'flight').length
        const checks = r.issues
        // the days the app is not sure about, in plain dates
        const unsure = [...new Set(r.duties.filter(d => d.kind === 'other' || d.kind === 'awol').map(d => d.date))].sort()
        return (
          <div key={i} style={{ marginBottom: 12, padding: 10, border: `1px solid ${checks.length ? 'color-mix(in srgb, var(--cp-orange) 50%, transparent)' : 'color-mix(in srgb, var(--cp-green) 45%, transparent)'}`, borderRadius: 4 }}>
            <div style={{ fontFamily: mono, fontSize: 12, fontWeight: 500, color: 'var(--cp-txt)' }}>
              {checks.length ? '!' : '✓'} {r.person?.name ?? res.name}
            </div>
            <div style={{ fontSize: 11, color: 'var(--cp-dim)', marginTop: 2 }}>
              {monthLabel(r.month)} · {r.airline === 'AK' ? 'AirAsia' : FORMAT_LABEL[r.format]} · {flying} flying duties · {r.duties.length} duties in all
              {res.replaced ? ' · replaced the earlier copy' : ''}
            </div>
            {unsure.length > 0 && (
              <div style={{ marginTop: 8, fontFamily: 'var(--cb-font-body)', fontSize: 12, color: 'var(--cp-txt)' }}>
                <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 10, letterSpacing: '0.1em', color: 'var(--cp-orange)', marginBottom: 3 }}>CHECK THESE DATES AGAINST YOUR PDF</div>
                {unsure.map(shortDate).join(', ')}
                <div style={{ fontSize: 11, color: 'var(--cp-dim)', marginTop: 2 }}>They show as busy, marked "to check".</div>
              </div>
            )}
            {checks.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 10, letterSpacing: '0.1em', color: 'var(--cp-orange)', marginBottom: 3 }}>DETAILS ({checks.length})</div>
                {checks.map((c, k) => (
                  <div key={k} style={{ fontFamily: 'var(--cb-font-body)', fontSize: 11, color: 'var(--cp-txt)', padding: '2px 0' }}>
                    {c.raw && <span style={{ fontFamily: mono, color: 'var(--cp-dim)' }}>{c.raw} — </span>}{c.reason}
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </Sheet>
  )
}
