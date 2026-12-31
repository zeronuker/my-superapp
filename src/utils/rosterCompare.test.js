import { describe, it, expect } from 'vitest'
import grid from './__fixtures__/roster-batik-grid.json'
import listA from './__fixtures__/roster-batik-list-a.json'
import listB from './__fixtures__/roster-batik-list-b.json'
import firefly from './__fixtures__/roster-firefly.json'
import { parseRoster } from './rosterParse.js'
import { dayCell, liveStatus, nextDuty, whereAt, periodDates, routeOf, initialsOf, firstName, shortName, routeShort, colorKind, flightProgress, reportTz, releaseTz, compareCount, narrowColumns, dayView, stays, tripRows, destOf, restDay, sharedOff, linkGroups, nameGroups } from './rosterCompare.js'
import { localToMs, msToLocal, zoneOfIata } from './rosterTime.js'

const items = rows => rows.map(([str, x, y, w, page]) => ({ str, x, y, w, h: 8, page }))
const AR = parseRoster(items(grid))
const NCK = parseRoster(items(listA))
const PWS = parseRoster(items(listB))
const AS = parseRoster(items(firefly))
const day = d => Number(d.slice(8))

describe('dayCell', () => {
  it('shows a flight on its own day and a night duty again on the next', () => {
    expect(dayCell(AR, '2026-12-05')).toMatchObject({ kind: 'flight', busy: true })
    expect(dayCell(AS, '2026-12-12').own).toHaveLength(1)
    // AS's FY6896/6897 duty runs past midnight into 13 Dec
    const next = dayCell(AS, '2026-12-13')
    expect(next.busy).toBe(true)
    expect(next.carry).toHaveLength(1)
    expect(next.own).toHaveLength(0)
  })
  it('treats off, leave and RO as free and AWOL as busy', () => {
    expect(dayCell(AR, '2026-12-07')).toMatchObject({ kind: 'off', busy: false })
    expect(dayCell(AR, '2026-12-15')).toMatchObject({ kind: 'ro', busy: false })
    expect(dayCell(AS, '2026-12-16')).toMatchObject({ kind: 'leave', busy: false })
    expect(dayCell(AR, '2026-12-18')).toMatchObject({ kind: 'awol', busy: true })
  })
  it('has no duty on a day the list roster leaves out', () => {
    expect(dayCell(NCK, '2026-12-25')).toMatchObject({ kind: 'none', busy: false })
    // ...but the morning after a night landing is still busy
    expect(dayCell(NCK, '2026-12-06').busy).toBe(true)
  })
})


describe('liveStatus', () => {
  const at = iso => Date.parse(iso)
  it('is off duty at home before a report time', () => {
    // 21 Dec 12:00 KUL = 04:00Z; AR reports 16:00 KUL for OD171
    const s = liveStatus(AR, at('2026-12-21T04:00:00Z'))
    expect(s.state).toBe('off')
    expect(s.where).toBe('KUL')
    expect(s.next.code).toBe('OD171')
  })
  it('is flying between departure and arrival', () => {
    const s = liveStatus(AR, at('2026-12-05T00:00:00Z'))
    expect(s.state).toBe('flying')
    expect(s.sector.flt).toBe('OD398')
  })
  it('knows where someone is and what comes next', () => {
    expect(whereAt(AR, at('2026-12-21T22:00:00Z'))).toBe('SYD')
    expect(nextDuty(AR, at('2026-12-21T22:00:00Z')).code).toBe('OD172')
  })
  it('is on layover when off duty away from base', () => {
    const s = liveStatus(AR, at('2026-12-21T22:00:00Z'))
    expect(s.state).toBe('layover')
    expect(s.where).toBe('SYD')
  })
  it('stays on leave away from base', () => {
    const sector = { from: 'KUL', to: 'SYD', dep: '2026-12-01T00:00:00Z', arr: '2026-12-01T08:00:00Z' }
    const duty = (date, kind, sectors) => ({ kind, code: kind, date, report: `${date}T00:00:00Z`, release: `${date}T09:00:00Z`, sectors })
    const r = { person: { base: 'KUL' }, period: { from: '2026-12-01', to: '2026-12-02' }, duties: [duty('2026-12-01', 'flight', [sector]), duty('2026-12-02', 'leave', [])] }
    expect(liveStatus(r, at('2026-12-02T12:00:00Z'))).toMatchObject({ state: 'leave', where: 'SYD' })
  })
  it('says out when the roster does not cover the day', () => {
    expect(liveStatus(AR, at('2027-02-01T00:00:00Z')).state).toBe('out')
  })
})

