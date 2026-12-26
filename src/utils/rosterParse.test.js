import { describe, it, expect } from 'vitest'
import grid from './__fixtures__/roster-batik-grid.json'
import listA from './__fixtures__/roster-batik-list-a.json'
import listB from './__fixtures__/roster-batik-list-b.json'
import firefly from './__fixtures__/roster-firefly.json'
import { detectRosterFormat, parseRoster } from './rosterParse.js'
import { dayCell, restDay } from './rosterCompare.js'

// Fixtures are the real December 2026 PDFs' text items with names and staff numbers replaced.
const items = rows => rows.map(([str, x, y, w, page]) => ({ str, x, y, w, h: 8, page }))
const duty = (r, date, kind = 'flight') => r.duties.find(d => d.date === date && d.kind === kind)
const fmt = iso => iso.slice(0, 16).replace('T', ' ')

describe('detectRosterFormat', () => {
  it('tells the three layouts apart', () => {
    expect(detectRosterFormat(items(grid))).toBe('batik-grid')
    expect(detectRosterFormat(items(listA))).toBe('batik-list')
    expect(detectRosterFormat(items(firefly))).toBe('firefly')
  })
  it('refuses a PDF it does not know', () => {
    expect(parseRoster([{ str: 'Invoice', x: 0, y: 0, w: 10, h: 8, page: 1 }]).error).toMatch(/not a roster layout/)
  })
})

describe('Batik calendar grid', () => {
  const r = parseRoster(items(grid))
  it('reads the person and the month', () => {
    expect(r.person).toMatchObject({ staffNo: '1001', name: 'TEST PILOT ONE', rank: 'CPT', base: 'KUL' })
    expect(r.period).toEqual({ from: '2026-12-01', to: '2026-12-31' })
  })
  it('has nothing to check and matches the printed totals', () => {
    expect(r.issues).toEqual([])
    expect(r.printed).toMatchObject({ blockMin: 4060, landings: 18, off: 9, standby: 5, flightDays: 12, training: 1 })
  })
  it('turns a two-sector duty into UTC instants', () => {
    const d = duty(r, '2026-12-05')
    expect(d.sectors.map(s => `${s.flt} ${s.from}-${s.to}`)).toEqual(['OD398 KUL-CGK', 'OD399 CGK-KUL'])
    expect(fmt(d.report)).toBe('2026-12-04 21:30') // 05:30 at KUL
    expect(fmt(d.release)).toBe('2026-12-05 04:30') // debrief 12:30 at KUL
    expect(fmt(d.sectors[0].arr)).toBe('2026-12-05 01:00') // CGK is UTC+7
  })
  it('joins a night flight to the arrival printed in the next column', () => {
    const d = duty(r, '2026-12-02')
    expect(d.sectors[0]).toMatchObject({ flt: 'OD215', from: 'KUL', to: 'BOM' })
    const back = duty(r, '2026-12-03')
    expect(back.sectors[0]).toMatchObject({ flt: 'OD216', from: 'BOM', to: 'KUL' })
    expect(fmt(back.release)).toBe('2026-12-03 23:10') // debrief 07:10 next morning at KUL
  })
  it('keeps the long-haul duty with its overnight', () => {
    const d = duty(r, '2026-12-21')
    expect(d.sectors.map(s => `${s.from}-${s.to}`)).toEqual(['KUL-DPS', 'DPS-SYD'])
    expect(fmt(d.sectors[1].arr)).toBe('2026-12-21 19:30') // 06:30 on the 22nd in Sydney
  })
  it('reads RO, AWOL, standby and training as their own kinds', () => {
    expect(r.duties.filter(d => d.kind === 'ro')).toHaveLength(4)
    expect(r.duties.find(d => d.kind === 'awol').date).toBe('2026-12-18')
    expect(duty(r, '2026-12-29', 'standby').code).toBe('SBD1')
    expect(duty(r, '2026-12-01', 'training').code).toBe('CRM')
  })
  it('matches crew by flight and UTC date and finds the deadhead leg', () => {
    const d = duty(r, '2026-12-05')
    expect(d.sectors[0].crew.find(c => c.pic).id).toBe('1001')
    expect(d.sectors[0].crew.length).toBeGreaterThanOrEqual(5)
    const dh = duty(r, '2026-12-11')
    expect(dh.sectors[0].dh).toBe(true)
    expect(dh.sectors[1].dh).toBe(false)
  })
  it('reads the hotels', () => {
    expect(r.hotels.map(h => h.port)).toEqual(['BOM', 'SYD', 'DPS', 'PER'])
    expect(r.hotels[0]).toMatchObject({ name: 'Aurika Mumbai Sky City', from: '2026-12-02', to: '2026-12-03' })
  })
})

