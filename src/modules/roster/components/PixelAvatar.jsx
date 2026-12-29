import { useMemo } from 'react'
import { pixelFace, pixelRuns, rankShape } from '../../../utils/pixelAvatar'

// The person's pixel-art head and shoulders, in their rank's uniform and their colour. Fills the parent's box; the parent clips it and draws the ring and tint.
export default function PixelAvatar({ person, color }) {
  const runs = useMemo(() => pixelRuns(pixelFace(person, color)), [person?.rank, person?.staffNo, person?.name, color])
  return (
    <svg viewBox="0 0 16 16" width="100%" height="100%" shapeRendering="crispEdges" aria-hidden="true"
      style={{ display: 'block' }}>
      {runs.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height="1" style={{ fill: r.c }} />)}
    </svg>
  )
}

// The headshot in its rank's shape, ringed in the person's colour, as every screen shows a person.
export function Face({ person, color, size, ring = 2, style, ...rest }) {
  const clipPath = rankShape(person?.rank)
  return (
    <span {...rest} style={{ position: 'relative', display: 'block', flexShrink: 0, width: size, height: size, ...style }}>
      <span style={{ position: 'absolute', inset: 0, background: color, clipPath }} />
      <span style={{ position: 'absolute', inset: ring, background: `color-mix(in srgb, ${color} 22%, var(--cp-bg3))`, clipPath }}><PixelAvatar person={person} color={color} /></span>
    </span>
  )
}