describe('flightProgress', () => {
  const sector = { dep: '2026-12-05T00:00:00Z', arr: '2026-12-05T02:00:00Z' }
  const at = iso => flightProgress(sector, Date.parse(iso))
  it('runs from 0 to 100 over the rostered time, clamped', () => {
    expect(at('2026-12-05T00:00:00Z')).toBe(0)
    expect(at('2026-12-05T01:00:00Z')).toBe(50)
    expect(at('2026-12-05T02:00:00Z')).toBe(100)
    expect(at('2026-12-04T23:00:00Z')).toBe(0)
    expect(at('2026-12-05T03:00:00Z')).toBe(100)
  })
})

describe('local station times', () => {
  const local = (iso, tz) => msToLocal(Date.parse(iso), tz).time
  it('shows Sydney report and release as printed, not in base time', () => {
    const duty = flt => AR.duties.find(d => d.kind === 'flight' && d.code === flt)
    expect(local(duty('OD172').report, reportTz(AR, duty('OD172')))).toBe('06:55')
    expect(local(duty('OD171').release, releaseTz(AR, duty('OD171')))).toBe('06:45')
  })
  it.each([['AR grid', AR], ['NCK list', NCK], ['PWS list', PWS], ['AS firefly', AS]])('match the printed times (%s)', (_, r) => {
    const flights = r.duties.filter(d => d.kind === 'flight')
    expect(flights.length).toBeGreaterThan(0)
    for (const d of flights) {
      expect(local(d.report, reportTz(r, d))).toBe(d.reportLocal)
      for (const s of d.sectors) {
        expect(local(s.dep, zoneOfIata(s.from))).toBe(s.depLocal.time)
        expect(local(s.arr, zoneOfIata(s.to))).toBe(s.arrLocal.time)
      }
    }
  })
})

describe('helpers', () => {
  it('lists the dates of the period and a duty route', () => {
    expect(periodDates(AR)).toHaveLength(31)
    expect(routeOf(AR.duties.find(d => d.date === '2026-12-05'))).toBe('KUL-CGK-KUL')
  })
  it('shortens a route of more than four airports to the first three, in order', () => {
    const fly = (...ports) => routeShort({ sectors: ports.slice(1).map((to, i) => ({ from: ports[i], to })) })
    expect(fly('KUL', 'KBV', 'KUL', 'BKI')).toBe('KUL-KBV-KUL-BKI')
    expect(fly('KUL', 'KBR', 'KUL', 'BKI', 'KUL')).toBe('KUL-KBR-KUL… · 4')
  })
  it('makes initials and short names, skipping bin / binti', () => {
    expect(initialsOf('AMIR RASHID BIN ABDUL RAHMAN')).toBe('AR')
    expect(initialsOf('NAADIFAN BIN CHE KAMARUDDIN')).toBe('NC')
    expect(firstName('ADLINA SHAZWANI BINTI RUSLI')).toBe('Adlina')
  })
  it('keeps the name before bin / binti / a/l, three words at most', () => {
    expect(shortName('AMIR RASHID BIN ABDUL RAHMAN')).toBe('Amir Rashid')
    expect(shortName('RAJESH KUMAR A/L SUBRAMANIAM')).toBe('Rajesh Kumar')
    expect(shortName('TAN WEI MING')).toBe('Tan Wei Ming')
    expect(shortName('NUR AIN SYAFIQAH HUSNA BINTI ZAKI')).toBe('Nur Ain Syafiqah')
    expect(shortName("AL-AMIN D'CRUZ")).toBe("Al-Amin D'Cruz")
    expect(shortName(null)).toBe('?')
  })
})

describe('colorKind', () => {
  it('splits simulator from ground training and leaves other kinds alone', () => {
    expect(colorKind('training', 'SIM1')).toBe('sim')
    expect(colorKind('training', 'CRM')).toBe('training')
    expect(colorKind('other', 'SIMX')).toBe('other')
  })
})

describe('rosterStats', () => {
  it('counts simulator days apart from ground training', async () => {
    const { rosterStats } = await import('./rosterStats.js')
    const training = (date, code) => ({ kind: 'training', code, date, report: `${date}T01:00:00Z`, release: `${date}T09:00:00Z`, sectors: [], crew: [] })
    const s = rosterStats({ person: { base: 'KUL' }, period: { from: '2026-12-01', to: '2026-12-02' }, issues: [], duties: [training('2026-12-01', 'SIM1'), training('2026-12-02', 'CRM')] })
    expect(s.days).toMatchObject({ sim: 1, training: 1 })
  })
  it('matches the printed block time and landings for Amir', async () => {
    const { rosterStats } = await import('./rosterStats.js')
    const s = rosterStats(AR)
    expect(s.blockMin).toBe(AR.printed.blockMin)
    expect(s.sectors).toBe(AR.printed.landings)
    expect(s.flightDuties).toBe(AR.printed.flightDays)
    expect(s.printedMismatch).toEqual([])
  })
  it('counts nights away and the longest duty', async () => {
    const { rosterStats } = await import('./rosterStats.js')
    const s = rosterStats(AR)
    expect(s.nightsAway).toBeGreaterThan(0)
    expect(s.longestMin).toBeGreaterThan(s.dutyMin / s.flightDuties)
  })
})

