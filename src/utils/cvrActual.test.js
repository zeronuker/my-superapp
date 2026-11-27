import { describe, it, expect } from 'vitest'
import { parseCsv, csvTime, actualsFromCsv, findActual } from './cvrActual'

// The real export's column names (134), with made-up crew. Built row by row so a test can change one cell.
const HEADER = ['No', 'Flight Date', 'UTC Day', ' ACFT REG', 'ACFT TYPE', 'FLIGHT CODE', 'FLIGHT NO', 'FLIGHT TYPE', 'PF 1', 'PM 1', 'PF 2', 'PM 2', 'FROM', 'TO', 'STD UTC', 'STA UTC', 'SCHEDULED BLOCK TIME', 'OFF BLOCK', 'TAKE OFF', 'LANDING', 'ON BLOCK', 'MIN DELAY STA', 'DELAY STA CODE 1', 'REASON', 'DELAY STA CODE 2', 'REASON', 'ACTUAL FLIGHT TIME', 'ACTUAL BLOCK TIME', 'SEAT', 'TOTAL PAX', 'LOAD FACTOR', 'ACTUAL ZFW', 'ACTUAL RTOW', 'OFP REF CODE', 'SITA CHECK', 'FUEL UPLIFT (LITRES)', 'OFP MBF', 'OFF BLOCK FUEL', 'EXTRA ABOVE OFP MBF', 'EXTRA ABOVE OFP MBF 2', 'WEATHER', 'TRAFFIC', 'TECH', 'TANKERING', 'ROUND UP', 'OVER FILL', 'FUEL IN TANKS', 'ON BLOCK FUEL', 'OFP BURN OFF +TAXI', 'BURN OFF FUEL', 'DIFF (BURN OFF FUEL) - (OFP TRIP)', 'EXTRA BURN OFF FUEL CODE', 'NOTE', 'EXTRA BURN OFF FUEL CODE', 'NOTE', 'Remarks', 'Extra Fuel', 'Sector', 'Taxi Out', 'Taxi IN', 'Actual TOW', 'Block Hours In Decimal', 'Flight Hours In Decimal', 'STATUS', ' STS DLA', 'STS DLA1', 'STS DLA2', 'SCHEDULE BLOCK', 'SCHEDULE BLOCK DECIMAL', 'UTC OFFBLOCK', 'UTC ONBLOCK', ' SORT', 'Engineer', 'Instructor', 'ID PIC', 'TECH CREW PIC', 'RANK PIC', 'ID SIC', 'TECH CREW SIC', 'RANK SIC', 'ID A1', 'TECH CREW A1', 'RANK A1', 'ID P1', 'P1', 'P1 Rank', 'ID P2', 'P2', 'P2 Rank', 'ID P3', 'P3', 'P3 Rank', 'ID P4', 'P4', 'P4 Rank', 'ID P1L', 'P1L', 'P1L Rank', 'ID P2L', 'P2L', 'P2L Rank', 'ID P3L', 'P3L', 'P3L Rank', 'ID P4L', 'P4L', 'P4L Rank', 'ID P1R', 'P1R', 'P1R Rank', 'ID P2R', 'P2R', 'P2R Rank', 'ID P3R', 'P3R', 'P3R Rank', 'ID P4R', 'P4R', 'P4R Rank', 'ID A1/SNY', 'A1/SNY', 'A1/SNY Rank', 'ID A2/SNY', 'A2/SNY', 'A2/SNY Rank', 'ID A3/SNY', 'A3/SNY', 'A3/SNY Rank', 'ReportToCodes_1', 'ReportToCodesComment_1', 'ReportToCodes_2', 'ReportToCodesComment_2', 'ReportToCodes_3', 'ReportToCodesComment_3']