describe('Batik calendar grid: a day with a time but no flight number', () => {
  it('is kept as a busy day to check, and does not stop the import', () => {
    const all = items(grid)
    const day = parseRoster(all).duties.find(d => d.kind === 'flight')
    const flts = new Set(day.sectors.map(s => s.flt))
    const first = all.find(i => i.str === day.sectors[0].flt && i.x > 40)
    const cut = all.filter(i => !(flts.has(i.str) && i.page === first.page && Math.abs(i.x + i.w / 2 - first.x - first.w / 2) < 14))
    const r = parseRoster(cut)
    expect(r.duties.find(d => d.date === day.date)).toMatchObject({ kind: 'other', sectors: [] })
    expect(r.issues.some(i => i.raw.startsWith(day.date) && /no flight number/.test(i.reason))).toBe(true)
  })
})

describe('Batik calendar grid: made-up columns', () => {
  // one token per line down each day column, as the calendar prints them
  const grid = columns => {
    const at = (str, col, y) => ({ str, x: 40 + col * 40, y, w: 20, h: 8, page: 1 })
    const out = [at('Personal Crew Schedule Report', 0, 700), at('01/01/2026 - 31/01/2026', 0, 680)]
    for (let i = 0; i < 31; i++) out.push(at(`${String(i + 1).padStart(2, '0')}/01`, i, 500), at('Mon', i, 490))
    columns.forEach((tokens, i) => tokens.forEach((s, n) => out.push(at(s, i, 470 - n * 10))))
    return parseRoster(out)
  }

  it('reads a simulator day as training with its own times', () => {
    const r = grid([['13:45', 'SIM', '15:15', '19:15', '19:45']])
    expect(r.duties[0]).toMatchObject({ kind: 'training', code: 'SIM', report: '2026-01-01T05:45:00Z', release: '2026-01-01T11:45:00Z' })
    expect(r.issues.filter(i => i.level !== 'warn')).toEqual([])
  })

  it('keeps a day with a start time and nothing else as busy, to check', () => {
    expect(grid([['13:45', '19:45']]).duties[0]).toMatchObject({ kind: 'other', sectors: [] })
  })

  it('keeps a flying duty it cannot read as a busy day, never a free one', () => {
    const r = grid([['13:45', 'OD1', '15:00', 'KUL']])
    expect(dayCell(r, '2026-01-01')).toMatchObject({ busy: true, kind: 'other' })
    expect(r.duties[0]).toMatchObject({ code: 'UNREAD', date: '2026-01-01' })
  })

  it('carries a duty to the next day when it lands before midnight and flies again after', () => {
    const r = grid([
      ['20:15', 'OD231', '21:30', 'KUL', 'COK', '23:05', '[M738]', '→'],
      ['↓', 'OD232', '00:05', 'COK', 'KUL', '07:00', '[M738]', '07:15'],
    ])
    expect(r.duties).toHaveLength(1)
    expect(r.duties[0].sectors.map(s => `${s.flt} ${s.from}-${s.to}`)).toEqual(['OD231 KUL-COK', 'OD232 COK-KUL'])
    expect(r.duties[0].release).toBe('2026-01-01T23:15:00Z')
    expect(r.issues.filter(i => i.level !== 'warn')).toEqual([])
  })
})

