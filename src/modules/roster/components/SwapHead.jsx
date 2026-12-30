import { useLayoutEffect, useRef } from 'react'
import { shortName } from '../../../utils/rosterCompare'
import { animDurationMs } from '../../../useTransitionAnim'
import { Face } from './PixelAvatar'
import { WrapName, ColorEdge, cardBack, CardBar } from './ui'

const HEIGHT = 58
const button = { height: HEIGHT, padding: 0, background: 'none', border: 'none', color: 'var(--cp-txt)', fontFamily: 'var(--cb-font-mono)', letterSpacing: 0, textAlign: 'left', cursor: 'pointer', WebkitTapHighlightColor: 'transparent', display: 'flex', flexDirection: 'column', justifyContent: 'center' }
// the name goes under the face when its longest word has no room beside it, and the heading grows
const heading = { ...button, height: 'auto', minHeight: HEIGHT, position: 'relative', zIndex: 1, flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center', alignItems: 'center', justifyContent: 'flex-start', gap: 6, fontSize: 11 }
const cell = { position: 'relative', minWidth: 0, display: 'flex', alignItems: 'center', gap: 6 }
const room = { flex: '1 1 auto', width: 'min-content', minWidth: 0 } // asks for its longest word, then takes what is left
const nameOf = p => <span style={{ display: 'block', ...room, lineHeight: 1.25 }}><WrapName name={shortName(p.person?.name)} /></span>
const SMALL = 20 // a small face
// whose live card is showing: a line under their column
const Line = ({ on, color }) => <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: 2, borderRadius: 1, background: color, opacity: on ? 1 : 0, transition: 'opacity var(--cp-dur) var(--cb-ease), background-color var(--cp-dur) var(--cb-ease)' }} />

// centre and width of every face on the screen
export const spots = box => Object.fromEntries([...box.querySelectorAll('[data-face]')].map(el => {
  const f = el.getBoundingClientRect()
  return [el.dataset.face, [f.left + f.width / 2, f.top + f.height / 2, f.width]]
}))

/**
 * A phone's column headings. Yours: tap = your live card. The other: the person shown, large, then everyone else as small faces;
 * tap the large face = the next person, tap the small ones = the crew menu. People: { key, person, color }; `people` is everyone but `me`.
 * On a change the large face trades places with the small one; a new face fades in, one on its way out (`leaving`, a key) fades out.
 */
