import { useLayoutEffect, useRef } from 'react'
import { firstName } from '../../../utils/rosterCompare'
import { animDurationMs } from '../../../useTransitionAnim'
import { Face } from './PixelAvatar'

const HEIGHT = 58
const button = { height: HEIGHT, padding: 0, background: 'none', border: 'none', color: 'var(--cp-txt)', fontFamily: 'var(--cb-font-mono)', letterSpacing: 0, textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'center' }
const nameOf = p => <span style={{ display: 'block', width: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{firstName(p.person?.name)}</span>
// whose live card is showing: a line under their column
const Line = ({ on, color }) => <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: 2, borderRadius: 1, background: color, opacity: on ? 1 : 0, transition: 'opacity var(--cp-dur) var(--cb-ease), background-color var(--cp-dur) var(--cb-ease)' }} />

// centre and size of every face, in app px from the heading's corner
function spots(box) {
  const r = box.getBoundingClientRect()
  const k = r.width / box.offsetWidth || 1 // app zoom: screen px to app px
  return Object.fromEntries([...box.querySelectorAll('[data-face]')].map(el => {
    const f = el.getBoundingClientRect()
    return [el.dataset.face, [(f.left + f.width / 2 - r.left) / k, (f.top + f.height / 2 - r.top) / k, f.width / k]]
  }))
}

/**
 * A phone's two column headings. Yours: tap = your live card. The other: the person shown, large, then everyone else as small faces;
 * tap the large face = the next person, tap the small ones = the full list. People: { key, person, color }.
 * On a change the large face trades places with the small one.
 */
export default function SwapHead({ me, people, current, live, onMe, onNext, onList }) {
  const boxRef = useRef(null)
  const before = useRef({ current: current?.key, spots: null })
  // where the faces are now, read before React moves them
  if (before.current.current !== current?.key) {
    boxRef.current?.querySelectorAll('[data-face]').forEach(el => el.getAnimations().forEach(a => a.cancel()))
    before.current = { current: current?.key, was: before.current.current, spots: boxRef.current && spots(boxRef.current) }
  }
  useLayoutEffect(() => {
    const { spots: from, was } = before.current
    before.current.spots = null
    const ms = animDurationMs()
    if (!from || !ms) return
    const to = spots(boxRef.current)
    const spring = getComputedStyle(document.documentElement).getPropertyValue('--cb-spring').trim() || 'ease'
    for (const el of boxRef.current.querySelectorAll('[data-face]')) {
      const id = el.dataset.face
      const a = from[id], b = to[id]
      if (!a || a.every((v, i) => Math.abs(v - b[i]) < 0.5)) continue
      const zIndex = id === was || id === current.key ? 3 : 0
      el.animate([{ transform: `translate(${a[0] - b[0]}px, ${a[1] - b[1]}px) scale(${a[2] / b[2]})`, zIndex }, { transform: 'none', zIndex }], { duration: ms * 2.2, easing: spring })
    }
  }, [current?.key])

  const rest = people.filter(p => p.key !== current?.key)
  const rows = [rest.slice(0, 4), rest.slice(4)].filter(r => r.length)
  return (
    <>
      {me && (
        <div style={{ position: 'relative', minWidth: 0 }}>
          <button type="button" onClick={onMe} aria-label={`${me.person?.name}: show live card`} aria-pressed={live === me.key} style={{ ...button, width: '100%', gap: 3, fontSize: 11.5, fontWeight: 700 }}>
            <Face person={me.person} color={me.color} size={30} square />{nameOf(me)}
          </button>
          <Line on={live === me.key} color={me.color} />
        </div>
      )}
      {current && (
        <div ref={boxRef} style={{ position: 'relative', minWidth: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
          <button type="button" onClick={onNext} aria-label={`${current.person?.name}: show live card, then the next person`} style={{ ...button, position: 'relative', zIndex: 1, flex: 1, minWidth: 0, gap: 3, fontSize: 11.5, fontWeight: 500 }}>
            <Face key={current.key} data-face={current.key} person={current.person} color={current.color} size={30} />
            <span key={`${current.key}-name`} className="cp-roster-fade" style={{ display: 'block', width: '100%' }}>{nameOf(current)}</span>
          </button>
          {rows.length > 0 && (
            <button type="button" onClick={onList} aria-label="Show everyone" style={{ ...button, flexShrink: 0, minWidth: 48, alignItems: 'flex-end' }}>
              <span style={{ display: 'block', opacity: 0.72 }}>
                {rows.map((four, r) => (
                  <span key={r} style={{ display: 'flex', marginTop: r ? -3 : 0 }}>
                    {four.map((p, c) => <Face key={p.key} data-face={p.key} person={p.person} color={p.color} size={20} ring={1.5} style={{ marginLeft: c ? -8 : 0, boxShadow: '0 0 0 1.5px var(--cp-bg2)' }} />)}
                  </span>
                ))}
              </span>
            </button>
          )}
          <Line on={live === current.key} color={current.color} />
        </div>
      )}
    </>
  )
}
