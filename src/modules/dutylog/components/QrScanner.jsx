import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'

const NO_CAMERA = 'Camera unavailable — type the code instead.'

// The camera view inside the code window: scans frames until one decodes, then calls onResult and stops.
// The camera runs only while this is mounted.
export default function QrScanner({ onResult }) {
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
          return NO_CAMERA
      }
    }

    if (!navigator.mediaDevices) setError(NO_CAMERA) // a plain http page has no camera at all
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
      if (result?.data) {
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

  if (error) return <div role="alert" style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 11, color: 'var(--cp-red)', lineHeight: 1.6, textAlign: 'center', padding: '24px 8px' }}>{error}</div>
  return (
    <>
      <div className="cp-code-view">
        <video ref={videoRef} muted playsInline />
        {['tl', 'tr', 'bl', 'br'].map(c => <span key={c} className={`cp-loader-corner ${c}`} />)}
        <span className="cp-code-scan" />
      </div>
      <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 10, color: 'var(--cp-muted)', letterSpacing: '0.08em', textAlign: 'center', marginTop: 8 }}>POINT YOUR CAMERA AT THE QR CODE</div>
    </>
  )
}
