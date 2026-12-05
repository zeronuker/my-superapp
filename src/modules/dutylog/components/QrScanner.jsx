import { useEffect, useRef, useState } from 'react'
import { useScrollLock } from '../../../useScrollLock'
import jsQR from 'jsqr'

const mono = 'var(--cb-font-mono)'

// Full-screen camera overlay — scans QR frames until one decodes, then calls
// onResult and stops. Closeable any time via onClose.
export default function QrScanner({ onResult, onClose, closing = false }) {
  useScrollLock(true)
  // While the exit animation plays the camera is still running; ignore any
  // code it sees in that moment.
  const closingRef = useRef(closing)
  closingRef.current = closing
  const videoRef = useRef(null)
  const canvasRef = useRef(document.createElement('canvas'))
  const streamRef = useRef(null)
  const rafRef = useRef(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    const start = (stream) => {
      if (cancelled) { stream.getTracks().forEach(t => t.stop()); return }
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.play()
        rafRef.current = requestAnimationFrame(tick)
      }
    }

    const messageFor = (err) => {
      switch (err?.name) {
        case 'NotAllowedError':
        case 'PermissionDeniedError':
          return 'Camera permission denied — check your browser/app site settings and allow camera access for this site, then try again.'
        case 'NotFoundError':
        case 'DevicesNotFoundError':
          return 'No camera found on this device.'
        case 'NotReadableError':
        case 'TrackStartError':
          return 'Camera is in use by another app — close it and try again.'
        case 'SecurityError':
          return 'Camera blocked by browser security settings.'
        default:
          return 'Camera unavailable — type the code instead.'
      }
    }

    navigator.mediaDevices?.getUserMedia({ video: { facingMode: { ideal: 'environment' } } })
      .then(start)
      .catch((err) => {
        // Some Android browsers/PWAs reject facingMode constraints (e.g. OverconstrainedError)
        // even when a usable camera exists — retry with no constraints before giving up.
        navigator.mediaDevices?.getUserMedia({ video: true })
          .then(start)
          .catch(() => setError(messageFor(err)))
      })

    function tick() {
      const video = videoRef.current
      const canvas = canvasRef.current
      if (!video || video.readyState !== video.HAVE_ENOUGH_DATA) {
        rafRef.current = requestAnimationFrame(tick)
        return
      }
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      const ctx = canvas.getContext('2d')
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      const frame = ctx.getImageData(0, 0, canvas.width, canvas.height)
      const result = jsQR(frame.data, frame.width, frame.height)
      if (result?.data && !closingRef.current) {
        onResult(result.data)
        return
      }
      rafRef.current = requestAnimationFrame(tick)
    }

    return () => {
      cancelled = true
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      streamRef.current?.getTracks().forEach(t => t.stop())
    }
  }, [onResult])

  return (
    <div className={`cp-backdrop-in${closing ? ' is-closing' : ''}`} style={{
      position: 'fixed', inset: 0, zIndex: 200,
      background: 'rgba(0,0,0,0.85)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: 20,
    }}>
      {error ? (
        <div className={`cp-pop-in${closing ? ' is-closing' : ''}`} style={{ fontFamily: mono, fontSize: 12, color: '#fff', textAlign: 'center', maxWidth: 280 }}>
          {error}
        </div>
      ) : (
        <video ref={videoRef} muted playsInline className={`cp-pop-in${closing ? ' is-closing' : ''}`} style={{
          width: '100%', maxWidth: 360, borderRadius: 4, background: '#000',
        }} />
      )}
      <div style={{ fontFamily: mono, fontSize: 10, color: '#aaa', letterSpacing: '0.08em', marginTop: 16 }}>
        {error ? '' : 'POINT YOUR CAMERA AT THE QR CODE'}
      </div>
      <button onClick={onClose} className="cp-btn" style={{ marginTop: 20, padding: '8px 24px' }}>
        CANCEL
      </button>
    </div>
  )
}
