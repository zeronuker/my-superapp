import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// eLogbook's tab highlight (.cp-bf-ind in oxygen.css): one element that glides under whichever tab has
// aria-selected="true". Put `rowRef` on the (position: relative) row that holds the tabs and render `indicator`
// as its first child. The active tab's own border must be transparent: the highlight draws it.
// First placement is instant; later moves glide, with a small bounce except onto the row's outer tabs: there the bounce
// would carry the highlight past the row (on a phone that made the row scroll sideways for a moment). `underline`: the highlight is a 2px line along the active
// tab's bottom edge (.cp-sub-ind) instead of a box, and it also follows the tab onto a wrapped line. `box`: a box that
// takes the tab's own height and moves in both directions, for tabs laid out on two lines (B737 Performance on a phone).
export function useGlide(active, { underline = false, box = false } = {}) {
  const rowRef = useRef(null)
  const [ind, setInd] = useState(null)
  const [armed, setArmed] = useState(false)

  useLayoutEffect(() => {
    const row = rowRef.current
    if (!row) return // a row that is only shown sometimes
    const measure = () => {
      const el = row.querySelector('[aria-selected="true"]')
      // Every figure comes from on-screen rects and is stored as a PERCENT of the row, so it holds whatever the app's
      // CSS `zoom` is (Text size, and the 0.82 card on a landscape iPad): iPad Safari reports offsetLeft / offsetWidth
      // and rects in different sizes there, which put the highlight off its tab and clipped it on the last one.
      let next = null
      const rr = row.getBoundingClientRect()
      if (el && rr.width && rr.height) {
        const tr = el.getBoundingClientRect(), cs = getComputedStyle(row)
        const [bl, br, bt, bb] = ['Left', 'Right', 'Top', 'Bottom'].map(side => parseFloat(cs[`border${side}Width`]) || 0)
        const w = rr.width - bl - br, h = rr.height - bt - bb // the padding box: what an absolute child's % is of
        const all = [...row.querySelectorAll('[role="tab"]')].map(t => t.getBoundingClientRect())
        const pc = n => Math.round(n * 1e5) / 1e3
        // a strip wider than its box scrolls: add how far, as its own ratio
        next = { left: pc((tr.left - rr.left - bl) / w + (row.scrollLeft / row.clientWidth || 0)), width: pc(tr.width / w),
          top: pc((tr.top - rr.top - bt) / h), height: pc(tr.height / h), bottom: pc((tr.bottom - rr.top - bt) / h),
          edge: all.every(t => t.left >= tr.left - 1) || all.every(t => t.right <= tr.right + 1) }
      }
      setInd(p => (p && next && Object.keys(next).every(k => p[k] === next[k]) ? p : next))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(row)
    row.querySelectorAll('[role="tab"]').forEach(t => ro.observe(t))
    document.fonts?.ready.then(measure)
    document.addEventListener('animationend', measure, true) // a window or tool that flipped or zoomed in
    return () => { ro.disconnect(); document.removeEventListener('animationend', measure, true) }
  }, [active]) // tab or badge width changes are caught by the ResizeObserver

  useEffect(() => { setArmed(true) }, [])

  const cls = underline ? 'cp-sub-ind' : 'cp-bf-ind'
  const indicator = ind && (
    <i className={`${cls}${armed ? ` ${cls}-go` : ''}${ind.edge ? ' is-edge' : ''}`} aria-hidden="true"
      style={{ left: `${ind.left}%`, width: `${ind.width}%`,
        ...(box && { top: `${ind.top}%`, height: `${ind.height}%`, bottom: 'auto' }),
        ...(underline && { top: `calc(${ind.bottom}% - 2px)` }) }} />
  )
  return { rowRef, indicator }
}
