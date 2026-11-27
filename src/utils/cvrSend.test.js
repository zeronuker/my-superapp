import { describe, it, expect, beforeAll } from 'vitest'

// public/cvr-send.js runs from a bookmark on the CVR site; with no document it only exposes its
// its bits of logic: reading a flight off a Voyage Reports roster row, choosing the package to take,
// which flights are this month's and which the inbox already holds.
let parseRow, pickOfp, inMonth, splitLabel, alreadySent, exportId, exportParams, looksLikeExport, exportIndex, htmlToText, crewDuty, splitExportByMonth, labelDate, sinceOk, listPageUrl
beforeAll(async () => {
  await import('../../public/cvr-send.js')
  parseRow = globalThis.__cbParseRow
  pickOfp = globalThis.__cbPickOfp
  inMonth = globalThis.__cbInMonth
  splitLabel = globalThis.__cbSplitLabel
  alreadySent = globalThis.__cbAlreadySent
  exportId = globalThis.__cbExportId
  exportParams = globalThis.__cbExportParams
  looksLikeExport = globalThis.__cbLooksLikeExport
  exportIndex = globalThis.__cbExportIndex
  htmlToText = globalThis.__cbHtmlToText
  crewDuty = globalThis.__cbCrewDuty
  splitExportByMonth = globalThis.__cbSplitExport
  labelDate = globalThis.__cbLabelDate
  sinceOk = globalThis.__cbSinceOk
  listPageUrl = globalThis.__cbListPageUrl
})

const TEXT = '\n  OD1703 |\n TWU   BKI | 07-Nov-2026 | PIC AMIR RASHID … 9M-LNQ 140706 Submitted'

describe('cvr-send.js parseRow', () => {
  it('a submitted row: takes everything from its Flight Plan button', () => {
    const attrs = `event.stopPropagation(); viewFlightPlan(156328, 'OD1703TWUBKI', 'OD1703 TWU-BKI 07-Nov-2026') viewReportDetails(156328)`
    expect(parseRow(attrs, TEXT)).toEqual({ reportId: '156328', sector: 'OD1703TWUBKI', label: 'OD1703 TWU-BKI 07-Nov-2026', hasPlan: true })
  })

  it('a row with no Flight Plan button yet: report number from its other buttons, flight from its text', () => {
    const expected = { reportId: '156400', sector: 'OD1703TWUBKI', label: 'OD1703 TWU-BKI 07-Nov-2026', hasPlan: false }
    expect(parseRow('viewReportDetails(156400)', TEXT)).toEqual(expected)
    expect(parseRow('sendReportEmail(156400)', TEXT)).toEqual(expected)
    expect(parseRow('/VoyageReports/ExportReportPdf?reportId=156400', TEXT)).toEqual(expected)
  })

  it('a row it cannot send: says why and what the row\'s buttons call; an empty row is null', () => {
    expect(parseRow('event.stopPropagation(); cvrToggleSidebar()', TEXT))
      .toEqual({ skip: 'no report number yet', label: 'OD1703 TWU-BKI 07-Nov-2026', has: ['cvrToggleSidebar'] })
    expect(parseRow('', TEXT)).toEqual({ skip: 'no report number yet', label: 'OD1703 TWU-BKI 07-Nov-2026', has: [] })
    expect(parseRow('viewReportDetails(156400) /VoyageReports/ExportReportPdf?reportId=156400', 'Flight OD391'))
      .toEqual({ skip: 'its flight text could not be read', label: 'Flight OD391', has: ['viewReportDetails', '/VoyageReports/ExportReportPdf'] })
    expect(parseRow('', '')).toBeNull()
  })
})

describe('cvr-send.js inMonth', () => {
  const nov = new Date(2026, 10, 17)
  it('true only for a date in the same month and year', () => {
    expect(inMonth('OD1703 TWU-BKI 07-Nov-2026', nov)).toBe(true)
    expect(inMonth('OD1703 TWU-BKI 30-NOV-2026', nov)).toBe(true)
    expect(inMonth('OD1703 TWU-BKI 31-Oct-2026', nov)).toBe(false)
    expect(inMonth('OD1703 TWU-BKI 07-Nov-2025', nov)).toBe(false)
  })
  it('false when the label has no readable date', () => {
    expect(inMonth('Flight OD391', nov)).toBe(false)
    expect(inMonth('OD1 07-Xyz-2026', nov)).toBe(false)
    expect(inMonth('', nov)).toBe(false)
  })
})

describe('cvr-send.js splitLabel', () => {
  it('splits a flight label into the panel row\'s parts', () => {
    expect(splitLabel('OD1703 TWU-BKI 07-Nov-2026')).toEqual({ flight: 'OD1703', route: 'TWU › BKI', date: '07 NOV' })
  })
  it('shows a label in any other shape whole', () => {
    expect(splitLabel('Flight OD391')).toEqual({ flight: 'Flight OD391', route: '', date: '' })
    expect(splitLabel('')).toEqual({ flight: '', route: '', date: '' })
  })
})