describe('Batik list', () => {
  const a = parseRoster(items(listA))
  const b = parseRoster(items(listB))
  it('reads both with nothing to check and matching totals', () => {
    expect(a.issues).toEqual([])
    expect(b.issues).toEqual([])
    expect(a.person).toMatchObject({ staffNo: '1002', name: 'TEST PILOT TWO' })
    expect(a.printed).toMatchObject({ blockMin: 4070, landings: 18 })
    expect(b.printed).toMatchObject({ blockMin: 4865, landings: 22 })
  })
  it('puts flights above and below the date row into one duty', () => {
    const d = duty(a, '2026-12-14')
    expect(d.sectors.map(s => s.flt)).toEqual(['OD293', 'OD294'])
    const three = duty(b, '2026-12-08')
    expect(three.sectors.map(s => s.flt)).toEqual(['OD1900', 'OD1703', 'OD1005'])
  })
  it('does not list a day with no duty, and counts a layover as no duty', () => {
    expect(a.duties.find(d => d.date === '2026-12-24')).toBeUndefined()
    expect(a.duties.find(d => d.date === '2026-12-06')).toBeUndefined()
  })
  it('reads a flight that lands after midnight and one in January', () => {
    const d = duty(a, '2026-12-05')
    expect(d.sectors[0]).toMatchObject({ flt: 'OD206', from: 'DEL', to: 'KUL' })
    expect(fmt(d.sectors[0].arr)).toBe('2026-12-05 22:00') // 06:00 next day at KUL
    expect(a.duties.at(-1)).toMatchObject({ date: '2027-01-02', kind: 'flight' })
    expect(a.duties.at(-1).sectors[0].from).toBe('TFU')
  })
  it('keeps each duty its own crew list, also across a page break', () => {
    for (const r of [a, b]) {
      const flying = r.duties.filter(d => d.sectors.length)
      for (const d of flying) expect(d.crew.length, `${d.date} crew`).toBeGreaterThanOrEqual(2)
      expect(flying.every(d => d.crew.filter(c => c.pic).length >= 1)).toBe(true)
    }
    expect(duty(b, '2026-12-08').crew.map(c => c.id)).toHaveLength(3)
  })
  it('marks a * leg as a deadhead', () => {
    const d = duty(b, '2026-12-04')
    expect(d.sectors.map(s => s.dh)).toEqual([false, true])
  })
  it('reads standby, leave and simulator days', () => {
    expect(duty(a, '2026-12-10', 'standby').code).toBe('SBY3')
    expect(fmt(duty(a, '2026-12-10', 'standby').release)).toBe('2026-12-10 19:00') // 03:00 next day at KUL
    expect(duty(a, '2026-12-09', 'leave').code).toBe('LVE')
    expect(duty(a, '2026-12-18', 'training').code).toBe('SIM')
  })
})

describe('Firefly', () => {
  const r = parseRoster(items(firefly))
  it('reads the person, month and printed totals with nothing to check', () => {
    expect(r.person).toMatchObject({ name: 'TEST CREW FOUR', rank: 'ICC', base: 'KUL' })
    expect(r.issues).toEqual([])
    expect(r.printed).toMatchObject({ flightMin: 4985, flightDuties: 19, off: 4, leave: 5, standby: 2 })
  })
  it('reads Z times and local times for each sector', () => {
    const d = duty(r, '2026-12-03')
    expect(d.sectors.map(s => s.flt)).toEqual(['FY2720', 'FY2721', 'MH2614'])
    expect(d.sectors[0]).toMatchObject({ from: 'KUL', to: 'KBR', dep: '2026-12-02T22:45:00Z' })
    expect(d.sectors[0].depLocal).toEqual({ date: '2026-12-03', time: '06:45' })
    expect(d.sectors[2].dh).toBe(true)
    expect(fmt(d.report)).toBe('2026-12-02 21:30')
  })
  it('keeps a night duty in one piece and a duty split over a page break', () => {
    const night = duty(r, '2026-12-12')
    expect(night.sectors.map(s => s.flt)).toEqual(['FY6896', 'FY6897'])
    expect(night.sectors[1].depLocal.date).toBe('2026-12-13')
    expect(duty(r, '2026-12-14').sectors).toHaveLength(4)
  })
  it('reads off, leave and standby days with their whole-day span', () => {
    expect(duty(r, '2026-12-01', 'off').release).toBe('2026-12-01T15:59:00Z')
    expect(r.duties.filter(d => d.kind === 'leave').map(d => d.date)).toEqual(['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-24'])
    expect(duty(r, '2026-12-22', 'standby').code).toMatch(/^STB/)
  })
  it('keeps a positioning flight on its own and a spill-over day in January', () => {
    expect(duty(r, '2026-12-10').sectors.map(s => s.dh)).toEqual([true])
    expect(r.duties.at(-1).date).toBe('2027-01-01')
  })
  it('matches each flight with its crew by position', () => {
    const d = duty(r, '2026-12-26')
    expect(d.crew.map(c => c.rank)).toContain('CAPT')
    expect(d.crew.length).toBe(5)
    expect(duty(r, '2026-12-25', 'off').crew).toEqual([])
  })
})

