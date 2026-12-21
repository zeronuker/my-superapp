import { useEffect, useRef, useState } from 'react'
import { thumbBox, scrollForOffset } from '../../../utils/scrollThumb'

// A scroll box with the app's own scrollbar, drawn inside: the device bar is hidden, so desktop, iPad and phone look the same.
// `scrollRef` gets the scrolling element; `insetRef` is an element at the top (a sticky header) the track starts below.
export default function OverlayScroll({ className, style, scrollRef, insetRef, children }) {
  const inner = useRef(null)
  const drag = useRef(null)
  const [geo, setGeo] = useState({ thumb: null, inset: 0, track: 0 })
  const [dragging, setDragging] = useState(false)

  const measure = () => {
    const el = inner.current
    if (!el) return
    const inset = insetRef?.current?.offsetHeight ?? 0
    const track = el.clientHeight - inset - 4
    setGeo({ thumb: thumbBox({ client: el.clientHeight, scrollH: el.scrollHeight, scrollTop: el.scrollTop, track }), inset, track })
  }

  useEffect(() => {
    const el = inner.current
    if (scrollRef) scrollRef.current = el
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    if (insetRef?.current) ro.observe(insetRef.current)
    return () => ro.disconnect()
  }) // eslint-disable-line react-hooks/exhaustive-deps

  const { thumb, inset, track } = geo
  const scrollTo = (offset, size) => {
    const el = inner.current
    el.scrollTop = scrollForOffset({ client: el.clientHeight, scrollH: el.scrollHeight, offset, track, size })
  }
  const onThumbDown = (e) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { y: e.clientY, offset: thumb.offset }
    setDragging(true)
  }
  const onThumbMove = (e) => {
    if (!drag.current) return
    scrollTo(drag.current.offset + (e.clientY - drag.current.y), thumb.size)
  }
  const onThumbUp = () => { drag.current = null; setDragging(false) }
  const onTrackDown = (e) => {
    if (e.target !== e.currentTarget) return
    const el = inner.current
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top
    el.scrollBy({ top: y < thumb.offset ? -el.clientHeight * 0.9 : el.clientHeight * 0.9, behavior: 'smooth' })
  }

  return (
    <div className={className} style={{ ...style, position: 'relative', overflow: 'hidden' }}>
      <div ref={inner} onScroll={measure} className="cp-noscrollbar" style={{ position: 'relative', height: '100%', overflowY: 'auto', overflowX: 'hidden' }}>
        {children}
      </div>
      {thumb && (
        <div onPointerDown={onTrackDown} aria-hidden="true" className="cp-roster-fade" style={{ position: 'absolute', right: 2, top: inset + 2, width: 10, height: track, background: 'color-mix(in srgb, var(--cp-border) 55%, transparent)', borderRadius: 2, touchAction: 'none', zIndex: 6 }}>
          <div onPointerDown={onThumbDown} onPointerMove={onThumbMove} onPointerUp={onThumbUp} onPointerCancel={onThumbUp}
            style={{ position: 'absolute', left: 1, right: 1, top: thumb.offset, height: thumb.size, borderRadius: 2, cursor: 'grab', touchAction: 'none', background: dragging ? 'var(--cp-acc)' : 'var(--cp-border2)', transition: dragging ? 'none' : 'background var(--cp-dur) var(--cb-ease)' }} />
        </div>
      )}
    </div>
  )
}