describe('cvr-send.js alreadySent', () => {
  const f = { reportId: '156328', sector: 'OD1703TWUBKI' }
  const inbox = [{ id: 'cvr-156328-OD1703TWUBKI', label: 'OD1703 TWU-BKI 07-Nov-2026 · OFP 140706' }]
  it('skips only the same OFP number for the same flight', () => {
    expect(alreadySent(inbox, f, 140706)).toBe(true)
    expect(alreadySent(inbox, f, 140911)).toBe(false)   // revised OFP: sent again
  })
  it('sends a flight the inbox does not have, or an OFP with no number', () => {
    expect(alreadySent([], f, 140706)).toBe(false)
    expect(alreadySent(undefined, f, 140706)).toBe(false)
    expect(alreadySent(inbox, { reportId: '1', sector: 'OD1TWUBKI' }, 140706)).toBe(false)
    expect(alreadySent(inbox, f, null)).toBe(false)
    expect(alreadySent([{ id: inbox[0].id, label: 'OD1703 TWU-BKI 07-Nov-2026' }], f, 140706)).toBe(false)
  })
})

describe('cvr-send.js pickOfp', () => {
  const SECTOR = 'OD1703TWUBKI'
  const files = [{ name: 'PFP.pdf', path: 'a/PFP.pdf' }, { name: 'XmlOFP.txt', path: 'a/XmlOFP.txt' }]
  const pack = (ofpNo, extra = {}) => ({ objectKey: `flightplans/20261107T054500${SECTOR}/${ofpNo}.zip`, matchesSector: true, readable: true, files, ...extra })

  it('takes this sector\'s package and its XmlOFP', () => {
    const a = pack(140706)
    expect(pickOfp([a], SECTOR)).toEqual({ archive: a, file: files[1], ofpNo: 140706, unsure: false })
  })

  it('a revised OFP: the highest OFP number wins, whatever the order', () => {
    expect(pickOfp([pack(140706), pack(140911), pack(140800)], SECTOR).ofpNo).toBe(140911)
  })

  it('never takes another sector\'s package when there are several', () => {
    const other = { objectKey: 'flightplans/20261107T080000OD1704BKITWU/140707.zip', matchesSector: false, readable: true, files }
    expect(pickOfp([other, pack(140706)], SECTOR).ofpNo).toBe(140706)
    expect(() => pickOfp([other, { ...other, objectKey: 'flightplans/x/1.zip' }], SECTOR)).toThrow(/2 packages.*none of them for this sector/)
  })

  it('knows its sector from the package name when CVR does not mark it', () => {
    expect(pickOfp([pack(140706, { matchesSector: false })], SECTOR).unsure).toBe(false)
  })

  it('the report\'s only package, not marked as this sector: taken, flagged unsure', () => {
    const only = { objectKey: 'flightplans/x/140706.zip', readable: true, files }
    expect(pickOfp([only], SECTOR)).toMatchObject({ archive: only, unsure: true })
  })

  it('reads the XmlOFP name loosely', () => {
    const f = [{ name: 'xmlofp.XML', path: 'p' }]
    expect(pickOfp([pack(1, { files: f })], SECTOR).file).toBe(f[0])
  })

  it('says which part is missing', () => {
    expect(() => pickOfp([], SECTOR)).toThrow(/no flight plan package/)
    expect(() => pickOfp(undefined, SECTOR)).toThrow(/no flight plan package/)
    expect(() => pickOfp([pack(1, { readable: false })], SECTOR)).toThrow(/cannot be read yet/)
    expect(() => pickOfp([pack(1, { files: [{ name: 'PFP.pdf' }, { name: 'PFB.pdf' }] })], SECTOR)).toThrow(/no XmlOFP. It holds: PFP.pdf, PFB.pdf/)
  })
})