describe('monthStory', () => {
  it('splits the month into flown and to go', async () => {
    const { monthStory, rosterStats, layovers, layoverCountries } = await import('./rosterStats.js')
    const before = monthStory(AR, Date.parse('2026-11-30T00:00:00Z'))
    const after = monthStory(AR, Date.parse('2027-01-02T00:00:00Z'))
    expect(before.flownMin).toBe(0)
    expect(after.toGoMin).toBe(0)
    expect(before.toGoMin).toBe(after.flownMin)
    expect(after.flownMin).toBe(rosterStats(AR).blockMin)
    expect(before).toMatchObject({ sectors: rosterStats(AR).sectors, sectorsLeft: before.sectors, dutiesLeft: before.duties })
    expect(after).toMatchObject({ sectorsLeft: 0, dutiesLeft: 0, next: null })
    expect(before.next).toMatchObject({ from: expect.any(String), to: expect.any(String), date: expect.any(String), time: expect.any(String) })
    expect(layovers(AR).length).toBeGreaterThan(0)
    expect(layoverCountries(AR).reduce((n, c) => n + c.nights, 0)).toBe(rosterStats(AR).nightsAway)
  })
})

describe('monthBlock', () => {
  it('gives the whole month, flown or not, and nothing for a month without a roster', async () => {
    const { monthBlock, rosterStats } = await import('./rosterStats.js')
    expect(monthBlock(AR, Date.parse('2026-12-15T00:00:00Z'))).toBe(rosterStats(AR).blockMin)
    expect(monthBlock(AR, Date.parse('2027-02-01T00:00:00Z'))).toBeNull()
  })

  it('colours from green through yellow to red at 75 hours', async () => {
    const { blockColor } = await import('./rosterStats.js')
    expect(blockColor(0)).toContain('var(--cp-yellow) 0%, var(--cp-green)')
    expect(blockColor(37.5 * 60)).toContain('var(--cp-yellow) 100%')
    expect(blockColor(90 * 60)).toContain('var(--cp-red) 100%')
  })
})

describe('placesVisited', () => {
  it('lists the airports by country, home first, and agrees with the counts', async () => {
    const { placesVisited, rosterStats } = await import('./rosterStats.js')
    const places = placesVisited(AR)
    const s = rosterStats(AR)
    expect(places[0].home).toBe(true)
    expect(places.filter(p => !p.home).length).toBe(s.countries)
    expect(places.reduce((n, p) => n + p.codes.length, 0)).toBe(s.airports)
  })
})

describe('layovers', () => {
  const leg = (from, to, dep, arr) => ({ from, to, dep, arr })
  const duty = (...sectors) => ({ kind: 'flight', date: sectors[0].dep.slice(0, 10), sectors })
  const roster = duties => ({ person: { base: 'KUL' }, period: { from: '2026-12-01', to: '2026-12-31' }, duties })
  it('counts every night until the flight out, not a turnaround', async () => {
    const { layovers } = await import('./rosterStats.js')
    const out = duty(leg('KUL', 'PER', '2026-12-01T00:00:00Z', '2026-12-01T06:00:00Z'))
    const back = duty(leg('PER', 'KUL', '2026-12-04T02:00:00Z', '2026-12-04T08:00:00Z'))
    expect(layovers(roster([out, back]))).toEqual([{ port: 'PER', nights: 3 }])
    const turn = duty(leg('KUL', 'CGK', '2026-12-05T15:00:00Z', '2026-12-05T17:30:00Z'), leg('CGK', 'KUL', '2026-12-05T18:10:00Z', '2026-12-05T20:00:00Z'))
    expect(layovers(roster([turn]))).toEqual([])
  })
})

describe('visits and work runs', () => {
  const duty = (date, hhmm, ...ports) => ({ kind: 'flight', date, report: `${date}T${hhmm}:00Z`, release: `${date}T23:00:00Z`, crew: [],
    sectors: ports.slice(1).map((to, i) => ({ from: ports[i], to, dep: `${date}T23:00:00Z`, arr: `${date}T23:00:00Z` })) })
  it('counts each airport once, and never home as a country', async () => {
    const { rosterStats } = await import('./rosterStats.js')
    const s = rosterStats({ person: { base: 'KUL' }, period: { from: '2026-12-01', to: '2026-12-05' }, issues: [],
      duties: [duty('2026-12-01', '21:00', 'KUL', 'BKI', 'KUL'), duty('2026-12-03', '02:00', 'KUL', 'CGK', 'KUL'), duty('2026-12-04', '02:00', 'KUL', 'DPS', 'KUL')] })
    expect(s).toMatchObject({ airports: 4, countries: 1 })
    expect(s.longestWorkRun).toBeGreaterThanOrEqual(2)
  })
})

