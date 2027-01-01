import { useState, useLayoutEffect } from 'react'

// Speed presets (ms) behind --cp-dur (Animations) and --cp-page-dur (Page transitions), both set in App.jsx.
export const ANIM_SPEED_MS = { normal: 260, slow: 600, slower: 1100 }

// Current transition duration in ms, or 0 when animations are off / the device
// asks for reduced motion — callers skip their exit animation then.
export function animDurationMs() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 0
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cp-dur')) || 0
}

// How long one half of a page move takes: the live --cp-page-dur (0 when Page transitions are off).
export function pageMs() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 0
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cp-page-dur'))
  return Number.isNaN(v) ? 260 : v
}

// Keeps something mounted for one exit animation. Returns { mounted, closing }:
// render while `mounted`, add an "is-closing" class while `closing`. With no
// animation (duration 0) it unmounts immediately.
export function usePresence(show) {
  const [mounted, setMounted] = useState(show)
  const [closing, setClosing] = useState(false)
  useLayoutEffect(() => {
    if (show) {
      setMounted(true)
      setClosing(false)
      return undefined
    }
    if (!mounted) return undefined
    const ms = animDurationMs()
    if (!ms) {
      setMounted(false)
      setClosing(false)
      return undefined
    }
    setClosing(true)
    const t = setTimeout(() => {
      setMounted(false)
      setClosing(false)
    }, ms)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show])
  return { mounted: mounted || show, closing }
}
