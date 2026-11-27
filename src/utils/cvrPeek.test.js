import { describe, it, expect, beforeAll } from 'vitest'

// public/cvr-peek.js is a temporary read-only inspector run from a bookmark on the CVR site; with no document it only
// exposes its pure helpers: reading a report's labels and crew table, finding the addresses a page knows, choosing the PIC's
// report, cleaning raw HTML and cutting the result into parts. The sample is shaped like a real CVR report (names invented).
let P
beforeAll(async () => { await import('../../public/cvr-peek.js'); P = globalThis.__cbPeek })

const REPORT = (by, flyer = '5218') => `View Flight Plan Flight Plan Download Report ID: 162467 Status: Submitted Submitted By: ${by} Submitted On: 25-Nov-2026 23:51:37 ` +
  `Flight Information Aircraft Registration: 9M-LRD Aircraft Type: 9M-LRD Carrier: OD Flight Number: 820 Route: KUL ICN Flight Date UTC: 25-Nov-2026 License Number: 10141 Flight Plan Number: 198537 ` +
  `Flight & Fuel Details OD 820: KUL → ICN Nature of Flight: Revenue||| Pilot Flying: ${flyer} Pilot Monitoring: 7218 Scheduled Departure: 17:00 Scheduled Arrival: 23:50 ` +
  `Off Block: 17:19 Take Off: 17:41 Landing: 23:38 On Block: 23:47 Arrival Delay: 0:25 | Code: 93 PAX Load: 162 Actual ZFW: 59702 kg Actual TOW: - Actual RTOW: 82190 kg Actual Block Time: 6:28 Dispatcher: RAJA ` +
  `Fuel Information Fuel Uplift: 18898 L Specific Gravity: 0.7860 kg/L Off Block Fuel: 19110 kg On Block Fuel: 4950 kg Actual Burn Off: 14160 kg Extra Fuel Breakdown: Tankering: 1477 kg Fuel Delivery Receipt Receipt No: 72965600 ` +
  `Crew Details Crew ID Name Rank Position Duty Report Time End Time ` +
  `5218 TAN AH KOW BIN ABDUL CPT PIC - 25-Nov-2026 12:45 26-Nov-2026 00:02 7218 LEE MEI LING FO SIC - 25-Nov-2026 12:45 26-Nov-2026 00:02 ` +
  `10765 AIDA NUR BINTI KHALID ICC P1 - 25-Nov-2026 12:45 26-Nov-2026 00:02 Pilot Signature Download PDF Audit Package Image`

describe('parseNodes', () => {
  const NODES = ['View Flight Plan', 'Report ID:', '162467', 'Status:', 'Submitted', 'Submitted By:', 'TAN AH KOW BIN ABDUL (5218)', 'SYNC', 'Submitted On:', '25-Nov-2026 23:51:37',
    'Flight Information', 'Aircraft Registration:', '9M-LRD', 'Flight Plan Number:', '198537',
    'Flight & Fuel Details', 'OD 820:', 'KUL → ICN', 'Off Block:', '17:19', 'Actual TOW:', '-', 'Arrival Delay: 0:25 | Code: 93',
    'Fuel Information', 'Off Block Fuel:', '19110 kg', 'Extra Fuel Breakdown:', 'Tankering:', '1477 kg', 'Fuel Delivery Receipt', 'Receipt No:', '72965600',
    'Crew Details', 'Crew ID', 'Name', '5218', 'TAN AH KOW BIN ABDUL']
  const get = (key) => P.parseNodes(NODES).find(l => l.key === key)?.value
  it('reads a label and the nodes after it, under the section heading', () => {
    expect(get('Report ID')).toBe('162467')
    expect(get('Status')).toBe('Submitted')
    expect(get('Submitted By')).toBe('TAN AH KOW BIN ABDUL (5218) SYNC')
    expect(get('Submitted On')).toBe('25-Nov-2026 23:51:37')
    expect(get('Flight Information › Aircraft Registration')).toBe('9M-LRD')
    expect(get('Flight Information › Flight Plan Number')).toBe('198537')
    expect(get('Flight & Fuel Details › Off Block')).toBe('17:19')
    expect(get('Flight & Fuel Details › Actual TOW')).toBe('-')
    expect(get('Fuel Information › Off Block Fuel')).toBe('19110 kg')
    expect(get('Extra Fuel Breakdown › Tankering')).toBe('1477 kg')
    expect(get('Fuel Delivery Receipt › Receipt No')).toBe('72965600')
  })
  it('splits a node that holds a label and its value', () => {
    expect(get('Flight & Fuel Details › Arrival Delay')).toBe('0:25 | Code: 93')
  })
  it('stops at a heading, so the crew table cells do not join the last value', () => {
    expect(get('Fuel Delivery Receipt › Receipt No')).toBe('72965600')
    expect(P.parseNodes(NODES).some(l => /Crew ID/.test(l.value))).toBe(false)
  })
  it('is empty for no labels', () => {
    expect(P.parseNodes(['just', 'words'])).toEqual([])
    expect(P.parseNodes(null)).toEqual([])
  })
})