// A normal flight (OD820 KUL-ICN); `over` replaces cells by [header, nth] -> value, e.g. { 'NOTE#1': 'LOW LEVEL' }.
const BASE = {
  'ACFT REG': '9M-LRD', 'ACFT TYPE': 'M7M8', 'FLIGHT CODE': 'OD', 'FLIGHT NO': '820', 'FLIGHT TYPE': 'Revenue|||', 'PF 1': '5218', 'PM 1': '7218',
  'STD UTC': '25-Nov-2026 17:00:00', 'STA UTC': '25-Nov-2026 23:50:00',
  'OFF BLOCK': '25-Nov-2026 17:19:00', 'TAKE OFF': '25-Nov-2026 17:41:00', 'LANDING': '25-Nov-2026 23:38:00', 'ON BLOCK': '25-Nov-2026 23:47:00',
  'ACTUAL FLIGHT TIME': '05:57', 'ACTUAL BLOCK TIME': '06:28', 'SEAT': 'Not Available', 'TOTAL PAX': '162', 'LOAD FACTOR': 'Not Available',
  'ACTUAL ZFW': '59702', 'ACTUAL RTOW': '82190', 'OFP REF CODE': '198537', 'FUEL UPLIFT (LITRES)': '18898', 'OFF BLOCK FUEL': '19110',
  'EXTRA ABOVE OFP MBF': '1533', 'WEATHER': '0', 'TRAFFIC': '0', 'TECH': '0', 'TANKERING': '1477', 'ROUND UP': '0', 'OVER FILL': '56', 'FUEL IN TANKS': '0',
  'ON BLOCK FUEL': '4950', 'BURN OFF FUEL': '14160', 'EXTRA BURN OFF FUEL CODE': '0', 'NOTE': '-', 'Remarks': 'NA', 'Taxi Out': '00:22', 'Taxi IN': '00:09', 'Actual TOW': '78812',
  'ID PIC': '5218', 'TECH CREW PIC': 'AMIR TEST', 'RANK PIC': 'CPT', 'ID SIC': '7218', 'TECH CREW SIC': 'WONG TEST', 'RANK SIC': 'FO',
  'ID P1': '10765', 'P1': 'AIDA TEST', 'P1 Rank': 'ICC', 'ID P2': '12981', 'P2': 'KAVITHA TEST', 'P2 Rank': 'CC', 'ID P3': '14306', 'P3': 'FELIX TEST', 'P3 Rank': 'CC', 'ID P4': '14889', 'P4': 'NORA TEST', 'P4 Rank': 'CC',
}
function csv(...flights) {
  const line = (over = {}) => {
    const seen = {}
    return HEADER.map(h => {
      const n = (seen[h.trim()] = (seen[h.trim()] ?? -1) + 1)
      const k = h.trim()
      const v = over[`${k}#${n}`] ?? over[k] ?? BASE[`${k}#${n}`] ?? (n === 0 ? BASE[k] : undefined) ?? ''
      return /[",\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v
    }).join(',')
  }
  return [HEADER.join(','), ...flights.map(line)].join('\n')
}

describe('parseCsv', () => {
  it('reads plain rows, quoted cells with commas / doubled quotes / line breaks, CRLF and a BOM', () => {
    expect(parseCsv('﻿a,b,c\r\n1,"x, y","say ""hi"""\r\n2,"two\nlines",\r\n')).toEqual([['a', 'b', 'c'], ['1', 'x, y', 'say "hi"'], ['2', 'two\nlines', '']])
  })
  it('skips empty lines and copes with no trailing newline', () => {
    expect(parseCsv('a,b\n\n1,2')).toEqual([['a', 'b'], ['1', '2']])
    expect(parseCsv('')).toEqual([])
  })
})

describe('csvTime', () => {
  it('"25-Nov-2026 17:19:00" is a UTC instant', () => {
    expect(csvTime('25-Nov-2026 17:19:00')).toBe('2026-11-25T17:19:00Z')
    expect(csvTime('1-Jan-2027 00:05')).toBe('2027-01-01T00:05:00Z')
  })
  it('anything else, or an empty cell, is null', () => {
    expect(csvTime('')).toBeNull()
    expect(csvTime('25/Nov/2026')).toBeNull()
    expect(csvTime('25-Xxx-2026 17:19:00')).toBeNull()
  })
})

describe('actualsFromCsv / findActual', () => {
  const a = findActual(csv({}), '198537')

  it('finds the flight by OFP number and reads the flight, aircraft and times', () => {
    expect(a).toMatchObject({ ofpNo: '198537', flight: 'OD820', reg: '9M-LRD', type: 'M7M8', flightTypes: ['Revenue'] })
    expect(a).toMatchObject({ offBlock: '2026-11-25T17:19:00Z', takeOff: '2026-11-25T17:41:00Z', landing: '2026-11-25T23:38:00Z', onBlock: '2026-11-25T23:47:00Z' })
    expect(a).toMatchObject({ taxiOutMin: 22, taxiInMin: 9, flightMin: 357, blockMin: 388 })
  })

  it('reads load, weights and fuel (a fuel type that is 0 is 0, not missing)', () => {
    expect(a).toMatchObject({ pax: 162, zfw: 59702, rtow: 82190, tow: 78812 })
    expect(a.fuel).toMatchObject({ offBlock: 19110, onBlock: 4950, burn: 14160, uplift: 18898, extraAboveMbf: 1533, tankering: 1477, overfill: 56, weather: 0, traffic: 0, tech: 0, roundUp: 0, inTanks: 0, extraBurnNotes: [] })
  })

  it('reads the crew: pilots with who flew and who monitored, then the cabin', () => {
    expect(a.crew.pilots).toEqual([
      { id: '5218', name: 'AMIR TEST', rank: 'CPT', pos: 'PIC', pf: true, pm: false },
      { id: '7218', name: 'WONG TEST', rank: 'FO', pos: 'SIC', pf: false, pm: true },
    ])
    expect(a.crew.cabin.map(c => [c.pos, c.rank, c.name])).toEqual([['P1', 'ICC', 'AIDA TEST'], ['P2', 'CC', 'KAVITHA TEST'], ['P3', 'CC', 'FELIX TEST'], ['P4', 'CC', 'NORA TEST']])
    expect(a.crew.others).toEqual([])
  })

  it('the SIC can be the one flying', () => {
    const b = findActual(csv({ 'PF 1': '7218', 'PM 1': '5218' }), '198537')
    expect(b.crew.pilots.map(p => [p.pos, p.pf, p.pm])).toEqual([['PIC', false, true], ['SIC', true, false]])
  })

  it('flight type: only what CVR really lists; the junk bars are dropped', () => {
    expect(findActual(csv({ 'FLIGHT TYPE': 'Revenue||Training|' }), '198537').flightTypes).toEqual(['Revenue', 'Training'])
    expect(findActual(csv({ 'FLIGHT TYPE': '|||' }), '198537').flightTypes).toEqual([])
  })

  it('both extra-burn notes are kept, the "-" placeholder is not', () => {
    const b = findActual(csv({ 'NOTE#0': 'WEATHER/TRAFFIC', 'NOTE#1': 'LOW LEVEL' }), '198537')
    expect(b.fuel.extraBurnNotes).toEqual(['WEATHER/TRAFFIC', 'LOW LEVEL'])
  })

  it('extra crew (engineer, instructor, observers) appear only when CVR lists them', () => {
    const b = findActual(csv({ 'Instructor': 'RAJ TEST', 'ID A1': '9921', 'TECH CREW A1': 'OBS TEST', 'RANK A1': 'CPT' }), '198537')
    expect(b.crew.others).toEqual([{ role: 'INSTRUCTOR', id: null, name: 'RAJ TEST', rank: null }, { role: 'A1', id: '9921', name: 'OBS TEST', rank: 'CPT' }])
  })

  it('a flight CVR has no actual times for yet: times are null, the rest is still read', () => {
    const b = findActual(csv({ 'OFF BLOCK': '', 'TAKE OFF': '', 'LANDING': '', 'ON BLOCK': '', 'ACTUAL FLIGHT TIME': '', 'ACTUAL BLOCK TIME': '' }), '198537')
    expect(b).toMatchObject({ offBlock: null, takeOff: null, landing: null, onBlock: null, flightMin: null, blockMin: null, pax: 162 })
  })

  it('picks the right row among several, and finds nothing for an unknown or empty number', () => {
    const file = csv({ 'OFP REF CODE': '111111', 'FLIGHT NO': '100' }, {}, { 'OFP REF CODE': '222222', 'FLIGHT NO': '200' })
    expect(findActual(file, '222222').flight).toBe('OD200')
    expect(findActual(file, '198537').flight).toBe('OD820')
    expect(findActual(file, '999')).toBeNull()
    expect(findActual(file, '')).toBeNull()
    expect(findActual(file, undefined)).toBeNull()
  })

  it('a flight the export lists twice (one row with no times): the row with times wins, whatever the order', () => {
    const empty = { 'OFP REF CODE': '555', 'OFF BLOCK': '', 'TAKE OFF': '', 'LANDING': '', 'ON BLOCK': '' }
    const full = { 'OFP REF CODE': '555' }
    expect(findActual(csv(empty, full), '555').onBlock).toBe('2026-11-25T23:47:00Z')
    expect(findActual(csv(full, empty), '555').onBlock).toBe('2026-11-25T23:47:00Z')
    expect(findActual(csv(empty, empty), '555').onBlock).toBeNull()
  })

  it('a file that is not the reports export gives nothing', () => {
    expect(actualsFromCsv('')).toEqual([])
    expect(actualsFromCsv('<html>please sign in</html>')).toEqual([])
    expect(actualsFromCsv('a,b\n1,2')).toEqual([])
  })
})
