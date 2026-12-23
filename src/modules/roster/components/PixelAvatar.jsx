import { useMemo } from 'react'
import { pixelFace, pixelRuns } from '../../../utils/pixelAvatar'

// The person's pixel-art headshot, clipped to a circle (`square`: to 3px corners, the master). Fills the parent's box; the parent draws the ring and tint.
export default function PixelAvatar({ person, square }) {
  const runs = useMemo(() => pixelRuns(pixelFace(person?.staffNo || person?.name)), [person?.staffNo, person?.name])
  return (
    <svg viewBox="0 0 16 16" width="100%" height="100%" shapeRendering="crispEdges" aria-hidden="true"
      style={{ display: 'block', borderRadius: square ? 2 : '50%' }}>
      {runs.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height="1" fill={r.c} />)}
    </svg>
  )
}