describe('records', () => {
  it('finds the longest leg, the route flown most and the distance, deadheads aside', async () => {
    const { records } = await import('./rosterStats.js')
    const leg = (from, to, block, dh) => ({ from, to, block, dh })
    const roster = sectors => ({ person: { base: 'KUL' }, period: { from: '2026-12-01', to: '2026-12-31' }, duties: [{ kind: 'flight', date: '2026-12-01', sectors }] })
    const r = records(roster([leg('KUL', 'CGK', 120), leg('CGK', 'KUL', 130), leg('KUL', 'SYD', 490), leg('SYD', 'KUL', 600, true)]))
    expect(r.longest).toEqual({ from: 'KUL', to: 'SYD', min: 490 })
    expect(r.top).toEqual({ from: 'KUL', to: 'CGK', sectors: 2 })
    expect(r.km).toBeGreaterThan(8000)
    expect(records(roster([]))).toBeNull()
  })
})

describe('buildIcs', () => {
  it('writes one event per busy duty plus leave days, with folded lines', async () => {
    const { buildIcs } = await import('./rosterIcs.js')
    const ics = buildIcs(AS, '2026-12-21T00:00:00.000Z')
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(ics.trimEnd().endsWith('END:VCALENDAR')).toBe(true)
    const events = ics.match(/BEGIN:VEVENT/g).length
    expect(events).toBe(ics.match(/END:VEVENT/g).length)
    const wanted = AS.duties.filter(d => ['flight', 'standby', 'training', 'leave'].includes(d.kind)).length
    expect(events).toBe(wanted)
    expect(ics.split('\r\n').every(l => l.length <= 75)).toBe(true)
    expect(ics).toMatch(/DTSTART:2026\d{4}T\d{6}Z/)
    expect(ics).toContain('DTSTAMP:20261221T000000Z')
  })
})

describe('widgetInfo', () => {
  it('counts down to the next duty and says what is on now', async () => {
    const { widgetInfo, countdown } = await import('./rosterWidget.js')
    const at = iso => Date.parse(iso)
    expect(widgetInfo(AR, at('2026-12-21T04:00:00Z'))).toMatchObject({ label: 'NEXT DUTY', big: '4H 0M', live: false })
    expect(widgetInfo(AR, at('2026-12-05T00:00:00Z'))).toMatchObject({ label: 'IN FLIGHT', big: 'OD398' })
    expect(countdown(at('2026-12-23T10:00:00Z'), at('2026-12-21T04:00:00Z'))).toBe('2D 6H')
    expect(countdown(at('2026-12-21T04:20:00Z'), at('2026-12-21T04:00:00Z'))).toBe('20M')
  })
})

describe('rosterFtl', () => {
  it('checks every flight duty against the table maximum', async () => {
    const { dutyFtl, previousDuty } = await import('./rosterFtl.js')
    const flights = AR.duties.filter(d => d.kind === 'flight' && d.sectors.some(s => !s.dh))
    expect(flights.length).toBeGreaterThan(5)
    for (const d of flights) {
      const f = dutyFtl(AR, d)
      expect(['ok', 'tight', 'over', 'error']).toContain(f.state)
      if (f.state !== 'error') {
        expect(f.plannedMin).toBeGreaterThan(0)
        expect(f.marginMin).toBe(f.maxMin - f.plannedMin)
      }
    }
    const second = flights[1]
    expect(previousDuty(AR, second).release <= second.report).toBe(true)
    expect(dutyFtl(AR, AR.duties.find(d => d.kind === 'off'))).toBeNull()
  })
  it('treats a cabin rank as cabin crew', async () => {
    const { dutyFtl } = await import('./rosterFtl.js')
    const d = AS.duties.find(x => x.kind === 'flight' && x.sectors.some(s => !s.dh))
    expect(dutyFtl(AS, d).state).not.toBe('error')
    const max = rank => dutyFtl({ ...AS, person: { ...AS.person, rank } }, d).maxMin
    expect(max('ICC')).not.toBe(max('CPT'))
    for (const rank of ['IFS', 'FSS', 'SC', 'CC', 'FA']) expect(max(rank)).toBe(max('ICC'))
  })
})

