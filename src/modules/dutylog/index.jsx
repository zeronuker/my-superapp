import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import useDutyLogStore from './store/dutylogStore'
import LogList, { isLogSynced } from './pages/LogList'
import LogEditor from './pages/LogEditor'
import { generateSyncCode, pushLogs, viewLogs, claimAndRestore } from './services/sync'
import { relativeTimeFromNow } from './utils/relativeTime'
import { useCalculatorStore } from '../../store/calculatorStore'
import { syncBriefingsNow, syncOneLog } from '../../services/briefingCloud'
import { Dots, SyncBar } from '../../components/SyncStatus'
import { useTransitionAnim } from '../../useTransitionAnim'

const mono = 'var(--cb-font-mono)'

export default function DutyLogModule({ onOpenSettings, animStyle }) {
  const {
    logs, editingId, setEditingId, createLog,
    updateLog, deleteLog,
    addAircraft, removeAircraft, updateAircraft,
    addSector, removeSector, updateSector,
    addCrew, updateCrew, removeCrew, copyCrew,
    syncCode, lastSyncedAt, logSyncedAt, markSynced, replaceLogs, ensureDeviceId,
    viewCodeHistory, addViewCode, removeViewCode,
  } = useDutyLogStore()

  const editing = logs.find(l => l.id === editingId)
  // List ↔ editor: forward into the editor, back out to the list.
  const pageAnim = useTransitionAnim(editing ? 'editor' : 'list', ['list', 'editor'], animStyle)

  // Tracks the log created by the most recent "+ NEW" tap so the sync prompt
  // can fire once the user returns to the list, instead of immediately —
  // unlike the mockup's flat list, "+ NEW" here jumps straight into the editor.
  const [justCreatedId, setJustCreatedId] = useState(null)
  const [syncPromptId, setSyncPromptId] = useState(null)
  const [syncingId, setSyncingId] = useState(null)   // the log whose card SYNC is running
  const [syncError, setSyncError] = useState('')

  // If the log being edited disappears (e.g. deleted), fall back to the list.
  useEffect(() => {
    if (editingId && !editing) setEditingId(null)
  }, [editingId, editing])

  const handleNew = () => {
    const id = createLog()
    setJustCreatedId(id)
    setEditingId(id)
  }

  const handleBackFromEditor = () => {
    setEditingId(null)
    if (justCreatedId) {
      if (!syncCode) setSyncPromptId(justCreatedId)
      setJustCreatedId(null)
    }
  }

  const handleDeleteFromList = (id) => {
    deleteLog(id)
    if (id === syncPromptId) setSyncPromptId(null)
  }

  // A log card's SYNC: only that log goes up. One at a time.
  const handleSyncNow = async (logId) => {
    if (!syncCode || syncingId) return
    setSyncError('')
    setSyncingId(logId)
    try {
      await syncOneLog(logId)
    } catch (e) {
      setSyncError(e.status === 403
        ? 'This device no longer owns this code — ownership was transferred to another device.'
        : e.message)
    } finally {
      setSyncingId(null)
    }
  }

  const handleImport = async (code) => {
    const deviceId = ensureDeviceId()
    const restored = await claimAndRestore(code, deviceId)
    replaceLogs(restored)
    markSynced(code)
  }

  const actions = { updateLog, deleteLog, addAircraft, removeAircraft, updateAircraft, addSector, removeSector, updateSector, addCrew, updateCrew, removeCrew, copyCrew }

  return (
    <div className="dutylog-shell">
      <div key={editing ? 'editor' : 'list'} className={pageAnim.className} style={pageAnim.style}>
      {editing ? (
        <LogEditor
          key={editing.id}
          log={editing}
          actions={actions}
          onBack={handleBackFromEditor}
          onDelete={(id) => { deleteLog(id); setEditingId(null) }}
        />
      ) : (
        <LogList
          logs={logs}
          onNew={handleNew}
          onOpen={setEditingId}
          onDelete={handleDeleteFromList}
          syncCode={syncCode}
          lastSyncedAt={lastSyncedAt}
          logSyncedAt={logSyncedAt}
          onSyncNow={handleSyncNow}
          syncingId={syncingId}
          syncError={syncError}
          syncPromptId={syncPromptId}
          onDismissSyncPrompt={() => setSyncPromptId(null)}
          onOpenSettings={onOpenSettings}
          onView={viewLogs}
          onImport={handleImport}
          animStyle={animStyle}
          viewCodeHistory={viewCodeHistory}
          onAddViewCode={addViewCode}
          onRemoveViewCode={removeViewCode}
        />
      )}
      </div>
    </div>
  )
}

