import { useLayoutEffect, useRef, useState } from 'react'
import { playInner } from '@brand/motion'
import { animDurationMs } from '../useTransitionAnim'

// Animated expand / collapse for inline panels (accordions, dropdown lists).
// Slides the height open and closed with a fade — via a grid row going between
// 0fr and 1fr, which works for content of any (auto) height — and keeps the
// content mounted for the length of the exit. With no animation (duration 0)
// it mounts and unmounts instantly. While closing it keeps showing the last
// content it had when open, so a panel whose data is cleared (a message, a
// prompt) still fades out with its text instead of collapsing empty.
// `horizontal` grows/shrinks the width instead (for a field that sits beside
// a switch in a flex row).
export default function Collapse({ open, children, style, horizontal = false }) {
  const [mounted, setMounted] = useState(open)
  const [expanded, setExpanded] = useState(open)
  const lastOpenChildren = useRef(children)
  const inner = useRef(null)
  const was = useRef(open) // a section already open when its page arrives stays still
  if (open) lastOpenChildren.current = children

  useLayoutEffect(() => {
    if (open) {
      setMounted(true)
      if (!animDurationMs()) { setExpanded(true); return undefined }
      let r2
      // Two frames so the collapsed state paints first and the open transitions.
      const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setExpanded(true)) })
      return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2) }
    }
    setExpanded(false)
    if (!animDurationMs()) { setMounted(false); return undefined }
    const t = setTimeout(() => setMounted(false), animDurationMs())
    return () => clearTimeout(t)
  }, [open])

  // What is inside moves in the Animations style, once the section has made room for it.
  useLayoutEffect(() => {
    if (was.current === expanded) return
    was.current = expanded
    playInner(inner.current, expanded)
  }, [expanded])

  if (!mounted && !open) return null
  return (
    <div className={`cp-collapse${horizontal ? ' cp-collapse-x' : ''}`} data-open={expanded} style={style}>
      <div ref={inner} className="cp-collapse-inner" data-grows="">{open ? children : lastOpenChildren.current}</div>
    </div>
  )
}