describe('cvr-send.js actual-data export', () => {
  const NOW = new Date(2026, 10, 27, 9, 30)   // 27 Nov 2026, device clock

  it('one inbox entry a month, so a new run replaces it', () => {
    expect(exportId(NOW)).toBe('export-2026-11')
    expect(exportId(new Date(2027, 0, 3))).toBe('export-2027-01')
  })

  it('asks for a CSV, this month up to today, with the page\'s other filters and its anti-forgery token', () => {
    const p = exportParams({ token: 'TOK', isoDates: true, filters: { startDate: '2025-11-01', endDate: '2026-02-01', crewId: '5218', status: 'Submitted', carrierCode: '' } }, NOW)
    expect(Object.fromEntries(p)).toEqual({ __RequestVerificationToken: 'TOK', format: 'csv', startDate: '2026-11-01', endDate: '2026-11-27', crewId: '5218', status: 'Submitted' })
  })

  it('when the page\'s date boxes are not yyyy-mm-dd, its own range is used as it is', () => {
    const p = exportParams({ token: 'TOK', isoDates: false, filters: { startDate: '01/11/2026', endDate: '27/11/2026' } }, NOW)
    expect(Object.fromEntries(p)).toEqual({ __RequestVerificationToken: 'TOK', format: 'csv', startDate: '01/11/2026', endDate: '27/11/2026' })
  })

  it('no token on the page: none is sent, the rest still is', () => {
    expect(Object.fromEntries(exportParams({ token: '', isoDates: true, filters: {} }, NOW))).toEqual({ format: 'csv', startDate: '2026-11-01', endDate: '2026-11-27' })
  })

  it('tells the reports file from the sign-in page and from an error', () => {
    expect(looksLikeExport('No,Flight Date,UTC Day, ACFT REG,ACFT TYPE,FLIGHT CODE,FLIGHT NO,FLIGHT TYPE,OFP REF CODE\n1,25/Nov/2026')).toBe(true)
    expect(looksLikeExport('No,Flight Date\r\n1,x')).toBe(false)
    expect(looksLikeExport('<!doctype html><html>Sign in</html>')).toBe(false)
    expect(looksLikeExport('')).toBe(false)
    expect(looksLikeExport(undefined)).toBe(false)
  })

  it('exportIndex: which OFP numbers the export holds, and whether each has actual times', () => {
    const csv = 'No,FLIGHT NO,OFP REF CODE,ON BLOCK\n1,820,198537,25-Nov-2026 23:47:00\n2,821,198540,\n3,822,198600,25-Nov-2026 10:00:00\n'
    expect(exportIndex(csv)).toEqual({ 198537: true, 198540: false, 198600: true })
  })

  it('exportIndex: a flight listed twice is "has times" if either row has them; quoted cells and CRLF are fine', () => {
    const csv = 'No,"FLIGHT NO",OFP REF CODE,ON BLOCK\r\n1,"8,20",555,\r\n2,"8,20",555,25-Nov-2026 23:47:00\r\n'
    expect(exportIndex(csv)).toEqual({ 555: true })
    expect(exportIndex('No,OFP REF CODE\n1,777\n')).toEqual({ 777: false })   // no ON BLOCK column: listed, no times known
  })

  it('exportIndex: not the reports file, or rows with no OFP number: nothing', () => {
    expect(exportIndex('')).toEqual({})
    expect(exportIndex('<html>sign in</html>')).toEqual({})
    expect(exportIndex('No,OFP REF CODE\n1,\n')).toEqual({})
  })

  // A report page's crew table, shaped like the real one (names made up).
  const PAGE = (rows) => `<div><h6>Crew Details</h6><table><thead><tr><th>Crew ID</th><th>Name</th><th>Rank</th><th>Position</th><th>Duty</th><th>Report Time</th><th>End Time</th></tr></thead><tbody>` +
    rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('') + `</tbody></table></div>`
  const ROW = (id, name, rank, pos, rep, end) => [id, name, rank, pos, '-', rep, end]

  it('htmlToText: tags and scripts gone, entities decoded, words kept apart', () => {
    expect(htmlToText('<style>.a{}</style><div>A &amp; B</div><script>x()</script><td>1</td><td>2</td>')).toBe('A & B 1 2')
    expect(htmlToText(undefined)).toBe('')
  })

  it('crewDuty: the PIC\'s report and end times, in UTC', () => {
    const html = PAGE([ROW('5218', 'AMIR TEST', 'CPT', 'PIC', '24-Nov-2026 11:00', '24-Nov-2026 21:20'), ROW('7218', 'WONG TEST', 'FO', 'SIC', '24-Nov-2026 11:00', '24-Nov-2026 21:20')])
    expect(crewDuty(html)).toEqual({ report: '2026-11-24T11:00:00Z', end: '2026-11-24T21:20:00Z' })
  })

  it('crewDuty: a wrong date on the end (CVR printed 25-Nov for an end after midnight) is put right', () => {
    // real: OD820, one copy of the report printed the end as 25-Nov-2026 00:02, before the 12:45 report
    expect(crewDuty(PAGE([ROW('5218', 'AMIR TEST', 'CPT', 'PIC', '25-Nov-2026 12:45', '25-Nov-2026 00:02')]))).toEqual({ report: '2026-11-25T12:45:00Z', end: '2026-11-26T00:02:00Z' })
    expect(crewDuty(PAGE([ROW('5218', 'AMIR TEST', 'CPT', 'PIC', '25-Nov-2026 12:45', '26-Nov-2026 00:02')])).end).toBe('2026-11-26T00:02:00Z')   // already right: untouched
  })

  it('crewDuty: takes what the pilot filed, even when it is not the usual 1 h 15 (real: report 19:15, end 03:45 on 18-19 Nov)', () => {
    expect(crewDuty(PAGE([ROW('5218', 'AMIR TEST', 'CPT', 'PIC', '18-Nov-2026 19:15', '19-Nov-2026 03:45')]))).toEqual({ report: '2026-11-18T19:15:00Z', end: '2026-11-19T03:45:00Z' })
  })

  it('crewDuty: the PIC\'s row even when it is not first; the first row when nobody is PIC', () => {
    const rows = [ROW('7218', 'WONG TEST', 'FO', 'SIC', '01-Nov-2026 10:00', '01-Nov-2026 20:00'), ROW('5218', 'AMIR TEST', 'CPT', 'PIC', '01-Nov-2026 10:30', '01-Nov-2026 20:30')]
    expect(crewDuty(PAGE(rows)).report).toBe('2026-11-01T10:30:00Z')
    expect(crewDuty(PAGE(rows.slice(0, 1))).report).toBe('2026-11-01T10:00:00Z')
  })

  it('crewDuty: no crew table, no times filed, or nonsense: null', () => {
    expect(crewDuty('<div>Report ID: 1</div>')).toBeNull()
    expect(crewDuty(PAGE([['5218', 'AMIR TEST', 'CPT', 'PIC', '-', '-', '-']]))).toBeNull()
    expect(crewDuty(undefined)).toBeNull()
    expect(crewDuty(PAGE([ROW('5218', 'AMIR TEST', 'CPT', 'PIC', '25-Xyz-2026 12:45', '26-Nov-2026 00:02')]))).toBeNull()
  })

  it('labelDate and sinceOk: a backfill takes the flights from its start date up to today', () => {
    expect(labelDate('OD820 KUL-ICN 25-Nov-2026')).toBe('2026-11-25')
    expect(labelDate('nothing')).toBeNull()
    const today = new Date(2026, 10, 28)
    expect(sinceOk('OD1 A-B 20-Sep-2026', '2026-09-20', today)).toBe(true)    // the start day itself
    expect(sinceOk('OD1 A-B 19-Sep-2026', '2026-09-20', today)).toBe(false)
    expect(sinceOk('OD1 A-B 28-Nov-2026', '2026-09-20', today)).toBe(true)
    expect(sinceOk('OD1 A-B 29-Nov-2026', '2026-09-20', today)).toBe(false)   // not yet flown
    expect(sinceOk('no date here', '2026-09-20', today)).toBe(false)
  })

  it('listPageUrl: the same page and filters with another page number', () => {
    expect(listPageUrl('https://cvr.batikair.com.my/VoyageReports?pageNumber=4&startDate=2025-11-27&endDate=2026-11-27&crewId=5218&carrierCode=OD', 5))
      .toBe('https://cvr.batikair.com.my/VoyageReports?pageNumber=5&startDate=2025-11-27&endDate=2026-11-27&crewId=5218&carrierCode=OD')
    expect(listPageUrl('https://cvr.batikair.com.my/VoyageReports', 2)).toBe('https://cvr.batikair.com.my/VoyageReports?pageNumber=2')
  })

  it('splitExportByMonth: one piece per month of flights, each with the header, oldest month first', () => {
    const csv = 'No,Flight Date,OFP REF CODE\n1,25/Nov/2026,3\n2,03/Sep/2026,1\n3,"07/Oct/2026",2\n4,28/Nov/2026,4\n'
    expect(splitExportByMonth(csv)).toEqual([
      { ym: '2026-09', text: 'No,Flight Date,OFP REF CODE\n2,03/Sep/2026,1' },
      { ym: '2026-10', text: 'No,Flight Date,OFP REF CODE\n3,"07/Oct/2026",2' },
      { ym: '2026-11', text: 'No,Flight Date,OFP REF CODE\n1,25/Nov/2026,3\n4,28/Nov/2026,4' },
    ])
  })

  it('splitExportByMonth: a row with no readable date is left out; no date column returns the file whole', () => {
    expect(splitExportByMonth('No,Flight Date\n1,garbage\n2,01/Jan/2027\n').map(x => x.ym)).toEqual(['2027-01'])
    expect(splitExportByMonth('No,OFP REF CODE\n1,5\n')).toEqual([{ ym: null, text: 'No,OFP REF CODE\n1,5\n' }])
    expect(splitExportByMonth('')).toEqual([{ ym: null, text: '' }])
  })

  it('exportParams: a backfill starts at its date, not at the start of the month', () => {
    const p = exportParams({ token: 'T', isoDates: true, filters: { startDate: '2025-11-27' } }, new Date(2026, 10, 28), '2026-09-20')
    expect(Object.fromEntries(p)).toMatchObject({ startDate: '2026-09-20', endDate: '2026-11-28' })
  })
})