describe('topRow', () => {
  const d = Array.from({ length: 8 }, (_, i) => `2026-12-0${i + 1}`)
  // a column whose trip runs over these day numbers: every day after the first is joined to the one above
  const trip = (from, to) => new Map(d.slice(from, to).map(date => [date, { up: 'join' }]))
  const top = async (...args) => (await import('./rosterCompare.js')).topRow(d, ...args)
  it('is two days before today, stopping at the first day, null outside the period', async () => {
    expect(await top('2026-12-05')).toBe('2026-12-03')
    expect(await top('2026-12-01')).toBe('2026-12-01')
    expect(await top('2027-01-05')).toBeNull()
  })
  it('moves towards today past a trip it would cut, else back to where the trip starts', async () => {
    expect(await top('2026-12-05', [trip(1, 3)], 0)).toBe('2026-12-04')
    expect(await top('2026-12-05', [trip(2, 6)], 0)).toBe('2026-12-02')
  })
  it('does not go back further than keeps today on screen', async () => {
    expect(await top('2026-12-05', [trip(2, 6)], 0, i => i >= 1)).toBe('2026-12-02')
    expect(await top('2026-12-05', [trip(2, 6)], 0, i => i >= 2)).toBe('2026-12-03')
  })
  it('looks at your own column only', async () => {
    expect(await top('2026-12-05', [trip(1, 3), trip(2, 6)], 0)).toBe('2026-12-04')
    expect(await top('2026-12-05', [trip(2, 6)], -1)).toBe('2026-12-03') // your column not shown
  })
  it('stays two days before today when no row in reach is clear', async () => {
    expect(await top('2026-12-05', [trip(1, 6)], 0, i => i >= 1)).toBe('2026-12-03')
  })
})

describe('reportTz for a duty without flights', () => {
  it('follows the station the roster names, else the base', async () => {
    const { reportTz, reportPort } = await import('./rosterCompare.js')
    const r = { person: { base: 'KUL' } }
    expect(reportTz(r, { sectors: [], label: 'STANDBY - PER' })).toBe('Australia/Perth')
    expect(reportPort({ sectors: [], label: 'STANDBY - PER' })).toBe('PER')
    expect(reportTz(r, { sectors: [], label: null })).toBe('Asia/Kuala_Lumpur')
  })
})

describe('month table columns', () => {
  it('shows at least one other, comfortable columns with the list open, all that fit without it', () => {
    expect(compareCount(340, 3)).toBe(1)
    expect(compareCount(738, 9)).toBe(3)
    expect(compareCount(1082, 9, { full: true })).toBe(9)
    expect(compareCount(928, 3, { full: true })).toBe(3)
    expect(compareCount(600, 9, { full: true })).toBe(5)
    expect(compareCount(800, 0)).toBe(0)
  })
  it('calls columns under 130px narrow', () => {
    expect(narrowColumns(1082, 10)).toBe(true)
    expect(narrowColumns(340, 2)).toBe(false)
  })
})

describe('duties past the last day of the month', () => {
  it('the table runs on to the last printed duty, of anyone shown', async () => {
    const { tableDates } = await import('./rosterCompare.js')
    expect(tableDates([NCK]).at(-1)).toBe('2027-01-02') // the flight home from TFU
    expect(tableDates([AR]).at(-1)).toBe('2026-12-31')
    expect(tableDates([AR, NCK]).at(-1)).toBe('2027-01-02')
    expect(tableDates([AR, NCK])).toHaveLength(33)
  })
  it('a duty that ends after midnight on the last day brings the next day', async () => {
    const { tableDates } = await import('./rosterCompare.js')
    const r = { ...AR, duties: [{ date: '2026-12-31', kind: 'standby', code: 'SBY3', report: '2026-12-31T09:00:00Z', release: '2026-12-31T19:00:00Z', sectors: [] }] }
    expect(tableDates([r]).at(-1)).toBe('2027-01-01')
    expect(dayCell(r, '2027-01-01').carry).toHaveLength(1)
  })
  it('another month is not a spill-over', async () => {
    const { tableDates } = await import('./rosterCompare.js')
    const next = { ...AR, period: { from: '2027-01-01', to: '2027-01-31' }, duties: [{ date: '2027-01-20', kind: 'standby', code: 'SBY1', report: '2027-01-20T00:00:00Z', release: '2027-01-20T08:00:00Z', sectors: [] }] }
    expect(tableDates([AR, next]).at(-1)).toBe('2026-12-31')
  })
  it('the live status still speaks until the flight home is done, then the roster is over', () => {
    expect(liveStatus(NCK, Date.parse('2027-01-01T04:00:00Z'))).toMatchObject({ state: 'layover', where: 'TFU' })
    expect(liveStatus(NCK, Date.parse('2027-01-02T05:00:00Z')).state).toBe('out')
    expect(liveStatus(AR, Date.parse('2027-01-01T04:00:00Z')).state).toBe('out')
  })
})

