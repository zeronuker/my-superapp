// Pure readers for the CVR reports export (the CSV the Voyage Reports page exports: one row per flight, 134 columns,
// full UTC date and time on every time). No React/DOM. The bookmark (public/cvr-send.js) drops the file in the
// actual-data inbox; the app finds a saved briefing's flight in it by OFP number (the export's OFP REF CODE equals the
// OFP's own number) and keeps the figures it shows on the briefing as `actual`.
//
// actual = { ofpNo, flight, reg, type, flightTypes: ['Training'],
//   offBlock, takeOff, landing, onBlock,          // ISO UTC strings, or null when CVR has no actual time (yet)
//   taxiOutMin, taxiInMin, flightMin, blockMin,
//   pax, zfw, rtow, tow,                          // kg (pax a head count)
//   fuel: { offBlock, onBlock, burn, uplift (litres), extraAboveMbf, tankering, overfill, roundUp, weather, traffic,
//           tech, inTanks, extraBurnNotes: [text] },
//   crew: { pilots: [{ id, name, rank, pos, pf, pm }], cabin: [{ id, name, rank, pos }], others: [{ role, id, name, rank }] } }

/** CSV text -> rows of cells. Quoted cells (with commas, doubled quotes, line breaks), CRLF or LF, and a leading BOM. */
export function parseCsv(text) {
  const rows = []
  let row = [], cell = '', quoted = false
  const s = String(text ?? '').replace(/^﻿/, '')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++ } else quoted = false } else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      row.push(cell); cell = ''
      if (row.some(x => x !== '')) rows.push(row)
      row = []
    } else cell += c
  }
  row.push(cell)
  if (row.some(x => x !== '')) rows.push(row)
  return rows
}

const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const blank = v => v == null || /^\s*(|-|na|n\/a|not available)\s*$/i.test(String(v))
const text = v => (blank(v) ? null : String(v).trim())
const num = v => { if (blank(v)) return null; const n = Number(String(v).replace(/,/g, '')); return Number.isFinite(n) ? n : null }

/** "25-Nov-2026 17:19:00" (UTC) -> "2026-11-25T17:19:00Z", or null. */
export function csvTime(v) {
  const m = /^\s*(\d{1,2})-([A-Za-z]{3})-(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*$/.exec(String(v ?? ''))
  const mon = m ? MON.indexOf(m[2].toLowerCase()) : -1
  if (mon < 0) return null
  const ms = Date.UTC(+m[3], mon, +m[1], +m[4], +m[5], +(m[6] ?? 0))
  return Number.isNaN(ms) ? null : new Date(ms).toISOString().slice(0, 19) + 'Z'
}
const hmMin = v => { const m = /^\s*(\d{1,3}):(\d{2})\s*$/.exec(String(v ?? '')); return m ? +m[1] * 60 + +m[2] : null }

// Column lookup by header name. A name can repeat (REASON, NOTE…): `nth` picks which one. Names are trimmed.
function columns(header) {
  const names = header.map(h => String(h ?? '').trim().toLowerCase())
  return (name, nth = 0) => {
    const key = name.toLowerCase()
    let seen = 0
    for (let i = 0; i < names.length; i++) if (names[i] === key && seen++ === nth) return i
    return -1
  }
}

/** The flights of an export, each as its figures keyed by OFP number: rows without one are skipped. */
export function actualsFromCsv(csv) {
  const rows = parseCsv(csv)
  if (rows.length < 2) return []
  const col = columns(rows[0])
  if (col('OFP REF CODE') < 0 || col('FLIGHT NO') < 0) return []
  return rows.slice(1).map(r => rowToActual(col, r)).filter(a => a.ofpNo)
}

/** The actual figures for one OFP number in an export, or null when it is not there. The export can hold the flight
 *  twice (one row without times, one with): the one with times wins. */
export function findActual(csv, ofpNo) {
  const want = String(ofpNo ?? '').trim()
  if (!want) return null
  const rows = actualsFromCsv(csv).filter(a => a.ofpNo === want)
  return rows.find(a => a.onBlock) ?? rows[0] ?? null
}

function rowToActual(col, r) {
  const get = (name, nth) => { const i = col(name, nth); return i < 0 ? '' : r[i] ?? '' }
  const person = (id, name, rank) => (blank(get(id)) && blank(get(name)) ? null : { id: text(get(id)), name: text(get(name)), rank: text(get(rank)) })
  const pf = text(get('PF 1')), pm = text(get('PM 1'))
  const pilots = [['ID PIC', 'TECH CREW PIC', 'RANK PIC', 'PIC'], ['ID SIC', 'TECH CREW SIC', 'RANK SIC', 'SIC']]
    .map(([a, b, c, pos]) => { const p = person(a, b, c); return p && { ...p, pos, pf: !!pf && p.id === pf, pm: !!pm && p.id === pm } })
    .filter(Boolean)
  const cabin = [1, 2, 3, 4].map(n => { const p = person(`ID P${n}`, `P${n}`, `P${n} Rank`); return p && { ...p, pos: `P${n}` } }).filter(Boolean)
  const others = [['Engineer', null], ['Instructor', null]]
    .map(([role]) => (blank(get(role)) ? null : { role: role.toUpperCase(), id: null, name: text(get(role)), rank: null }))
    .concat(['A1', 'A1/SNY', 'A2/SNY', 'A3/SNY'].map(k => {
      const p = k === 'A1' ? person('ID A1', 'TECH CREW A1', 'RANK A1') : person(`ID ${k}`, k, `${k} Rank`)
      return p && { role: k.replace('/SNY', ''), ...p }
    })).filter(Boolean)
  const notes = [0, 1].map(n => text(get('NOTE', n))).filter(Boolean)
  return {
    ofpNo: text(get('OFP REF CODE')),
    flight: `${get('FLIGHT CODE').trim()}${get('FLIGHT NO').trim()}`,
    reg: text(get('ACFT REG')), type: text(get('ACFT TYPE')),
    // "Revenue||Training|" -> ['Revenue', 'Training']
    flightTypes: String(get('FLIGHT TYPE')).split('|').map(s => s.trim()).filter(Boolean),
    offBlock: csvTime(get('OFF BLOCK')), takeOff: csvTime(get('TAKE OFF')), landing: csvTime(get('LANDING')), onBlock: csvTime(get('ON BLOCK')),
    taxiOutMin: hmMin(get('Taxi Out')), taxiInMin: hmMin(get('Taxi IN')), flightMin: hmMin(get('ACTUAL FLIGHT TIME')), blockMin: hmMin(get('ACTUAL BLOCK TIME')),
    pax: num(get('TOTAL PAX')), zfw: num(get('ACTUAL ZFW')), rtow: num(get('ACTUAL RTOW')), tow: num(get('Actual TOW')),
    fuel: {
      offBlock: num(get('OFF BLOCK FUEL')), onBlock: num(get('ON BLOCK FUEL')), burn: num(get('BURN OFF FUEL')), uplift: num(get('FUEL UPLIFT (LITRES)')),
      extraAboveMbf: num(get('EXTRA ABOVE OFP MBF')),
      tankering: num(get('TANKERING')), overfill: num(get('OVER FILL')), roundUp: num(get('ROUND UP')),
      weather: num(get('WEATHER')), traffic: num(get('TRAFFIC')), tech: num(get('TECH')), inTanks: num(get('FUEL IN TANKS')),
      extraBurnNotes: notes,
    },
    crew: { pilots, cabin, others },
  }
}
