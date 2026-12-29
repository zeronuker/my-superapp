// Pixel-art head and shoulders in airline uniforms: the crew rank picks the picture and the outline, the person's colour
// dyes the clothes. A rank we do not know gets one of ten airport ground roles, picked from a seed (staff number, else
// name), so the same person keeps the same one. 16x16 grid, null = see-through. Pure; the palette is artwork, not theme.
const INK = '#15171c' // brand-ok: artwork
const WHITE = '#f4f6fb' // brand-ok: artwork
const MOUTH = '#8a3b3b' // brand-ok: artwork
const GOLD = '#e6c15a' // brand-ok: artwork
const HIVIS = '#e8f27a' // brand-ok: artwork
const ORANGE = '#ff8a1f' // brand-ok: artwork
const GREY = '#9aa4b2' // brand-ok: artwork
const BROWN = '#8a5a2b' // brand-ok: artwork
const SKIN = [['#f1c9a5', '#d9a77f'], ['#e0ac82', '#c58a60'], ['#c68642', '#a96a2c'], ['#a8693a', '#8a5026'], ['#8d5524', '#6f3f15']] // brand-ok: artwork
const HAIR = ['#1b1b1f', '#3b2a20', '#6b4423', '#a0522d'] // brand-ok: artwork

// The head and shoulders every picture starts from, with the gear put on it. `color` is any CSS colour.
function bust(color, [skin, shade], top, dress) {
  const P = color
  const D = `color-mix(in srgb, ${color} 45%, black)` // brand-ok: artwork
  const L = `color-mix(in srgb, ${color} 50%, white)` // brand-ok: artwork
  const g = Array.from({ length: 16 }, () => Array(16).fill(null))
  const r = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y][x] = c }
  const cloth = { P, D, W: WHITE }[top]
  r(1, 13, 14, 15, cloth); r(3, 12, 12, 12, cloth)                  // shoulders
  r(6, 11, 9, 11, shade); r(7, 12, 8, 12, shade)                    // neck
  r(4, 3, 11, 10, skin); g[3][4] = g[3][11] = g[10][4] = g[10][11] = null
  r(3, 6, 3, 7, shade); r(12, 6, 12, 7, shade)                      // ears
  g[7][6] = g[7][9] = INK                                           // eyes
  g[9][7] = g[9][8] = MOUTH

  const k = { g, r, P, D, L, skin, shade }
  k.hair = h => { r(5, 2, 10, 2, h); r(4, 3, 11, 3, h); r(4, 4, 4, 5, h); r(11, 4, 11, 5, h) }
  k.bun = h => { k.hair(h); r(5, 4, 10, 4, h); r(7, 0, 8, 1, h) }
  k.long = h => { k.hair(h); r(5, 4, 10, 4, h); r(3, 3, 3, 10, h); r(12, 3, 12, 10, h); r(4, 4, 4, 9, h); r(11, 4, 11, 9, h); g[4][7] = skin }
  k.glasses = () => { for (const x of [5, 8]) { r(x, 6, x + 2, 6, INK); r(x, 8, x + 2, 8, INK); g[7][x] = g[7][x + 2] = INK } }
  k.hat = c => { r(4, 1, 11, 3, c); r(3, 4, 12, 4, c) }
  k.muffs = c => { r(2, 6, 3, 8, c); r(12, 6, 13, 8, c) }
  k.hivis = () => { r(1, 13, 14, 15, HIVIS); r(7, 13, 8, 15, D); r(1, 15, 14, 15, P) }
  k.scarf = c => { r(6, 11, 9, 12, c); r(7, 13, 8, 13, c); r(8, 14, 9, 14, c) }
  k.wings = () => { r(10, 14, 13, 14, GOLD); r(11, 15, 12, 15, GOLD) }
  k.boom = () => { g[9][3] = g[10][4] = g[10][5] = INK; g[10][6] = GREY }
  dress(k)
  return g
}

const captain = color => bust(color, SKIN[2], 'D', k => {
  k.hair(HAIR[0])
  k.r(4, 1, 11, 2, WHITE); k.r(4, 3, 11, 3, k.D); k.r(3, 4, 12, 4, INK); k.r(7, 2, 8, 3, GOLD) // peaked cap
  k.g[4][5] = k.g[4][10] = GOLD
  k.r(5, 12, 6, 12, WHITE); k.r(9, 12, 10, 12, WHITE); k.r(7, 13, 8, 13, WHITE); k.r(7, 13, 8, 15, k.P); k.g[12][7] = k.g[12][8] = k.P // collar and tie
  k.wings()
})

const firstOfficer = color => bust(color, SKIN[3], 'W', k => {
  k.hair(HAIR[0])
  k.r(5, 1, 10, 1, INK); k.g[2][4] = k.g[2][11] = k.g[3][3] = k.g[3][12] = k.g[4][3] = k.g[4][12] = INK // headset
  k.r(2, 5, 3, 8, k.P); k.r(12, 5, 13, 8, k.P); k.boom()
  k.r(7, 13, 8, 15, k.D)                                             // tie
  for (const x of [2, 11]) { k.r(x, 13, x + 2, 15, INK); k.r(x, 13, x + 2, 13, GOLD) } // epaulettes
})

const seniorCabin = color => bust(color, SKIN[1], 'P', k => {
  k.bun(HAIR[1])
  k.r(5, 0, 10, 1, k.D); k.r(5, 2, 10, 2, GOLD)                      // pillbox hat
  k.scarf(WHITE); k.wings()
})

