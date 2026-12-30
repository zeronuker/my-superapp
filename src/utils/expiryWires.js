// The lines from the Qualifications year calendar to the cards: pure geometry, in the pixels of the box they are drawn over.
const RADIUS = 6

// An SVG path through the points, its corners rounded.
function rounded(points) {
  let d = `M${points[0]}`
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]]
    const toward = q => {
      const length = Math.hypot(q[0] - b[0], q[1] - b[1])
      const r = Math.min(RADIUS, length / 2)
      return length ? [b[0] + (q[0] - b[0]) * r / length, b[1] + (q[1] - b[1]) * r / length] : b
    }
    d += `L${toward(a)}Q${b} ${toward(c)}`
  }
  return `${d}L${points[points.length - 1]}`
}

/** One path a line. `lines`: the one that turns lowest first, each { x, bottom } of its calendar box, the `lane` x it runs down and
 *  `targets` [{ x, y }] (the block or card edges beside the lane). A box above `calBottom` is in the first of two rows (those lines
 *  come first): its line turns in the gap under it. `step` = the space between lines. */
export function wirePaths(lines, calBottom, step) {
  const upper = lines.filter(m => m.bottom < calBottom - step).length
  return lines.map((m, k) => {
    const up = k < upper
    const level = (up ? m.bottom : calBottom) + 5 + (up ? upper - 1 - k : lines.length - 1 - k) * step
    const { lane } = m
    const targets = [...m.targets].sort((a, b) => a.y - b.y)
    const last = targets[targets.length - 1]
    const main = rounded([[m.x, m.bottom], [m.x, level], [lane, level], [lane, last.y], [last.x, last.y]])
    return main + targets.slice(0, -1).map(t => `M${[lane, t.y]}L${[t.x, t.y]}`).join('')
  })
}
