// The figures worked out from a duty log's sectors, for the totals box under the open sector row. Pure — no React.
//   block  = off block → on block        flight = take-off → landing        burn = fuel off block − fuel on block
// A figure is null when what it needs is missing or does not make sense, and a null is never counted in a total.

const digits = (v) => String(v ?? '').replace(/\D/g, '')

// "0215" or "02:15" → minutes since midnight; null unless it is a full, real time (4 digits, under 24:00).
export function parseTime(v) {
  const d = digits(v)
  if (d.length !== 4) return null
  const h = Number(d.slice(0, 2)), m = Number(d.slice(2))
  return h < 24 && m < 60 ? h * 60 + m : null
}

// Minutes from one time to the next, past midnight included (2350 → 0010 is 20). null if either is missing.
export function minutesBetween(from, to) {
  const a = parseTime(from), b = parseTime(to)
  return a == null || b == null ? null : (b - a + 1440) % 1440
}

// "7,200" or "7200" → 7200; null for empty or anything else.
export function parseKg(v) {
  const s = String(v ?? '').replace(/[,\s]/g, '')
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null
}

// One sector's figures. A burn with more fuel on block than off block is a typo, so it is null.
export function sectorFigures(s) {
  const off = parseKg(s.fuelOff), on = parseKg(s.fuelOn)
  return {
    block: minutesBetween(s.offBlk, s.onBlk),
    flight: minutesBetween(s.takeoff, s.ldg),
    burn: off != null && on != null && off >= on ? off - on : null,
  }
}

// Total block time of a duty: { minutes, counted, total }. Only sectors with a block time are added up and counted;
// minutes is null when none of them has one.
export function dutyBlock(sectors) {
  const blocks = sectors.map(s => sectorFigures(s).block).filter(b => b != null)
  return { minutes: blocks.length ? blocks.reduce((a, b) => a + b, 0) : null, counted: blocks.length, total: sectors.length }
}

export const formatHM = (min) => (min == null ? '—' : `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`)
export const formatKg = (kg) => (kg == null ? '—' : Math.round(kg).toLocaleString('en-US'))