const cabinCrew = color => bust(color, SKIN[0], 'P', k => {
  k.long(HAIR[2])
  k.r(6, 1, 12, 2, k.D); k.g[1][6] = null; k.r(5, 3, 11, 3, k.D)     // side cap
  k.scarf(WHITE); k.r(4, 14, 5, 14, WHITE)                           // name badge
})

const GROUND = [
  color => bust(color, SKIN[3], 'D', k => { k.hat(GOLD); k.muffs(k.P); k.hivis() }), // engineer
  color => bust(color, SKIN[0], 'D', k => { k.long(HAIR[0]); k.scarf(k.P); k.r(10, 14, 12, 15, WHITE) }), // ground staff
  color => bust(color, SKIN[1], 'W', k => { // operations: clipboard and radio
    k.hair(HAIR[1]); k.glasses(); k.r(7, 13, 8, 15, k.P)
    k.r(11, 9, 12, 13, INK); k.g[7][12] = k.g[8][12] = INK; k.g[10][11] = GREY; k.r(11, 14, 13, 14, k.shade)
    k.r(2, 12, 5, 15, WHITE); k.r(3, 11, 4, 11, GREY); k.r(3, 13, 4, 13, GREY)
  }),
  color => bust(color, SKIN[2], 'D', k => { // marshaller
    k.hat(k.P); k.muffs(INK); k.hivis()
    k.r(1, 5, 2, 10, ORANGE); k.r(13, 5, 14, 10, ORANGE); k.r(1, 11, 2, 11, k.shade); k.r(13, 11, 14, 11, k.shade)
  }),
  color => bust(color, SKIN[4], 'W', k => { // air traffic control
    k.hair(HAIR[0]); k.r(5, 1, 10, 1, INK); k.g[2][4] = k.g[3][3] = k.g[4][3] = k.g[2][11] = k.g[3][12] = INK
    k.r(2, 5, 3, 8, k.P); k.boom(); k.r(7, 13, 8, 15, k.D); k.r(3, 13, 4, 15, k.P); k.r(11, 13, 12, 15, k.P)
  }),
  color => bust(color, SKIN[3], 'P', k => { // baggage handler
    k.hat(k.D); k.r(3, 4, 12, 4, k.P); k.r(1, 13, 14, 13, HIVIS)
    k.r(8, 13, 13, 15, BROWN); k.r(10, 12, 11, 12, INK); k.r(10, 13, 10, 15, GOLD)
  }),
  color => bust(color, SKIN[1], 'P', k => { // refueller: goggles and nozzle
    k.hat(WHITE); k.r(5, 6, 10, 6, GREY); k.g[7][5] = k.g[7][8] = k.g[7][10] = GREY
    k.r(1, 14, 14, 14, HIVIS); k.r(10, 11, 13, 12, GREY); k.r(12, 13, 13, 15, INK); k.g[12][9] = k.shade
  }),
  color => bust(color, SKIN[2], 'D', k => { // security officer
    k.r(4, 1, 11, 2, k.D); k.r(4, 3, 11, 3, INK); k.r(3, 4, 12, 4, INK); k.r(7, 2, 8, 3, GREY)
    k.r(2, 13, 4, 13, GREY); k.r(11, 13, 13, 13, GREY); k.r(10, 14, 11, 14, GOLD); k.g[15][10] = GOLD; k.r(7, 13, 8, 15, INK)
  }),
  color => bust(color, SKIN[0], 'P', k => { // catering
    k.r(5, 0, 10, 0, WHITE); k.r(4, 1, 11, 3, WHITE); k.g[4][4] = k.g[4][11] = HAIR[2]
    k.r(5, 13, 10, 15, WHITE); k.g[12][5] = k.g[12][10] = WHITE
  }),
  color => bust(color, SKIN[4], 'D', k => { // airport firefighter
    k.r(5, 0, 10, 0, k.P); k.r(4, 1, 11, 3, k.P); k.r(3, 3, 3, 9, k.P); k.r(12, 3, 12, 9, k.P); k.r(4, 4, 11, 4, k.L)
    k.r(7, 1, 8, 2, GOLD); k.r(1, 14, 14, 14, HIVIS); k.r(7, 13, 8, 15, INK)
  }),
]

function hash(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}

// Each rank group's outline (a CSS clip-path) and picture; any other or no rank is a circle with a ground role.
const RANKS = [
  [/^(CPT|CAPT)$/i, 'polygon(0 0, 100% 0, 100% 62%, 50% 100%, 0 62%)', captain], // shield
  [/^FO$/i, 'polygon(29% 0, 71% 0, 100% 29%, 100% 71%, 71% 100%, 29% 100%, 0 71%, 0 29%)', firstOfficer], // octagon
  [/^(IFS|ICC|SC)$/i, 'polygon(50% 0, 100% 37%, 84% 100%, 16% 100%, 0 37%)', seniorCabin], // pentagon
  [/^(CC|FA|FSS)$/i, 'inset(0 round 34%)', cabinCrew], // squircle
]
const rankOf = rank => RANKS.find(([re]) => re.test(rank ?? ''))
export const rankShape = rank => rankOf(rank)?.[1] ?? 'circle(50%)'

export function pixelFace(person, color) {
  const draw = rankOf(person?.rank)?.[2] ?? GROUND[hash(String(person?.staffNo || person?.name || '?')) % GROUND.length]
  return draw(color)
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