describe('Firefly: a duty at the edge of a page (made-up names)', () => {
  // [text, x, y, page]: page 1 ends low on the sheet, page 2 starts with the next duty's flight number above its start time
  const page = [
    ['CREW DAILY ROSTER', 228, 757, 1], ['TEST CREW', 428, 757, 1],
    ['1', 46, 90, 1], ['07-Jan-2027', 65, 90, 1],
    ['06-Jan', 222, 88, 1], ['07-Jan', 249, 88, 1], ['(2) TEST PILOT (CAPT)', 471, 88, 1],
    ['OP - (FSS)', 109, 80, 1], ['FY100', 148, 80, 1], ['06-Jan 22:35(Z)', 175, 80, 1], ['23:20(Z)', 220, 80, 1], ['00:25(Z)', 247, 80, 1], ['(3) TEST ONE (FSS)', 471, 80, 1],
    ['(7) TEST FIVE (FSS)', 471, 72, 1], ['SZB-PEN', 147, 72, 1], ['07-Jan', 222, 72, 1], ['07-Jan', 249, 72, 1],
    ['07:20(L)', 220, 64, 1], ['08:25(L)', 247, 64, 1],
    ['(4) TEST TWO (FO)', 471, 50, 1],
    ['https://example.invalid/roster', 36, 28, 1],
    ['07-Jan', 222, 800, 2], ['08-Jan', 249, 800, 2], ['(5) TEST THREE (CAPT)', 471, 800, 2],
    ['FY200', 148, 794, 2], ['07-Jan 22:30(Z)', 175, 794, 2],
    ['23:45(Z)', 220, 791, 2], ['03:15(Z)', 247, 791, 2], ['(6) TEST FOUR (FSS)', 471, 791, 2],
    ['OP - (ICC)', 109, 789, 2], ['KUL-HAK', 146, 785, 2], ['08-Jan 06:30(L)', 176, 785, 2],
    ['(8) TEST SIX (FSS)', 471, 783, 2], ['08-Jan', 222, 783, 2], ['08-Jan', 249, 783, 2],
    ['07:45(L)', 220, 774, 2], ['11:15(L)', 247, 774, 2],
    ['2', 47, 764, 2], ['08-Jan-2027', 65, 764, 2],
  ].map(([str, x, y, p]) => ({ str, x, y, w: 20, h: 8, page: p }))

  it('keeps the two days apart, and a crew list that does not start with the captain', () => {
    const r = parseRoster(page)
    expect(r.duties.map(d => `${d.date} ${d.sectors.map(s => s.flt).join()}`)).toEqual(['2027-01-07 FY100', '2027-01-08 FY200'])
    expect(r.duties.map(d => d.crew.map(c => c.id).join())).toEqual(['2,3,7', '4,5,6,8'])
  })
})

describe('a file that cannot be read at all', () => {
  it('gives a plain message instead of crashing', () => {
    const r = parseRoster(items([['Personal Crew Schedule Report', 0, 700, 20, 1]]))
    expect(r.error).toMatch(/could not be read/)
  })
})

describe('damaged rosters (stress)', () => {
  const files = [['grid', grid], ['list A', listA], ['list B', listB], ['firefly', firefly]]
  // the same "random" damage on every run
  const random = seed => () => (seed = (seed * 48271) % 2147483647) / 2147483647

  it.each(files)('%s: never crashes, whatever is missing from the page', (_, file) => {
    const all = items(file)
    for (let seed = 1; seed <= 150; seed++) {
      const next = random(seed)
      const share = [0.005, 0.03, 0.2][seed % 3]
      const r = parseRoster(all.filter(() => next() > share))
      if (!r.error) expect(r.duties.every(d => d.date && d.report && d.release)).toBe(true)
    }
  })

  it.each(files)('%s: a duty time that goes missing never leaves a flying day looking free', (_, file) => {
    const all = items(file)
    const flying = [...new Set(parseRoster(all).duties.filter(d => d.kind === 'flight').map(d => d.date))]
    const times = all.map((t, i) => (/^\d\d:\d\d/.test(t.str) ? i : -1)).filter(i => i >= 0)
    const freed = []
    for (const i of times) {
      const r = parseRoster(all.filter((_, k) => k !== i))
      if (r.error) continue
      for (const date of flying) if (!dayCell(r, date).busy) freed.push(`${date} without ${all[i].str}`)
    }
    expect(freed).toEqual([])
  }, 30000)
})

