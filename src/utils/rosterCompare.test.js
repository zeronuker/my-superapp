import { describe, it, expect } from 'vitest'
import grid from './__fixtures__/roster-batik-grid.json'
import listA from './__fixtures__/roster-batik-list-a.json'
import listB from './__fixtures__/roster-batik-list-b.json'
import firefly from './__fixtures__/roster-firefly.json'
import { parseRoster } from './rosterParse.js'
import { dayCell, liveStatus, nextDuty, whereAt, periodDates, routeOf, initialsOf, firstName, colorKind, flightProgress, reportTz, releaseTz, compareCount, narrowColumns, dayView } from './rosterCompare.js'
import { msToLocal, zoneOfIata } from './rosterTime.js'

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
  it('makes initials and short names, skipping bin / binti', () => {
    expect(initialsOf('AMIR RASHID BIN ABDUL RAHMAN')).toBe('AR')
    expect(initialsOf('NAADIFAN BIN CHE KAMARUDDIN')).toBe('NC')
    expect(firstName('ADLINA SHAZWANI BINTI RUSLI')).toBe('Adlina')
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
  it('counts nights away and night duties', async () => {
    const { rosterStats } = await import('./rosterStats.js')
    const s = rosterStats(AR)
    expect(s.nightsAway).toBeGreaterThan(0)
    expect(s.nightDuties).toBeGreaterThan(0)
    expect(s.longestMin).toBeGreaterThan(s.dutyMin / s.flightDuties)
  })
})

describe('monthStory', () => {
  it('splits the month into flown and to go, and finds stretches off', async () => {
    const { monthStory, calendarCells, rosterStats, layovers, layoverCountries } = await import('./rosterStats.js')
    const before = monthStory(AR, Date.parse('2026-11-30T00:00:00Z'))
    const after = monthStory(AR, Date.parse('2027-01-02T00:00:00Z'))
    expect(before.flownMin).toBe(0)
    expect(after.toGoMin).toBe(0)
    expect(before.toGoMin).toBe(after.flownMin)
    expect(after.flownMin).toBe(rosterStats(AR).blockMin)
    expect(after.offRuns.flatMap(run => run).every(d => !dayCell(AR, d).busy)).toBe(true)
    expect(layovers(AR).length).toBeGreaterThan(0)
    expect(layoverCountries(AR).reduce((n, c) => n + c.nights, 0)).toBe(rosterStats(AR).nightsAway)
    // 1 Dec 2026 is a Tuesday: one empty cell before it
    expect(calendarCells(['2026-12-01', '2026-12-02'])).toEqual([null, '2026-12-01', '2026-12-02'])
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

describe('visits, early starts and work runs', () => {
  const duty = (date, hhmm, ...ports) => ({ kind: 'flight', date, report: `${date}T${hhmm}:00Z`, release: `${date}T23:00:00Z`, crew: [],
    sectors: ports.slice(1).map((to, i) => ({ from: ports[i], to, dep: `${date}T23:00:00Z`, arr: `${date}T23:00:00Z` })) })
  it('counts each airport once, and never home as a country', async () => {
    const { rosterStats } = await import('./rosterStats.js')
    const s = rosterStats({ person: { base: 'KUL' }, period: { from: '2026-12-01', to: '2026-12-05' }, issues: [],
      duties: [duty('2026-12-01', '21:00', 'KUL', 'BKI', 'KUL'), duty('2026-12-03', '02:00', 'KUL', 'CGK', 'KUL'), duty('2026-12-04', '02:00', 'KUL', 'DPS', 'KUL')] })
    expect(s).toMatchObject({ airports: 4, countries: 1, earlyStarts: 1, nightDuties: 2 }) // 21:00Z is 05:00 in Kuala Lumpur, 02:00Z is 10:00
    expect(s.longestWorkRun).toBeGreaterThanOrEqual(2)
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
  })
})

describe('jumpDate', () => {
  it('is two days before today, stopping at the first day, null outside the period', async () => {
    const { jumpDate } = await import('./rosterCompare.js')
    const d = ['2026-12-01', '2026-12-02', '2026-12-03']
    expect(jumpDate(d, '2026-12-03')).toBe('2026-12-01')
    expect(jumpDate(d, '2026-12-02')).toBe('2026-12-01')
    expect(jumpDate(d, '2026-12-01')).toBe('2026-12-01')
    expect(jumpDate(d, '2027-01-05')).toBeNull()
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
  it('shows one other on a phone, comfortable columns with the list open, all that fit without it', () => {
    expect(compareCount(340, 3, { phone: true })).toBe(1)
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
    expect(dayView(r, '2027-01-16').stay).toBeUndefined() // lands the next day: that day reads LAYOVER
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
