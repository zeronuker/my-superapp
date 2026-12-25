import { useEffect, useState } from 'react'
import TabLoading from '../../../components/TabLoading'
import { filePictures } from '../services/qualFile'

// The file as picture addresses, the first `max` pages. `file` = { type, data }; null while it is still being fetched.
function usePictures(file, max) {
  const [pages, setPages] = useState([])
  const [state, setState] = useState('busy') // busy | done | error
  useEffect(() => {
    setPages([]); setState('busy')
    if (!file) return undefined
    let gone = false
    const urls = []
    ;(async () => {
      try {
        for await (const picture of filePictures(file)) {
          if (gone) return
          urls.push(URL.createObjectURL(picture))
          setPages([...urls])
          if (urls.length === max) break
        }
        if (!gone) setState('done')
      } catch (_) { if (!gone) setState('error') }
    })()
    return () => { gone = true; urls.forEach(u => URL.revokeObjectURL(u)) }
  }, [file, max])
  return { pages, state }
}

const FAILED = 'This file could not be opened.'

/** The file attached to a qualification, page under page. Pinch to zoom, like any page. */
export default function FileViewer({ file, name }) {
  const { pages, state } = usePictures(file, Infinity)
  return (
    <div>
      {pages.map((src, i) => <img key={src} src={src} alt={`${name}, page ${i + 1}`} className="cp-roster-fade" style={{ display: 'block', width: '100%', marginBottom: 10, borderRadius: 4, border: '1px solid var(--cp-border)', boxSizing: 'border-box' }} />)}
      {state === 'busy' && <TabLoading compact />}
      {state === 'error' && <div role="alert" className="cp-roster-fade" style={{ fontSize: 12, color: 'var(--cp-red)' }}>{FAILED}</div>}
    </div>
  )
}

/** Its first page, small; a tap opens the whole file. */
export function FileThumb({ file, onOpen }) {
  const { pages: [src], state } = usePictures(file, 1)
  return (
    <button type="button" onClick={onOpen} disabled={!src} aria-label="Open the attached file" title="Open file" style={{ width: 96, height: 112, padding: 4, boxSizing: 'border-box', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', border: '1px solid var(--cb-line-2)', borderRadius: 4, background: 'var(--cp-bg3)', cursor: src ? 'pointer' : 'default' }}>
      {src && <img key={src} src={src} alt="" className="cp-roster-fade" style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 2 }} />}
      {!src && state === 'busy' && <span className="cp-spinner" style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid var(--cp-border)', borderTopColor: 'var(--cp-acc)', animation: 'cb-spin calc(var(--cp-dur) * 3) linear infinite' }} />}
      {state === 'error' && <span role="alert" style={{ fontFamily: 'var(--cb-font-body)', fontSize: 10, color: 'var(--cp-red)' }}>{FAILED}</span>}
    </button>
  )
}