describe('Batik list codes', () => {
  // the SBY3 row of the fixture, renamed
  const renamed = code => parseRoster(items(listA.map(row => row[0] === 'SBY3' ? [code, ...row.slice(1)] : row)))
  const day = r => r.duties.find(d => d.date === '2026-12-10')
  it('knows SBK as standby and OBDO as a day off', () => {
    expect(day(renamed('SBK1')).kind).toBe('standby')
    expect(day(renamed('OBDO')).kind).toBe('off')
  })
  it('knows the proficiency checks and LOFT as training', () => {
    for (const code of ['OPC', 'LPC', 'LOFT']) expect(day(renamed(code)).kind).toBe('training')
  })
  it('keeps the printed hours of ground training', () => {
    const d = day(renamed('GTR'))
    expect(d.kind).toBe('training')
    expect([fmt(d.report), fmt(d.release)]).toEqual(['2026-12-10 09:00', '2026-12-10 19:00']) // 17:00-03:00 at KUL
  })
})

// AirAsia prints Batik's calendar report its own way (made-up crew and flights).
describe('AirAsia calendar roster', () => {
  const it0 = (str, x, y, page = 1) => ({ str, x, y, w: 10, h: 8, page })
  const column = (n, tokens) => tokens.map((s, i) => it0(s, 20 + n * 26, 460 - i * 7))
  const items = [
    it0('AIR ASIA', 14, 560), it0('Personal Crew Schedule Report', 290, 560),
    it0('01/01/2027 - 28/01/2027 (All times in Local Station)', 270, 530),
    it0('1000001 TEST, PILOT KUL-CP-AK2Q', 17, 500),
    ...Array.from({ length: 28 }, (_, i) => it0(`${String(i + 1).padStart(2, '0')}/01`, 20 + i * 26, 487)),
    ...Array.from({ length: 28 }, (_, i) => it0('Day', 22 + i * 26, 478)),
    ...column(0, ['07:00', '101', 'A08:00', 'KUL', 'SIN', 'A09:00', '[AK2A]', 'Delay', '00:10', '09:30', 'REST']),
    ...column(1, ['SOFF']),
    ...column(2, ['ROFF']),
    ...column(3, ['SRST']),
    ...column(4, ['KU6C', '21:30', '→']),
    ...column(5, ['↓', '03:00', 'SRST']),
    ...column(6, ['00:05', '102', '00:45', 'KUL', 'SIN', '01:45', '[AK2A]', '02:15', '20:00', '103D', '21:00', 'KUL', 'SIN', '22:00', '23:00']),
  ]
  const r = parseRoster(items)
  const of = date => r.duties.filter(d => d.date === date)

  it('is AirAsia, with AK flight numbers and actual times without their letter', () => {
    expect(r.airline).toBe('AK')
    expect(of('2027-01-01')[0].sectors.map(s => [s.flt, s.depLocal.time, s.arrLocal.time])).toEqual([['AK101', '08:00', '09:00']])
    expect(r.issues).toEqual([])
  })
  it('keeps printed rest days, and reads its own day off and standby codes', () => {
    expect(r.restDates).toEqual(['2027-01-01', '2027-01-04', '2027-01-06'])
    expect([of('2027-01-02')[0].kind, of('2027-01-03')[0].kind, of('2027-01-05')[0].kind]).toEqual(['off', 'ro', 'standby'])
    expect(restDay(r, '2027-01-04')).toEqual({ why: 'rostered' })
  })
  it('reads two duties printed in one column', () => {
    expect(of('2027-01-07').map(d => d.sectors[0].flt)).toEqual(['AK102', 'AK103D'])
  })
})