export function DutyLogBackupSync() {
  const logs = useDutyLogStore(s => s.logs)
  const syncCode = useDutyLogStore(s => s.syncCode)
  const lastSyncedAt = useDutyLogStore(s => s.lastSyncedAt)
  const markSynced = useDutyLogStore(s => s.markSynced)
  const ensureDeviceId = useDutyLogStore(s => s.ensureDeviceId)
  const briefingSaves = useCalculatorStore(s => s.briefing.saves)
  const briefingCloud = useCalculatorStore(s => s.briefing.cloud)
  const briefingsBackedUp = briefingSaves.filter(b => briefingCloud.synced[b.id] === b.name).length
  const logSyncedAt = useDutyLogStore(s => s.logSyncedAt)
  const logsBackedUp = logs.filter(l => isLogSynced(l, lastSyncedAt, logSyncedAt)).length

  const [copied, setCopied] = useState(false)
  const [copiedBookmark, setCopiedBookmark] = useState(false)
  const [copiedBackfill, setCopiedBackfill] = useState(false)
  const [busy, setBusy] = useState(false)
  const [phase, setPhase] = useState('')           // while syncing: 'logs' | 'briefings'
  const [progress, setProgress] = useState(null)   // { done, total } of the briefings being sent
  const [justDone, setJustDone] = useState(false)  // the button says DONE for a moment after a sync
  const doneTimer = useRef(null)
  useEffect(() => () => clearTimeout(doneTimer.current), [])
  const [error, setError] = useState('')
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!syncCode) { setQrDataUrl(''); return }
    QRCode.toDataURL(syncCode, { margin: 1, width: 180 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''))
  }, [syncCode])

  const runBackup = async () => {
    setError('')
    setBusy(true)
    setPhase('logs')
    try {
      const code = syncCode || generateSyncCode()
      const deviceId = ensureDeviceId()
      await pushLogs(code, logs, deviceId)
      markSynced(code)
      // Saved briefings share this code and this button.
      setPhase('briefings'); setProgress(null)
      await syncBriefingsNow((done, total) => setProgress({ done, total }))
      setJustDone(true)
      clearTimeout(doneTimer.current)
      doneTimer.current = setTimeout(() => setJustDone(false), 2200)
    } catch (e) {
      setError(e.status === 403
        ? 'This device no longer owns this code — ownership was transferred to another device.'
        : e.message)
    } finally {
      setBusy(false)
      setPhase('')
    }
  }

  const handleCopy = () => {
    if (!syncCode) return
    navigator.clipboard?.writeText(syncCode)
    setCopied(true)
    setTimeout(() => setCopied(false), 1200)
  }

  // The SuperApp OFP bookmark: run on cvr.batikair.com.my, it loads public/cvr-send.js, which sends a
  // flight's XmlOFP to this code's OFP inbox (Briefing → + NEW → From CVR).
  const bookmark = syncCode && `javascript:(()=>{window.__cbCvr={api:'${location.origin}',code:'${syncCode}'};` +
    `const s=document.createElement('script');s.src='${location.origin}/cvr-send.js?'+Date.now();document.body.appendChild(s)})()`
  const copyBookmark = () => {
    navigator.clipboard?.writeText(bookmark)
    setCopiedBookmark(true)
    setTimeout(() => setCopiedBookmark(false), 1200)
  }

  // TEMPORARY: the same bookmark, told to go back to BACKFILL_SINCE (public/cvr-send.js `since`): it reads every page of the flight list. Delete with UPDATE ALL.
  const BACKFILL_SINCE = '2026-09-20'
  const backfillBookmark = syncCode && `javascript:(()=>{window.__cbCvr={api:'${location.origin}',code:'${syncCode}',since:'${BACKFILL_SINCE}'};` +
    `const s=document.createElement('script');s.src='${location.origin}/cvr-send.js?'+Date.now();document.body.appendChild(s)})()`
  const copyBackfillBookmark = () => {
    navigator.clipboard?.writeText(backfillBookmark)
    setCopiedBackfill(true)
    setTimeout(() => setCopiedBackfill(false), 1200)
  }

  const relTime = relativeTimeFromNow(lastSyncedAt, now)

  return (
    <div>
      {/* Status card */}
      <div className="cp-card-bg3" style={{
        position: 'relative', overflow: 'hidden',
        display: 'flex', alignItems: 'center', gap: 10,
        border: `1px solid ${busy ? 'var(--cp-acc)' : 'var(--cp-border)'}`,
        borderRadius: 6, padding: '10px 12px', marginBottom: 14,
      }}>
        <div className={busy ? 'cp-pulse' : undefined} style={{
          width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
          background: busy ? 'var(--cp-acc)' : syncCode ? 'var(--cp-green)' : 'var(--cp-dim)',
        }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: mono, fontSize: 11, letterSpacing: '0.06em', color: 'var(--cp-txt)' }}>
            {phase === 'logs' ? 'SYNCING DUTY LOGS'
              : phase === 'briefings' ? `SYNCING SAVED BRIEFINGS${progress?.total ? ` · ${progress.done} OF ${progress.total}` : ''}`
              : syncCode ? (relTime ? `LAST SYNCED · ${relTime}` : 'CLOUD SYNC READY') : 'NO CLOUD SYNC CODE DETECTED FOR THIS DEVICE'}
          </div>
          {syncCode && (
            <div style={{ fontFamily: mono, fontSize: 9, color: 'var(--cp-dim)', letterSpacing: '0.08em', marginTop: 2 }}>
              {syncCode}
            </div>
          )}
          {syncCode && (
            <div style={{ fontFamily: mono, fontSize: 9, color: 'var(--cp-dim)', letterSpacing: '0.08em', marginTop: 2 }}>
              DUTY LOGS · {logsBackedUp} OF {logs.length} BACKED UP
            </div>
          )}
          {syncCode && (
            <div style={{ fontFamily: mono, fontSize: 9, color: 'var(--cp-dim)', letterSpacing: '0.08em', marginTop: 2 }}>
              SAVED BRIEFINGS · {briefingsBackedUp} OF {briefingSaves.length} BACKED UP
            </div>
          )}
        </div>
        {syncCode && (
          <button
            onClick={runBackup}
            disabled={busy}
            className="cp-btn"
            style={{ padding: '6px 10px', fontSize: 9, flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >{busy ? <><span className="cp-spinner" aria-hidden="true" /><Dots>SYNCING</Dots></>
            : justDone ? <span className="cp-pop" style={{ color: 'var(--cp-green)' }}>✓ DONE</span> : 'SYNC'}</button>
        )}
        <SyncBar active={busy} />
      </div>

      {syncCode ? (
        <div style={{ marginBottom: 18 }}>
          {qrDataUrl && (
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
              <img src={qrDataUrl} alt="Sync code QR" style={{ width: 160, height: 160, borderRadius: 6 }} />
            </div>
          )}
          <button
            onClick={handleCopy}
            className="cp-btn"
            style={{ width: '100%', padding: '8px 10px', marginBottom: 8 }}
          >{copied ? 'COPIED' : 'COPY CODE'}</button>
          <div style={{
            fontFamily: mono, fontSize: 9, color: 'var(--cp-dim)', letterSpacing: '0.06em',
            lineHeight: 1.6,
          }}>
            Code &amp; QR stay visible here any time — e.g. to set up a second device. Only this device can push updates while it owns this code.
          </div>

          <div className="cp-divider" style={{ margin: '16px 0' }} />
          <div className="cp-label" style={{ marginBottom: 6 }}>CVR BOOKMARK</div>
          <button onClick={copyBookmark} className="cp-btn" style={{ width: '100%', padding: '8px 10px', marginBottom: 8 }}>
            {copiedBookmark ? 'COPIED' : 'COPY CVR BOOKMARK'}</button>
          <div style={{ fontFamily: mono, fontSize: 9, color: 'var(--cp-dim)', letterSpacing: '0.06em', lineHeight: 1.6 }}>
            Sends your OFPs and the month's actual flight data from cvr.batikair.com.my. Set up once in Safari: bookmark any page,
            name it "SuperApp OFP", then edit it and paste this as its address. On the CVR site, tap the bookmark. Then in a saved briefing, OFP → From CVR adds both.
          </div>

          <button onClick={copyBackfillBookmark} className="cp-btn" style={{ width: '100%', padding: '8px 10px', margin: '12px 0 8px' }}>
            {copiedBackfill ? 'COPIED' : 'COPY CVR BACKFILL BOOKMARK'}</button>
          <div style={{ fontFamily: mono, fontSize: 9, color: 'var(--cp-dim)', letterSpacing: '0.06em', lineHeight: 1.6 }}>
            Temporary, to run once. Set it up the same way, named "CVR backfill". On the Voyage Reports page it reads every page of your flight list back to
            {' '}{BACKFILL_SINCE.slice(8)}/{BACKFILL_SINCE.slice(5, 7)}/{BACKFILL_SINCE.slice(0, 4)} and sends those flights' OFPs, actual data and duty times (a few minutes). Then Saved Briefings → UPDATE ALL.
          </div>
        </div>
      ) : (
        <div style={{ marginBottom: 18 }}>
          <div style={{
            fontFamily: mono, fontSize: 9, color: 'var(--cp-dim)', letterSpacing: '0.06em',
            lineHeight: 1.6, marginBottom: 10,
          }}>
            Create a cloud sync code to copy your logs and saved briefings to the cloud, then enter it on another device to load them there.
          </div>
          <button
            onClick={runBackup}
            disabled={busy}
            className="cp-btn"
            style={{ width: '100%', padding: '8px 10px' }}
          >{busy ? <Dots>CREATING</Dots> : 'CREATE CLOUD SYNC CODE'}</button>
        </div>
      )}

      <div className="cp-divider" style={{ margin: '16px 0' }} />

      <div style={{
        fontFamily: mono, fontSize: 9, color: 'var(--cp-dim)', letterSpacing: '0.06em', lineHeight: 1.6,
      }}>
        To pull in another device's logs using a code, go to the Duty Log screen and use "Have a code? Enter here to view it."
      </div>

      {error && (
        <div style={{
          fontFamily: mono, fontSize: 9, color: 'var(--cp-red)', letterSpacing: '0.06em',
          lineHeight: 1.6, marginTop: 10,
        }}>{error}</div>
      )}
    </div>
  )
}
