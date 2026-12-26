import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import useDutyLogStore from './store/dutylogStore'
import LogList from './pages/LogList'
import LogEditor from './pages/LogEditor'
import { generateSyncCode, pushLogs, viewLogs, claimAndRestore } from './services/sync'
import { syncBriefingsNow, syncOneLog } from '../../services/briefingCloud'
import { Dots } from '../../components/SyncStatus'
import Chevron from '../../components/Chevron'
import { SettingsRow, Reveal } from '@brand/SettingsWindow'
import { useTransitionAnim } from '../../useTransitionAnim'
import { syncQueue } from '../../services/syncQueue'
import { useSyncQueue } from '../../services/useSyncQueue'

const NOT_OWNER = 'This device no longer owns this code — ownership was transferred to another device.'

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
  const queue = useSyncQueue()
  const syncingId = queue.running?.startsWith('l:') ? queue.running.slice(2) : null   // the log whose card SYNC is running
  const queuedIds = queue.waiting.filter(k => k.startsWith('l:')).map(k => k.slice(2))
  const syncError = queue.error.log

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

  // A log card's SYNC: only that log goes up. Taps join the app's sync line and go one at a time.
  const handleSyncNow = (logId) => {
    if (!syncCode) return
    syncQueue.enqueue({ key: `l:${logId}`, kind: 'log', run: async () => {
      try {
        await syncOneLog(logId)
      } catch (e) {
        if (e.status !== 403) throw e
        throw Object.assign(new Error(NOT_OWNER), { status: 403 })
      }
    } })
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
          queuedIds={queuedIds}
          onCancelSync={(logId) => syncQueue.cancel(`l:${logId}`)}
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
  const syncCode = useDutyLogStore(s => s.syncCode)
  const markSynced = useDutyLogStore(s => s.markSynced)
  const ensureDeviceId = useDutyLogStore(s => s.ensureDeviceId)

  const [copied, setCopied] = useState('')         // 'code' | 'bookmark', for a moment after a COPY
  const [showQr, setShowQr] = useState(false)
  const [showSetup, setShowSetup] = useState(false)
  // The first backup is a job in the app's sync line, so it never runs beside a row SYNC.
  const queue = useSyncQueue()
  const busy = queue.running === 'all' || queue.waiting.includes('all')
  const [progress, setProgress] = useState(null)   // { done, total } of the briefings being sent
  const [error, setError] = useState('')
  const [qrDataUrl, setQrDataUrl] = useState('')

  useEffect(() => {
    if (!syncCode) { setQrDataUrl(''); return }
    QRCode.toDataURL(syncCode, { margin: 1, width: 180 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''))
  }, [syncCode])

  // Makes the code and backs up everything already on the device; later changes go up from each row's SYNC.
  const create = async () => {
    setError('')
    try {
      const { logs } = useDutyLogStore.getState()
      const code = generateSyncCode()
      await pushLogs(code, logs, ensureDeviceId())
      markSynced(code)
      await syncBriefingsNow((done, total) => setProgress({ done, total }))
    } catch (e) {
      setError(e.message)
    } finally {
      setProgress(null)
    }
  }

  const copy = (what, text) => {
    navigator.clipboard?.writeText(text)
    setCopied(what)
    setTimeout(() => setCopied(''), 1200)
  }

  // The SuperApp OFP bookmark: run on cvr.batikair.com.my, it loads public/cvr-send.js, which sends a
  // flight's XmlOFP to this code's OFP inbox (Briefing → + NEW → From CVR).
  const bookmark = syncCode && `javascript:(()=>{window.__cbCvr={api:'${location.origin}',code:'${syncCode}'};` +
    `const s=document.createElement('script');s.src='${location.origin}/cvr-send.js?'+Date.now();document.body.appendChild(s)})()`

  // The line under Sync code folds in and out, and fades when its message changes.
  const note = error ? { key: 'error', text: <span style={{ color: 'var(--cp-red)' }}>{error}</span> }
    : progress?.total ? { key: 'progress', text: `Backing up briefings · ${progress.done} of ${progress.total}` }
    : syncCode ? null : { key: 'intro', text: 'Back up logs and briefings to the cloud' }
  const lastNote = useRef(note)                    // what the line still says while it folds away
  if (note) lastNote.current = note
  const hint = (
    <Reveal open={!!note}>
      <div key={lastNote.current?.key} style={{ animation: 'cb-fade-in var(--cbs-dur, 260ms) var(--cb-ease) both' }}>{lastNote.current?.text}</div>
    </Reveal>
  )

  return (
    <>
      <SettingsRow label="Sync code" hint={hint}>
        {syncCode ? (
          <button type="button" className="cbs-btn" aria-expanded={showQr} onClick={() => setShowQr(v => !v)}><Chevron open={showQr} />{showQr ? 'Hide' : 'QR code'}</button>
        ) : (
          <button type="button" className="cbs-btn" disabled={busy} onClick={() => syncQueue.enqueue({ key: 'all', kind: 'all', run: create })}>
            {busy ? <Dots>Creating</Dots> : 'Create QR'}
          </button>
        )}
      </SettingsRow>
      <Reveal open={showQr}>
        <SettingsRow full>
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            {qrDataUrl && <img src={qrDataUrl} alt="Sync code QR" style={{ width: 160, height: 160, borderRadius: 4 }} />}
            <div className="cbs-value on" style={{ fontSize: 14, letterSpacing: '0.14em' }}>{syncCode}</div>
            <button type="button" className="cbs-btn" onClick={() => copy('code', syncCode)}>{copied === 'code' ? 'Copied' : 'Copy'}</button>
          </div>
        </SettingsRow>
      </Reveal>
      <Reveal open={!!syncCode}>
        <SettingsRow hint="For Batik Air Malaysia only" label={
          <button type="button" aria-expanded={showSetup} onClick={() => setShowSetup(v => !v)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: 0, background: 'none', border: 0, color: 'inherit', font: 'inherit', letterSpacing: 'inherit', textTransform: 'inherit', cursor: 'pointer' }}>
            <Chevron open={showSetup} />CVR bookmark
          </button>
        }>
          <button type="button" className="cbs-btn" aria-expanded={showSetup} onClick={() => { setShowSetup(true); copy('bookmark', bookmark) }}>
            {copied === 'bookmark' ? 'Copied' : 'Copy'}
          </button>
        </SettingsRow>
        <Reveal open={showSetup}>
          <SettingsRow full>
            <div style={{ width: '100%' }}>
              {/* The text itself, for copying by hand: one tap selects all of it. Never uppercased, it is code. */}
              <div style={{ marginBottom: 10, padding: 10, border: '1px solid var(--cp-border)', borderRadius: 4, fontFamily: 'var(--cb-font-mono)', fontSize: 11, color: 'var(--cp-txt)', wordBreak: 'break-all', userSelect: 'all', WebkitUserSelect: 'all' }}>{bookmark}</div>
              <ol className="cbs-hint" style={{ margin: 0, paddingLeft: 18 }}>
                <li>In Safari, bookmark any page and name it “SuperApp OFP”.</li>
                <li>Edit the bookmark and paste the copied text as its address.</li>
                <li>On the CVR site, tap the bookmark.</li>
              </ol>
            </div>
          </SettingsRow>
        </Reveal>
      </Reveal>
    </>
  )
}
