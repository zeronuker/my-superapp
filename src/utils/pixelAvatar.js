// Unique pixel-art headshot for a person, drawn from a seed (staff number, else name): the same seed always
// gives the same face. 16x16 grid, null = see-through. Pure, so it can be tested; the palette is artwork, not theme.
const SKIN = [['#f1c9a5', '#d9a77f'], ['#e0ac82', '#c58a60'], ['#c68642', '#a96a2c'], ['#a8693a', '#8a5026'], ['#8d5524', '#6f3f15'], ['#5c3a21', '#432714']]
const HAIR = ['#1b1b1f', '#3b2a20', '#6b4423', '#a0522d', '#c9a14a', '#d8d8d8', '#7a3b8f', '#2e6f9e']
const SHIRT = ['#2f6fd0', '#d04a4a', '#2fa36b', '#e0a82e', '#8a5cd0', '#e07a3a', '#3ab0c4', '#c25b9a']
const INK = '#15171c'
const MOUTH = '#8a3b3b'
const CAP = '#1d2b4a'
const GOLD = '#e6c15a'
export const HAIRSTYLES = 7

function hash(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
function rng(seed) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function pixelFace(seed) {
  const r = rng(hash(String(seed ?? '?')))
  const pick = list => list[Math.floor(r() * list.length)]
  const [skin, shade] = pick(SKIN)
  const hair = pick(HAIR)
  const shirt = pick(SHIRT)
  const style = Math.floor(r() * HAIRSTYLES)
  const acc = pick([0, 0, 1, 2])          // none, glasses, pilot cap
  const beard = pick([0, 0, 0, 1, 2])     // none, stubble, beard

  const g = Array.from({ length: 16 }, () => Array(16).fill(null))
  const rect = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y][x] = c }

  rect(1, 13, 14, 15, shirt); rect(3, 12, 12, 12, shirt)            // shoulders
  rect(6, 11, 9, 11, shade); rect(7, 12, 8, 12, shade)              // neck and collar
  rect(4, 3, 11, 10, skin); g[3][4] = g[3][11] = g[10][4] = g[10][11] = null
  rect(3, 6, 3, 7, shade); rect(12, 6, 12, 7, shade)                // ears
  g[7][6] = g[7][9] = INK                                            // eyes
  if (beard === 1) rect(5, 9, 10, 10, shade)
  if (beard === 2) { rect(4, 8, 4, 9, hair); rect(11, 8, 11, 9, hair); rect(5, 9, 10, 10, hair); g[10][4] = g[10][11] = null }
  g[9][7] = g[9][8] = beard === 2 ? INK : MOUTH                      // mouth

  const top = () => { rect(5, 2, 10, 2, hair); rect(4, 3, 11, 3, hair) }
  if (style === 0) { top(); rect(5, 4, 10, 4, hair); rect(4, 4, 4, 5, hair); rect(11, 4, 11, 5, hair) }
  if (style === 1) top()
  if (style === 2) { top(); rect(5, 4, 10, 4, hair); rect(3, 3, 3, 12, hair); rect(12, 3, 12, 12, hair); rect(4, 4, 4, 9, hair); rect(11, 4, 11, 9, hair); g[4][7] = skin }
  if (style === 4) { rect(5, 2, 11, 2, hair); rect(4, 3, 11, 3, hair); rect(4, 4, 7, 4, hair); rect(4, 4, 4, 6, hair); rect(11, 4, 11, 5, hair) }
  if (style === 5) { top(); rect(5, 4, 10, 4, hair); rect(7, 0, 8, 1, hair) }
  if (style === 6) { rect(4, 1, 11, 1, hair); rect(3, 2, 12, 4, hair); rect(3, 5, 3, 6, hair); rect(12, 5, 12, 6, hair) }
  // style 3 is bald

  if (acc === 1) {
    for (const x0 of [5, 8]) { rect(x0, 6, x0 + 2, 6, INK); rect(x0, 8, x0 + 2, 8, INK); g[7][x0] = INK; g[7][x0 + 2] = INK }
    g[7][6] = g[7][9] = INK
  }
  if (acc === 2) { rect(4, 2, 11, 3, CAP); rect(3, 4, 12, 4, CAP); g[3][7] = g[3][8] = GOLD; rect(4, 4, 4, 5, hair); rect(11, 4, 11, 5, hair); g[4][4] = g[4][11] = CAP }
  return g
}

// The eye on a sync code's button: view only. 9 wide, centred in a 9x9 box.
const EYE = ['..XXXXX..', '.XwwwwwX.', 'XwwXXXwwX', '.XwwwwwX.', '..XXXXX..']
export const PIXEL_EYE = [[], [], ...EYE.map(row => [...row].map(ch => (ch === 'X' ? INK : ch === 'w' ? '#ffffff' : null)))] // brand-ok: artwork

/** Same-colour runs per row, so the picture is drawn with few rectangles: [{ x, y, w, c }]. */
export function pixelRuns(grid) {
  const runs = []
  grid.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const c = row[x]
      let w = 1
      while (x + w < row.length && row[x + w] === c) w++
      if (c) runs.push({ x, y, w, c })
      x += w
    }
  })
  return runs
}

// An avatar's outline says the crew rank (a CSS clip-path); any other or no rank is a circle.
const SHAPES = [
  [/^(CPT|CAPT)$/i, 'polygon(0 0, 100% 0, 100% 62%, 50% 100%, 0 62%)'], // captain: shield
  [/^FO$/i, 'polygon(29% 0, 71% 0, 100% 29%, 100% 71%, 71% 100%, 29% 100%, 0 71%, 0 29%)'], // co-pilot: octagon
  [/^(IFS|ICC|SC)$/i, 'polygon(50% 0, 100% 37%, 84% 100%, 16% 100%, 0 37%)'], // senior cabin: pentagon
  [/^(CC|FA|FSS)$/i, 'inset(0 round 34%)'], // cabin crew: squircle
]
export const rankShape = rank => SHAPES.find(([re]) => re.test(rank ?? ''))?.[1] ?? 'circle(50%)'