describe('dayView: a flight belongs to the day it departs', () => {
  const leg = (flt, from, to, depDate, depT, arrDate, arrT) => ({
    flt, from, to, dep: `${depDate}T${depT}:00Z`, arr: `${arrDate}T${arrT}:00Z`,
    depLocal: { date: depDate, time: depT }, arrLocal: { date: arrDate, time: arrT },
  })
  const duty = (date, report, release, ...sectors) => ({ date, kind: 'flight', code: sectors[0].flt, report, release, sectors })
  const r = {
    person: { base: 'KUL' },
    duties: [
      duty('2027-01-16', '2027-01-16T12:20:00Z', '2027-01-16T18:35:00Z', leg('OD672', 'KUL', 'TFU', '2027-01-16', '13:35', '2027-01-17', '02:20')),
      duty('2027-01-18', '2027-01-17T18:25:00Z', '2027-01-18T00:10:00Z', leg('OD673', 'TFU', 'KUL', '2027-01-18', '03:25', '2027-01-18', '07:55')),
      duty('2027-01-20', '2027-01-20T12:15:00Z', '2027-01-20T23:15:00Z',
        leg('OD231', 'KUL', 'COK', '2027-01-20', '13:30', '2027-01-20', '17:35'), { ...leg('OD232', 'COK', 'KUL', '2027-01-21', '00:05', '2027-01-21', '07:00'), dep: '2027-01-20T18:35:00Z' }),
    ],
  }
  const flights = date => dayView(r, date).legs?.map(l => l.sector.flt)

  it('splits a duty over midnight by departure date', () => {
    expect(flights('2027-01-20')).toEqual(['OD231'])
    expect(flights('2027-01-21')).toEqual(['OD232'])
  })
  it('shows a layover away from base, busy, not a second copy of the flight', () => {
    expect(dayView(r, '2027-01-17')).toMatchObject({ kind: 'layover', busy: true, at: 'TFU', landed: '02:20' })
    expect(flights('2027-01-18')).toEqual(['OD673'])
  })
  it('marks a night stop on the day flown in, not a turnaround', () => {
    expect(dayView(r, '2027-01-16').stay).toBe('TFU') // lands past midnight: still this flight's night stop
    expect(dayView(r, '2027-01-20').stay).toBeUndefined() // an hour on the ground at COK
    const night = { ...r, duties: [
      duty('2027-01-01', '2027-01-01T09:00:00Z', '2027-01-01T15:00:00Z', leg('FY1', 'KUL', 'BKI', '2027-01-01', '18:20', '2027-01-01', '22:15')),
      duty('2027-01-02', '2027-01-02T03:00:00Z', '2027-01-02T07:00:00Z', leg('FY2', 'BKI', 'KUL', '2027-01-02', '11:55', '2027-01-02', '14:35')),
    ] }
    night.duties[0].sectors[0].arr = '2027-01-01T14:15:00Z'
    night.duties[1].sectors[0].dep = '2027-01-02T03:55:00Z'
    expect(dayView(night, '2027-01-01').stay).toBe('BKI')
    expect(dayView(night, '2027-01-02').stay).toBeUndefined()
  })
  it('does not call it a layover once home, or with no flight back from there', () => {
    expect(dayView(r, '2027-01-19').kind).toBe('none')
    expect(dayView({ ...r, duties: r.duties.slice(0, 1) }, '2027-01-19').kind).toBe('none')
  })
})