export default function SwapHead({ me, people, current, listing, live, leaving, narrow, link, linkPx, gap, onMe, onNext, onList }) {
  const boxRef = useRef(null)
  const ids = `${people.map(p => p.key).join('|')}>${current?.key}`
  const before = useRef({ ids, large: current?.key, spots: null })
  // where the faces are now, also halfway through a swap, read before React moves them
  if (before.current.ids !== ids) before.current = { ids, large: current?.key, was: before.current.large, spots: boxRef.current && spots(boxRef.current) }
  useLayoutEffect(() => {
    const { spots: from, was } = before.current
    before.current.spots = null
    const ms = animDurationMs()
    if (!from || !ms) return
    const faces = [...boxRef.current.querySelectorAll('[data-face]')]
    faces.forEach(el => el.getAnimations().forEach(a => a.cancel()))
    const to = spots(boxRef.current)
    const spring = getComputedStyle(document.documentElement).getPropertyValue('--cb-spring').trim() || 'ease'
    for (const el of faces) {
      const id = el.dataset.face
      const a = from[id], b = to[id]
      if (!a) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: 'ease' }); continue }
      if (a.every((v, i) => Math.abs(v - b[i]) < 0.5)) continue
      const zIndex = id === was || id === current?.key ? 3 : 0
      // in % of the face itself, so the app's zoom does not matter
      const by = i => `${((a[i] - b[i]) / b[2]) * 100}%`
      el.animate([{ transform: `translate(${by(0)}, ${by(1)}) scale(${a[2] / b[2]})`, zIndex }, { transform: 'none', zIndex }], { duration: ms * 2.2, easing: spring })
    }
  }, [ids])

  // slim columns: everything closer together, so 'Shazwani' still fits
  const head = narrow ? { ...heading, gap: 4, fontSize: 10, letterSpacing: '-0.04em' } : heading
  const box = narrow ? { ...cell, gap: 2 } : cell
  const out = key => (key === leaving ? 'cp-roster-fade is-closing' : undefined)
  const rest = people.filter(p => p.key !== current?.key)
  // two columns, so the name keeps its room; the more rows, the more they overlap, to stay inside the heading
  const rows = rest.flatMap((_, i) => (i % 2 ? [] : [rest.slice(i, i + 2)]))
  const step = Math.min(17, (HEIGHT - 4 - SMALL) / Math.max(1, rows.length - 1))
  // in the last heading, whoever's that is
  const everyone = rows.length > 0 && (
    <button type="button" onClick={onList} aria-label="Show everyone" aria-haspopup="menu" aria-expanded={listing} style={{ ...button, flexShrink: 0, minWidth: narrow ? 26 : 34, alignItems: 'flex-end' }}>
      <span style={{ display: 'block', opacity: 0.72 }}>
        {rows.map((row, r) => (
          <span key={r} style={{ display: 'flex', marginTop: r ? step - SMALL : 0 }}>
            {row.map((p, c) => <Face key={p.key} data-face={p.key} className={out(p.key)} person={p.person} color={p.color} size={SMALL} ring={1.5} style={{ marginLeft: c ? (narrow ? -14 : -8) : 0, filter: 'drop-shadow(-1.5px 0 0 var(--cp-bg2))' }} />)}
          </span>
        ))}
      </span>
    </button>
  )
  const half = link ? linkPx / 2 - gap / 2 : 0 // linked: how far the chain reaches into each card
  return (
    <div ref={boxRef} style={{ gridColumn: '2 / -1', display: 'grid', gridTemplateColumns: `repeat(${(me ? 1 : 0) + (current ? 1 : 0)}, minmax(0, 1fr))`, columnGap: 'inherit', minWidth: 0, padding: link ? '4px 0 2px' : '4px 0 0' }}>
      {me && (
        <div style={{ ...box, ...(link && cardBack(me.color)) }}>
          {link ? <CardBar color={me.color} dim={live !== me.key} /> : <ColorEdge top={-2} color={me.color} />}
          <button type="button" onClick={onMe} aria-label={`${me.person?.name}: show live card`} aria-pressed={live === me.key} style={{ ...head, fontWeight: 700, padding: `5px ${link ? half + 2 : narrow ? 3 : 6}px 5px ${narrow ? 7 : 10}px` }}>
            <Face person={me.person} color={me.color} size={30} />{nameOf(me)}
          </button>
          {!current && everyone}
        </div>
      )}
      {current && (
        <div style={{ ...box, ...(link && cardBack(current.color)) }}>
          {!link && <ColorEdge top={-2} color={current.color} />}
          {/* the chain, between the two cards, half on each */}
          {link && <span className="cp-roster-fade" style={{ position: 'absolute', left: -(gap + linkPx) / 2, top: 0, bottom: 0, display: 'flex', alignItems: 'center', zIndex: 3 }}>{link}</span>}
          <button type="button" onClick={onNext} aria-label={`${current.person?.name}: show live card, then the next person`} aria-pressed={live === current.key} className={out(current.key)} style={{ ...head, fontWeight: 500, padding: `5px 0 5px ${link ? half + 4 : narrow ? 7 : 10}px` }}>
            <Face key={current.key} data-face={current.key} person={current.person} color={current.color} size={30} />
            <span key={`${current.key}-name`} className="cp-roster-fade" style={{ display: 'flex', ...room }}>{nameOf(current)}</span>
          </button>
          {everyone}
          {link ? <CardBar color={current.color} dim={live !== current.key} /> : <Line on={live === current.key} color={current.color} />}
        </div>
      )}
    </div>
  )
}