describe('parseCrew', () => {
  it('reads each row of the crew table', () => {
    const crew = P.parseCrew(REPORT('x (5218)'))
    expect(crew).toHaveLength(3)
    expect(crew[0]).toEqual({ id: '5218', name: 'TAN AH KOW BIN ABDUL', rank: 'CPT', pos: 'PIC', duty: '-', report: '25-Nov-2026 12:45', end: '26-Nov-2026 00:02' })
    expect(crew[2]).toMatchObject({ id: '10765', name: 'AIDA NUR BINTI KHALID', rank: 'ICC', pos: 'P1' })
  })
  it('is empty with no crew table', () => {
    expect(P.parseCrew('Report ID: 1 Status: Submitted')).toEqual([])
  })
})

describe('findEndpoints', () => {
  it('lists the addresses in code, with no values after "="', () => {
    const code = `fetch('/VoyageReports/Details?reportId=' + id); fetch("/VoyageReports/SendReportEmail", {}); href = '/Account/Login?returnUrl=' + x; link('/css/site.css'); img('/img/a.png')`
    expect(P.findEndpoints(code)).toEqual(['/VoyageReports/Details?reportId=', '/VoyageReports/SendReportEmail', '/Account/Login?returnUrl='])
  })
  it('is empty when there is none', () => expect(P.findEndpoints('var a = 1')).toEqual([]))
})

describe('pickPic', () => {
  it('chooses the report submitted by the person the crew table lists as PIC', () => {
    const sic = { text: REPORT('LEE MEI LING (7218) SIC') }, pic = { text: REPORT('TAN AH KOW BIN ABDUL (5218) SYNC') }
    expect(P.pickPic([sic, pic])).toBe(1)
    expect(P.pickPic([pic, sic])).toBe(0)
  })
  it('falls back to the first report', () => {
    expect(P.pickPic([{ text: 'no crew here' }, { text: 'nor here' }])).toBe(0)
  })
})

describe('cleanHtml and htmlText', () => {
  it('drops styles, shortens data: addresses and long scripts, keeps hidden fields', () => {
    const html = '<style>.a{color:red}</style><input type="hidden" name="t" value="x">\n\n  <img src="data:image/png;base64,' + 'A'.repeat(500) + '"><script>' + 'x'.repeat(4000) + '</script>'
    const out = P.cleanHtml(html)
    expect(out).toContain('<style>…</style>')
    expect(out).toContain('<input type="hidden" name="t" value="x">')
    expect(out).toContain('data:…(')
    expect(out).toContain('…(4000 chars)')
    expect(out.length).toBeLessThan(3300)
  })
  it('cuts a very long page and says how long it was', () => {
    expect(P.cleanHtml('<p>' + 'y'.repeat(100) + '</p>', 50)).toMatch(/…\(cut: \d+ chars in all\)$/)
  })
  it('turns HTML into plain text', () => {
    expect(P.htmlText('<style>.a{}</style><td>Off&nbsp;Block</td><td>KUL &rarr; ICN &amp; back</td><script>x()</script>')).toBe('Off Block KUL → ICN & back')
  })
})

describe('extractFunction', () => {
  const code = `var a = 1;
function exportReports() { var u = '/VoyageReports/Export?from=' + from; if (x) { go(u) } return 1 }
async function other(id) { fetch('/x') }`
  it('cuts one function out of the code, braces and all', () => {
    expect(P.extractFunction(code, 'exportReports')).toBe(`function exportReports() { var u = '/VoyageReports/Export?from=' + from; if (x) { go(u) } return 1 }`)
    expect(P.extractFunction(code, 'other')).toBe(`async function other(id) { fetch('/x') }`)
  })
  it('is empty for a function that is not there', () => expect(P.extractFunction(code, 'nope')).toBe(''))
  it('cuts a very long function and says so', () => {
    expect(P.extractFunction('function big() { ' + 'x();'.repeat(5000) + ' }', 'big', 100)).toMatch(/…\(cut\)$/)
  })
})

describe('chunkSections', () => {
  const sec = (n, len) => ({ title: 'S' + n, body: 'b'.repeat(len) })
  it('keeps sections whole and starts a new part when the next would not fit', () => {
    const parts = P.chunkSections([sec(1, 400), sec(2, 400), sec(3, 400)], 1000)
    expect(parts).toHaveLength(2)
    expect(parts[0]).toContain('--- S1 ---') && expect(parts[0]).toContain('--- S2 ---')
    expect(parts[1]).toContain('--- S3 ---')
  })
  it('splits one section that is longer than a part', () => {
    const parts = P.chunkSections([{ title: 'big', body: Array.from({ length: 100 }, (_, i) => 'line ' + i).join('\n') }], 200)
    expect(parts.length).toBeGreaterThan(1)
    expect(parts.every(p => p.length <= 220)).toBe(true)
  })
  it('gives no parts for nothing', () => expect(P.chunkSections([])).toEqual([]))
})