describe('trips: days joined by a night away', () => {
  const zone = p => zoneOfIata(p)
  // times are local, as printed
  const leg = (from, to, dep, arr) => {
    const [depDate, depT] = dep.split(' '), [arrDate, arrT] = arr.split(' ')
    const utc = (date, time, tz) => new Date(localToMs(date, time, tz)).toISOString()
    return { flt: 'OD1', from, to, dep: utc(depDate, depT, zone(from)), arr: utc(arrDate, arrT, zone(to)), depLocal: { date: depDate, time: depT }, arrLocal: { date: arrDate, time: arrT } }
  }
  const duty = (...sectors) => ({ kind: 'flight', code: 'OD1', date: sectors[0].depLocal.date, report: sectors[0].dep, release: sectors.at(-1).arr, sectors })
  const roster = (...duties) => ({ person: { base: 'KUL' }, period: { from: '2026-12-01', to: '2026-12-31' }, duties })
  const rowsOf = (r, breaks) => tripRows(r, periodDates(r).map(d => dayView(r, d)), breaks)

  it('one night: both flying days join, with the city on the line between them', () => {
    const r = roster(duty(leg('KUL', 'PER', '2026-12-27 12:45', '2026-12-27 22:00')), duty(leg('PER', 'KUL', '2026-12-28 13:50', '2026-12-28 20:45')))
    expect(stays(r)).toEqual([{ port: 'PER', from: '2026-12-27', to: '2026-12-28', nights: 1, open: false }])
    expect(Object.fromEntries(rowsOf(r))).toEqual({
      '2026-12-27': { down: 'join', label: { port: 'PER', nights: 1, place: 'seam' } }, '2026-12-28': { up: 'join' },
    })
  })
  it('days away: the city once, in the middle of the empty days', () => {
    const r = roster(duty(leg('KUL', 'PVG', '2026-12-10 20:05', '2026-12-11 02:00')), duty(leg('PVG', 'KUL', '2026-12-13 03:55', '2026-12-13 09:50')))
    const rows = rowsOf(r)
    expect([...rows.keys()].sort()).toEqual(['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'])
    expect(rows.get('2026-12-11')).toEqual({ up: 'join', down: 'join', label: { port: 'PVG', nights: 2, place: 'seam' } })
    expect(rows.get('2026-12-12').label).toBeUndefined()
  })
  it('lands the next morning and leaves again that evening: still one trip', () => {
    const r = roster(duty(leg('KUL', 'SYD', '2026-12-21 21:15', '2026-12-22 08:30')), duty(leg('SYD', 'KUL', '2026-12-22 20:00', '2026-12-23 01:10')))
    expect(rowsOf(r).get('2026-12-21')).toMatchObject({ down: 'join', label: { port: 'SYD', place: 'seam' } })
    expect(rowsOf(r).get('2026-12-23')).toBeUndefined()
  })
  it('a turnaround over midnight, or a stop the same day, is not a trip', () => {
    expect(stays(roster(duty(leg('KUL', 'COK', '2026-12-20 21:30', '2026-12-20 23:05'), leg('COK', 'KUL', '2026-12-21 00:05', '2026-12-21 07:00'))))).toEqual([])
    expect(stays(roster(duty(leg('KUL', 'BKI', '2026-12-20 06:00', '2026-12-20 08:35')), duty(leg('BKI', 'KUL', '2026-12-20 18:00', '2026-12-20 20:35'))))).toEqual([])
  })
  it('two trips back to back stay apart, and a trip through two stations is one', () => {
    const r = roster(
      duty(leg('KUL', 'SYD', '2026-12-01 08:00', '2026-12-01 19:00')), duty(leg('SYD', 'DPS', '2026-12-02 08:00', '2026-12-02 11:00')), duty(leg('DPS', 'KUL', '2026-12-03 08:00', '2026-12-03 11:00')),
      duty(leg('KUL', 'PER', '2026-12-04 08:00', '2026-12-04 13:00')), duty(leg('PER', 'KUL', '2026-12-05 08:00', '2026-12-05 13:00')))
    const rows = rowsOf(r)
    expect(rows.get('2026-12-02')).toEqual({ up: 'join', down: 'join', label: { port: 'DPS', nights: 1, place: 'seam' } })
    expect(rows.get('2026-12-03')).toEqual({ up: 'join' })
    expect(rows.get('2026-12-04').up).toBeUndefined()
  })
  it('is open where the roster or the table ends, and at a month heading', () => {
    const out = duty(leg('KUL', 'BKI', '2026-12-31 18:20', '2026-12-31 22:15'))
    expect(rowsOf(roster(out)).get('2026-12-31')).toEqual({ down: 'open', label: { port: 'BKI', nights: 1, place: 'end' } })
    // a flight home missing in the middle of the month is not a stay
    expect(stays(roster(duty(leg('KUL', 'BKI', '2026-12-10 18:20', '2026-12-10 22:15'))))).toEqual([])
    const r = roster(duty(leg('KUL', 'PER', '2026-12-27 12:45', '2026-12-27 22:00')), duty(leg('PER', 'KUL', '2026-12-28 13:50', '2026-12-28 20:45')))
    const rows = rowsOf(r, new Set(['2026-12-28']))
    expect(rows.get('2026-12-27')).toMatchObject({ down: 'open', label: { place: 'end' } })
    expect(rows.get('2026-12-28')).toEqual({ up: 'open' })
  })
  it.each([['AR grid', AR], ['NCK list', NCK], ['PWS list', PWS], ['AS firefly', AS]])('every layover day of a real roster is inside a trip (%s)', (_, r) => {
    const rows = rowsOf(r)
    for (const d of periodDates(r).filter(x => dayView(r, x).kind === 'layover')) expect(rows.get(d)).toMatchObject({ up: expect.any(String), down: expect.any(String) })
    const labels = [...rows.values()].filter(x => x.label).length
    expect(labels).toBeGreaterThanOrEqual(stays(r).filter(s => s.to <= periodDates(r).at(-1)).length)
  })
  it('names where a duty goes', () => {
    const r = roster()
    expect(destOf(r, duty(leg('KUL', 'DPS', '2026-12-01 08:00', '2026-12-01 11:00'), leg('DPS', 'SYD', '2026-12-01 12:00', '2026-12-01 20:00')))).toBe('SYD')
    expect(destOf(r, duty(leg('KUL', 'CGK', '2026-12-01 08:00', '2026-12-01 11:00'), leg('CGK', 'KUL', '2026-12-01 12:00', '2026-12-01 16:00')))).toBe('CGK')
    expect(destOf(r, { sectors: [] })).toBeUndefined()
  })
})

