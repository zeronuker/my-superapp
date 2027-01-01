import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { motionMs, playInner } from '@brand/motion'
import { pageMs } from '../useTransitionAnim'
import { useCalculatorStore } from '../store/calculatorStore'

// The move is the only entrance: what would bounce in on its own inside the new page starts already arrived.
const finish = a => { if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish() }
const arrived = node => node?.getAnimations?.({ subtree: true }).forEach(a => { if (a.effect?.target !== node) finish(a) })

// True inside a page that is on its way out: what is in it holds still, even if the store changes under it.
const Leaving = createContext(false)

// Cascade steps the first level with more than one block in it, however many wrappers are around it. The marks
// are only there while playInner reads them; panes that stay mounted but hidden are not counted.
const playTab = (box, open) => {
  const shown = n => [...n.children].filter(c => c.style.display !== 'none')
  let parts = shown(box)
  while (parts.length === 1 && shown(parts[0]).length) parts = shown(parts[0])
  parts.forEach(p => p.setAttribute('data-step', ''))
  playInner(box, open)
  parts.forEach(p => p.removeAttribute('data-step'))
}

// A page move (DESIGN.md 7.1): the old page leaves, then the new one enters. `pageKey` says which page `children` is;
// `order` (or the keys themselves, when they are numbers) gives the direction. While the old page leaves, its last
// content is held. `inner` is a tab (in a module or a window) or PREV / NEXT: it follows Animations (style and speed),
// not Page transitions. It can be a function (from, to) where one switch makes both kinds of move. `appear` also animates the first entry; `onSwap(element)` runs as the new page takes over.
// `easeHeight` is for a window that fits its content; not for a scrolling list, where it would move the scroll.
export default function PageSwitch({ pageKey, order, inner = false, easeHeight = false, appear = false, className = '', style, onSwap, children, ...rest }) {
  const pageStyle = useCalculatorStore(s => s.settings.pageStyle)
  const [page, setPage] = useState(() => ({ key: pageKey, children, entering: appear && !!pageMs(), dir: 1 }))
  const frozen = useContext(Leaving)
  const leaving = !frozen && pageKey !== page.key
  const at = k => (order ? order.indexOf(k) : k)
  const dir = leaving ? (at(pageKey) > at(page.key) ? 1 : -1) : page.dir
  const kind = useRef(false) // which kind the latest move is
  if (typeof inner !== 'function') kind.current = inner
  else if (leaving) kind.current = inner(page.key, pageKey)
  const tabMove = kind.current
  const wait = tabMove ? motionMs : pageMs
  const latest = useRef(null)
  const el = useRef(null)
  const swapped = useRef(page.key)
  const quiet = useRef(0) // until when the arrival lasts

  // Keep the shown page's content up to date (state adjusted during render, so nothing lags a frame).
  if (!frozen && !leaving && page.children !== children) setPage({ ...page, children })
  // With the motion off there is nothing to wait for.
  if (leaving && !wait()) setPage({ key: pageKey, children, entering: false, dir })

  useLayoutEffect(() => { latest.current = { key: pageKey, children, entering: true, dir } })
  // One timer per exit: quick taps don't restart it, they just change where it lands.
  useEffect(() => {
    if (!leaving) return undefined
    const t = setTimeout(() => setPage(latest.current), wait())
    return () => clearTimeout(t)
  }, [leaving, wait])
  useLayoutEffect(() => { if (appear) { quiet.current = performance.now() + pageMs(); arrived(el.current) } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Changed their mind while the page was leaving: it comes back in from the side it was leaving to.
  const exit = useRef(null)
  useLayoutEffect(() => {
    const was = exit.current
    exit.current = leaving && !tabMove ? { key: page.key, dir } : null
    if (!leaving && was?.key === page.key) setPage(p => ({ ...p, entering: true, dir: -was.dir }))
  }, [leaving, page.key]) // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (swapped.current === page.key) return
    swapped.current = page.key
    quiet.current = performance.now() + wait() + 100
    arrived(el.current)
    onSwap?.(el.current) // after arrived(), which would finish what this starts
  }, [page.key]) // eslint-disable-line react-hooks/exhaustive-deps
  // Tabs in a window: runs on every start of a move, swap and change of mind (back to the tab that was leaving).
  const played = useRef(`${page.key} false`)
  const tall = useRef(0) // the leaving tab's height
  useLayoutEffect(() => {
    const now = `${page.key} ${leaving}`
    if (played.current === now) return
    played.current = now
    if (!tabMove) return
    // the new tab's height eases in from the old one's, so a window that fits its content doesn't jump
    if (leaving) tall.current = easeHeight ? el.current.offsetHeight : 0
    else if (tall.current && tall.current !== el.current.offsetHeight && motionMs()) {
      el.current.animate?.([{ height: `${tall.current}px`, overflow: 'clip' }, { height: `${el.current.offsetHeight}px`, overflow: 'clip' }],
        { duration: motionMs(), easing: 'ease' })
    }
    playTab(el.current, !leaving)
  }, [page.key, leaving, tabMove, easeHeight])

  const look = `cp-page cp-page-${['slide', 'rise', 'fade'].includes(pageStyle) ? pageStyle : 'slide'}`
  const moving = tabMove ? '' : leaving ? `${look} cp-leaving` : page.entering ? look : ''
  return (
    <div {...rest} ref={el} className={[className, moving].filter(Boolean).join(' ') || undefined}
      style={{ ...style, '--dir': dir, ...(tabMove && leaving && { pointerEvents: 'none' }) }}
      // The class goes once the page has arrived, so no transform lingers. The exit's own end event can land
      // after the swap: it must not cancel the entrance.
      // content that loads during the arrival (a card, a chip) does not play an entrance of its own
      onAnimationStart={e => {
        const t = e.target
        if (performance.now() > quiet.current || t === e.currentTarget || !e.currentTarget.contains(t) || t.classList.contains('cp-page')) return
        t.getAnimations().filter(a => a.animationName === e.animationName).forEach(finish)
      }}
      onAnimationEnd={e => { if (e.target === e.currentTarget && !leaving && !e.animationName.endsWith('-out')) setPage(p => ({ ...p, entering: false })) }}>
      <Leaving.Provider value={frozen || leaving}>{frozen || leaving ? page.children : children}</Leaving.Provider>
    </div>
  )
}
