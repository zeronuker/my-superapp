import { useBulkStore } from '../store/bulkStore'

// UPDATE ALL's progress bar and final report (temporary; see store/bulkStore.js). Mounted once in App.jsx so it stays on screen above the briefing
// windows UPDATE ALL opens one after another. Nothing here when idle.
const mono = { fontFamily: 'var(--cb-font-mono)' }

export default function BulkUpdate() {
  const { status, progress, report, stopRequested, stop, dismiss } = useBulkStore()
  if (status === 'idle') return null

  if (status === 'running') {
    const pct = progress.total ? Math.round((progress.i / progress.total) * 100) : 0
    return (
      <div role="status" style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100000, background: 'var(--cp-bg2)', borderBottom: '1px solid var(--cp-acc)', padding: '10px 14px calc(10px + env(safe-area-inset-top, 0px))' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, maxWidth: 860, margin: '0 auto' }}>
          <span className="cp-spinner" aria-hidden="true" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ ...mono, fontSize: 11, letterSpacing: '0.1em', color: 'var(--cp-acc)' }}>UPDATING BRIEFINGS · {Math.min(progress.i + 1, progress.total)} / {progress.total}</div>
            <div style={{ fontSize: 11, color: 'var(--cp-dim)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{stopRequested ? 'Stopping after this one…' : progress.name || 'Starting…'} · keep this screen open</div>
          </div>
          <button className="cp-btn" onClick={stop} disabled={stopRequested} style={{ ...mono, fontSize: 10, letterSpacing: '0.1em', padding: '8px 12px', flexShrink: 0, minWidth: 64 }}>STOP</button>
        </div>
        <div style={{ height: 3, background: 'var(--cp-bg3)', borderRadius: 2, marginTop: 8, overflow: 'hidden' }}>
          <i style={{ display: 'block', height: '100%', width: `${pct}%`, background: 'var(--cp-acc)', transition: 'width 0.4s ease' }} />
        </div>
      </div>
    )
  }

  // done
  const up = report?.updated ?? [], need = report?.needsYou ?? []
  return (
    <div role="dialog" aria-modal="true" aria-label="Update all briefings: report" style={{ position: 'fixed', inset: 0, zIndex: 100001, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: 'var(--cp-bg2)', border: '1px solid var(--cp-acc)', borderRadius: 10, width: '100%', maxWidth: 520, maxHeight: '86vh', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--cp-border3)' }}>
          <div style={{ ...mono, fontSize: 12, letterSpacing: '0.12em', color: 'var(--cp-acc)' }}>UPDATE ALL · {report?.error ? 'NOT DONE' : report?.stopped ? 'STOPPED' : 'DONE'}</div>
          {report?.error
            ? <div style={{ fontSize: 13, marginTop: 6, color: 'var(--cp-yellow)' }}>{report.error}</div>
            : <div style={{ fontSize: 13, marginTop: 6 }}>{up.length} updated · {need.length} need you{report?.stopped ? ` · stopped after ${report.done} of ${report.total}` : ''}</div>}
        </div>
        <div style={{ padding: '10px 16px', overflowY: 'auto', fontSize: 12 }}>
          {need.length > 0 && (
            <>
              <div className="cp-label" style={{ margin: '4px 0 6px', color: 'var(--cp-yellow)' }}>NEED YOU ({need.length})</div>
              {need.map(n => (
                <div key={n.id} style={{ padding: '6px 0', borderBottom: '1px dashed var(--cp-border3)' }}>
                  <div style={{ ...mono, fontSize: 11 }}>{n.name}</div>
                  <div style={{ color: 'var(--cp-dim)', marginTop: 2 }}>{n.reason}</div>
                </div>
              ))}
            </>
          )}
          {up.length > 0 && (
            <>
              <div className="cp-label" style={{ margin: '12px 0 6px', color: 'var(--cp-green)' }}>UPDATED ({up.length})</div>
              {up.map(u => (
                <div key={u.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '4px 0', borderBottom: '1px dashed var(--cp-border3)' }}>
                  <span style={{ ...mono, fontSize: 11, minWidth: 0, overflowWrap: 'anywhere' }}>{u.name}</span>
                  <span style={{ color: 'var(--cp-dim)', textAlign: 'right', flexShrink: 0, maxWidth: '55%' }}>{u.what}</span>
                </div>
              ))}
            </>
          )}
          {!report?.error && up.length > 0 && <div style={{ ...mono, fontSize: 10, color: 'var(--cp-dim)', marginTop: 12, lineHeight: 1.5 }}>Now tap SYNC (Settings → Cloud Sync) so your cloud copy gets the changes.</div>}
        </div>
        <div style={{ padding: '12px 16px', borderTop: '1px solid var(--cp-border3)' }}>
          <button className="cp-btn" onClick={dismiss} style={{ width: '100%', padding: '10px', ...mono, fontSize: 11, letterSpacing: '0.12em', borderColor: 'var(--cp-acc)', color: 'var(--cp-acc)' }}>CLOSE</button>
        </div>
      </div>
    </div>
  )
}