describe('restDay', () => {
  // base KUL (UTC+8): times below are given local
  const utc = (date, time) => new Date(Date.parse(`${date}T${time}:00+08:00`)).toISOString()
  const duty = (date, from, endDate, to, kind = 'standby') => ({ date, kind, code: 'X', report: utc(date, from), release: utc(endDate, to), sectors: [] })
  const roster = (...duties) => ({ person: { base: 'KUL' }, period: { from: '2027-01-01', to: '2027-01-31' }, duties })
  const late = duty('2027-01-06', '17:00', '2027-01-07', '03:00')

  it('is a day whose night before was worked', () => {
    expect(restDay(roster(late), '2027-01-07')).toEqual({ why: 'standby ended 03:00' })
  })
  it('is a day before a report earlier than 06:00, not one at 06:00', () => {
    expect(restDay(roster(duty('2027-01-11', '05:59', '2027-01-11', '12:00')), '2027-01-10')).toEqual({ why: 'next report 05:59' })
    expect(restDay(roster(duty('2027-01-11', '06:00', '2027-01-11', '12:00')), '2027-01-10')).toBeNull()
  })
  it('is never a day with a report or a printed day off', () => {
    expect(restDay(roster(late), '2027-01-06')).toBeNull()
    expect(restDay(roster(late, { date: '2027-01-07', kind: 'off', sectors: [], report: utc('2027-01-07', '00:00'), release: utc('2027-01-07', '23:59') }), '2027-01-07')).toBeNull()
  })
  it('leaves a day down route as a layover', () => {
    const out = { ...duty('2027-01-06', '17:00', '2027-01-07', '03:00', 'flight'), sectors: [{ from: 'KUL', to: 'TFU', dep: utc('2027-01-06', '18:00'), arr: utc('2027-01-07', '02:45') }] }
    expect(restDay(roster(out), '2027-01-07')).toBeNull()
  })
})

describe('sharedOff', () => {
  const day = kind => ({ kind })
  it('takes day off, annual leave and requested off, in any mix, for any number of people', () => {
    for (const a of ['off', 'leave', 'ro']) for (const b of ['off', 'leave', 'ro']) expect(sharedOff([day(a), day(b)])).toBe(true)
    expect(sharedOff(Array(10).fill(day('off')))).toBe(true)
  })
  it('leaves out rest days, empty days, duties and layovers, even one among many', () => {
    for (const kind of ['none', 'flight', 'standby', 'training', 'layover', 'awol', 'other']) {
      expect(sharedOff([day('off'), day(kind)])).toBe(false)
      expect(sharedOff([day('off'), day(kind), day('off')])).toBe(false)
    }
    expect(sharedOff([{ kind: 'none', rest: { why: 'rostered' } }, day('off')])).toBe(false)
  })
})

describe('linkGroups', () => {
  it('joins each unbroken run of links into one group', () => {
    expect(linkGroups([0], 10)).toEqual([[0, 1]])
    expect(linkGroups([0, 1, 2], 10)).toEqual([[0, 3]])
    expect(linkGroups([1, 5], 10)).toEqual([[1, 2], [5, 6]])
    expect(linkGroups([0, 2, 3], 10)).toEqual([[0, 1], [2, 4]])
    expect(linkGroups([], 10)).toEqual([])
  })
  it('ignores links past the last column in view', () => {
    expect(linkGroups([0, 1, 2, 8], 3)).toEqual([[0, 2]])
    expect(linkGroups([0], 1)).toEqual([])
  })
})

describe('nameGroups', () => {
  const ids = groups => groups.map(g => g.id)
  const before = nameGroups([[0, 1], [3, 4]], [])
  const [first, second] = ids(before)
  const name = (groups, from = before) => ids(nameGroups(groups, from))
  it('gives each new group its own id', () => expect(first).not.toBe(second))
  it('keeps the id while a group grows or shrinks, at either end', () => {
    expect(name([[0, 2], [3, 4]])).toEqual([first, second])
    expect(name([[0, 1], [2, 4]])).toEqual([first, second])
    expect(name([[1, 2], [3, 4]])).toEqual([first, second])
  })
  it('a merge keeps the first id, a split gives the second half a new one', () => {
    expect(name([[0, 4]])).toEqual([first])
    const one = nameGroups([[0, 4]], [])
    const [a, b] = name([[0, 1], [2, 4]], one)
    expect(a).toBe(one[0].id)
    expect(b).not.toBe(a)
  })
  it('never hands out the id of a group that has gone', () => {
    const [id] = name([[6, 7]], nameGroups([], before))
    expect([first, second]).not.toContain(id)
  })
})
