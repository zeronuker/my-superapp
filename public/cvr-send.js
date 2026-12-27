// CVR → SuperApp. Loaded by the "SuperApp OFP" bookmark (made in Settings → Cloud Sync) on
// cvr.batikair.com.my's Voyage Reports page, where the pilot is already logged in.
//
// One tap sends every flight on the page dated in the CURRENT CALENDAR MONTH (device clock; the date is the
// dd-Mon-yyyy in the row) to the SuperApp OFP inbox. A flight whose inbox entry already has the same OFP number
// is skipped; a revised OFP (new number) is sent again and replaces the old entry.
//
// It uses the CVR WEBSITE's own two endpoints — the same ones the page's "Flight Plan" button calls —
// which return the OFP already decrypted as plain text (the company app's /api/eff/download-zip gives a
// ZipCrypto-ENCRYPTED zip instead, which a browser can't open):
//   GET /VoyageReports/FlightPlanFiles?reportId=<id>&sector=<sector>   -> { archives:[{ objectKey, files:[{name,path,folder}] }] }
//   GET /VoyageReports/FlightPlanFile?reportId=<id>&key=<objectKey>&entry=<path to XmlOFP.txt>  -> the XmlOFP text
// Same-origin, so the site's login cookie rides along — no password, no token kept here.
// A row's report number comes from its Flight Plan button (viewFlightPlan(reportId,'SECTOR','LABEL')) or, when that
// button is not shown yet, from its other report buttons (viewReportDetails / sendReportEmail / ExportReportPdf?reportId=).
// A row it cannot send (no report number, or flight text it cannot read) is listed in the panel with the reason
// and what its buttons call, so a flight-day row is never silently left out.
// It drops each XmlOFP into the SuperApp OFP inbox (/api/dutylog-sync?kind=ofp), one flight after another.
// It also sends the ACTUAL DATA: CVR's reports export (the same file the page's Export button gives, as CSV, this month's flights)
// goes to the actual-data inbox (/api/dutylog-sync?kind=actual&id=export-YYYY-MM, one entry a month, each run replaces it). It is a POST
// with the page's anti-forgery token, exactly like the Export button; it only downloads a file. The export goes up ONCE, from the start,
// while the first flight's OFP is fetched; each flight's row has an OFP chip and an ACTUAL chip that spin together, and the ACTUAL chip then
// says whether THAT flight is in the export (ACTUAL ✓ / NO TIMES / NOT YET), found by its OFP number (`exportIndex`).
// The app finds a briefing's flight in it by OFP number (src/utils/cvrActual.js). The duty REPORT and END times are read off each flight's
// own report page (GET /VoyageReports/Details?reportId=, the crew table: what the pilot filed) and go up as `duty-YYYY-MM` (JSON, by OFP number).
// BACKFILL (temporary, a second bookmark in Settings): the bookmark also sets `since` ('yyyy-mm-dd'). Then it loads the flight list's pages itself
// (the same address with pageNumber=1, 2, … and the page's own filters) down to that date, sends every flight from then on, the reports export
// for the whole range (split into one `export-YYYY-MM` entry per month) and the duty times (one `duty-YYYY-MM` per month), a little slower so
// the server accepts it all. It is meant to be run once, to fill in briefings saved before the actual data existed.
// The bookmark sets window.__cbCvr = { api: <SuperApp origin>, code: <sync code>, dry?: true, since?: 'yyyy-mm-dd' }.
// The endpoints are not documented: if CVR changes them this shows CVR's error; importing a file still works.
//
// The panel is SuperApp's ClaudeBorne look with the OxygenOS feel (see src/oxygen.css): square corners, the brand grid and
// gradient stripe, mono labels, frosted glass, spring motion. It always uses the dark theme and mint accent, whatever the
// app's Settings say (CVR's page cannot read the app's storage). It starts as a dot, grows into the panel, and – shrinks it
// to a pill that shows the result (+ opens it again); CLOSE (after a 5 s countdown, or a tap on the panel) shrinks it to the dot and removes it; closing mid-send stops any flights not yet started.
(() => {
  // One roster row -> a flight { reportId, sector, label, hasPlan }, or { skip: why, label, has } for a row that
  // cannot be sent, or null for an empty row. `attrs` is the row's onclick/href values joined, `text` its text
  // ("OD1703 | TWU BKI | 07-Nov-2026 | …"). Tested.
  function parseRow(attrs, text) {
    attrs = attrs || ''
    const fp = /viewFlightPlan\(\s*(\d+)\s*,\s*'([^']*)'\s*,\s*'([^']*)'/.exec(attrs)
    if (fp) return { reportId: fp[1], sector: fp[2], label: fp[3], hasPlan: true }
    const id = /(?:viewReportDetails|sendReportEmail)\(\s*(\d+)|reportId=(\d+)/.exec(attrs)
    const clean = (text || '').replace(/\s+/g, ' ').trim()
    const t = /([A-Z0-9]{2}\d{1,4})\s*\|\s*([A-Z]{3})\s+([A-Z]{3})\s*\|\s*(\d{2}-[A-Za-z]{3}-\d{4})/.exec(clean)
    const label = t ? `${t[1]} ${t[2]}-${t[3]} ${t[4]}` : clean.slice(0, 48)
    if (id && t) return { reportId: id[1] || id[2], sector: t[1] + t[2] + t[3], label, hasPlan: false }
    if (!label) return null
    // What the row's buttons call: a screenshot of the panel then shows what a flight-day row carries.
    const has = [...new Set(attrs.match(/[A-Za-z_]\w*(?=\s*\()|\/\w+\/\w+(?=\?)/g) || [])].filter(n => n !== 'stopPropagation' && n !== 'void')
    return { skip: id ? 'its flight text could not be read' : 'no report number yet', label, has }
  }

  // FlightPlanFiles' archives -> the package to take and its XmlOFP. A revised OFP is a new package
  // (flightplans/<time><flight><sector>/<OFP number>.zip), so of this sector's packages the highest OFP number
  // wins. Throws saying which part is missing. `unsure`: the report's only package, but not marked as this
  // sector (taken, with a warning; with several packages and none for this sector, nothing is taken). Tested.
  function pickOfp(archives, sector) {
    const all = archives || []
    if (!all.length) throw new Error('CVR has no flight plan package for this flight yet.')
    const ofpNo = a => Number(/(\d+)\.zip$/i.exec(a.objectKey || '')?.[1]) || 0
    let mine = all.filter(a => a.matchesSector || (sector && (a.objectKey || '').toUpperCase().includes(sector.toUpperCase())))
    const unsure = !mine.length && all.length === 1
    if (unsure) mine = all
    if (!mine.length) throw new Error(`CVR has ${all.length} packages for this report, none of them for this sector.`)
    const archive = mine.filter(a => a.readable).sort((a, b) => ofpNo(b) - ofpNo(a))[0]
    if (!archive) throw new Error('CVR has the package but says it cannot be read yet.')
    const file = (archive.files || []).find(x => /^xmlofp\.(txt|xml)$/i.test(x.name || ''))
    if (!file) throw new Error('The package has no XmlOFP. It holds: ' + ((archive.files || []).map(x => x.name).join(', ') || 'nothing'))
    return { archive, file, ofpNo: ofpNo(archive) || null, unsure }
  }

  // The label's date ("… 07-Nov-2026") is in the given calendar month. A label with no readable date is not. Tested.
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
  function labelMonth(label) {
    const m = /\d{2}-([A-Za-z]{3})-(\d{4})/.exec(label || '')
    const i = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1
    return i < 0 ? null : { month: i, year: Number(m[2]) }
  }
  const inMonth = (label, now) => { const d = labelMonth(label); return !!d && d.month === now.getMonth() && d.year === now.getFullYear() }

  // "OD1703 TWU-BKI 07-Nov-2026" -> the panel row's parts { flight: 'OD1703', route: 'TWU › BKI', date: '07 NOV' }; a label
  // in any other shape is shown whole as the flight. Tested.
  function splitLabel(label) {
    const s = (label || '').trim()
    const m = /^(\S+)\s+(\S+)\s+(\d{2})-([A-Za-z]{3})-\d{4}$/.exec(s)
    return m ? { flight: m[1], route: m[2].replace(/-/g, ' › '), date: `${m[3]} ${m[4].toUpperCase()}` } : { flight: s, route: '', date: '' }
  }

  // A report page's HTML as plain words: scripts and styles dropped, tags to spaces, the few entities that matter decoded. Tested.
  const htmlToText = html => String(html || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ').trim()

  // The duty report and end times the pilot filed, from a report page's crew table ("Crew Details … 5218 NAME CPT PIC - 25-Nov-2026 12:45
  // 26-Nov-2026 00:02 …"), the PIC's row (else the first). -> { report: '2026-11-25T12:45:00Z', end: '2026-11-26T00:02:00Z' } (UTC) or null.
  // CVR sometimes prints the wrong DATE on the end (a day early, before the report): the end is the first time after the report with the
  // printed hour and minute. Tested.
  function crewDuty(html) {
    const t = htmlToText(html), from = t.indexOf('Crew Details')
    if (from < 0) return null
    const when = '(\\d{2})-([A-Za-z]{3})-(\\d{4})\\s+(\\d{2}):(\\d{2})'
    const re = new RegExp(`(\\d{3,6})\\s+(.+?)\\s+([A-Z]{2,5})\\s+([A-Z]{1,4}\\d?)\\s+(\\S+)\\s+${when}\\s+${when}`, 'g')
    const rows = [...t.slice(from).matchAll(re)]
    const m = rows.find(x => x[4] === 'PIC') || rows[0]
    if (!m) return null
    const ms = (g, o) => { const mon = MONTHS.indexOf(g[o + 1].toLowerCase()); return mon < 0 ? NaN : Date.UTC(+g[o + 2], mon, +g[o], +g[o + 3], +g[o + 4]) }
    const report = ms(m, 6)
    let end = ms(m, 11)
    if (!Number.isFinite(report) || !Number.isFinite(end)) return null
    for (let i = 0; i < 3 && end <= report; i++) end += 86400000
    if (end <= report) return null
    const iso = x => new Date(x).toISOString().slice(0, 19) + 'Z'
    return { report: iso(report), end: iso(end) }
  }

  // The inbox entry's id for a flight: one per report and sector, so a revised OFP replaces it.
  const inboxId = f => `cvr-${f.reportId}-${f.sector.replace(/[^A-Za-z0-9]/g, '')}`.slice(0, 64)
  // The inbox (items: [{ id, label }]) already holds this flight with this same OFP number (its label ends " · OFP n"). Tested.
  function alreadySent(items, f, ofpNo) {
    const item = (items || []).find(i => i.id === inboxId(f))
    return !!ofpNo && Number(/ · OFP (\d+)$/.exec(item?.label || '')?.[1]) === ofpNo
  }

  // The actual-data inbox entry for the month: one per calendar month, so a new run replaces it. Tested.
  const exportId = now => `export-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  // The form body for the page's Export (the same fields its Export button posts), asking for a CSV. `page`:
  // { token, isoDates (the page's date boxes take yyyy-mm-dd), filters: { startDate, endDate, crewId, carrierCode,
  // searchTerm, status, submissionType } as the page shows them }. With yyyy-mm-dd boxes the range is this month up to
  // today; otherwise the page's own range is used as it is. Tested.
  const EXPORT_FILTERS = ['startDate', 'endDate', 'crewId', 'carrierCode', 'searchTerm', 'status', 'submissionType']
  function exportParams(page, now, since) {
    const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const f = { ...(page.filters || {}) }
    if (page.isoDates) { f.startDate = since || iso(new Date(now.getFullYear(), now.getMonth(), 1)); f.endDate = iso(now) }
    const p = new URLSearchParams()
    if (page.token) p.set('__RequestVerificationToken', page.token)
    p.set('format', 'csv')
    for (const k of EXPORT_FILTERS) if (f[k]) p.set(k, f[k])
    return p
  }
  // Is this text the reports export (a CSV with its header), not the sign-in page or an error? Tested.
  const looksLikeExport = text => { const head = String(text || '').split(/\r?\n/, 1)[0]; return /\bFLIGHT NO\b/.test(head) && /\bOFP REF CODE\b/.test(head) }

  // One CSV line as its cells (quoted cells with commas and doubled quotes). Tested through exportIndex and splitExportByMonth.
  const csvLine = line => {
    const out = []; let c = '', q = false
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (q) { if (ch === '"') { if (line[i + 1] === '"') { c += '"'; i++ } else q = false } else c += ch }
      else if (ch === '"') q = true
      else if (ch === ',') { out.push(c); c = '' }
      else c += ch
    }
    out.push(c)
    return out
  }

  // The OFP numbers an export holds, each true when that flight has actual times (an on-block time), else false. Tested.
  function exportIndex(text) {
    const lines = String(text || '').split(/\r?\n/).filter(Boolean)
    const head = csvLine(lines[0] || '').map(x => x.trim().toUpperCase())
    const ofp = head.indexOf('OFP REF CODE'), on = head.indexOf('ON BLOCK')
    const out = {}
    if (ofp < 0) return out
    for (const l of lines.slice(1)) {
      const c = csvLine(l), no = (c[ofp] || '').trim()
      if (no) out[no] = out[no] || (on >= 0 && !!(c[on] || '').trim())
    }
    return out
  }

  // The export cut by the month of each flight (its "Flight Date", 25/Nov/2026): [{ ym: '2026-11', text }], each piece with the header line.
  // A file with no readable Flight Date column comes back whole with ym null. Tested.
  function splitExportByMonth(text) {
    const lines = String(text || '').split(/\r?\n/).filter(Boolean)
    const head = csvLine(lines[0] || '').map(x => x.trim().toUpperCase())
    const col = head.indexOf('FLIGHT DATE')
    if (col < 0) return [{ ym: null, text: String(text || '') }]
    const groups = new Map()
    for (const l of lines.slice(1)) {
      const m = /^\s*\d{1,2}\/([A-Za-z]{3})\/(\d{4})\s*$/.exec(csvLine(l)[col] || '')
      const mon = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1
      if (mon < 0) continue
      const ym = `${m[2]}-${String(mon + 1).padStart(2, '0')}`
      if (!groups.has(ym)) groups.set(ym, [])
      groups.get(ym).push(l)
    }
    return [...groups].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([ym, rowsOfMonth]) => ({ ym, text: [lines[0], ...rowsOfMonth].join('\n') }))
  }

  // "OD820 KUL-ICN 25-Nov-2026" -> '2026-11-25', or null. `sinceOk`: the label's date is from `since` ('yyyy-mm-dd') up to today. Tested.
  function labelDate(label) {
    const d = /(\d{2})-([A-Za-z]{3})-(\d{4})/.exec(label || '')
    const mon = d ? MONTHS.indexOf(d[2].toLowerCase()) : -1
    return mon < 0 ? null : `${d[3]}-${String(mon + 1).padStart(2, '0')}-${d[1]}`
  }
  const isoDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const sinceOk = (label, since, now) => { const d = labelDate(label); return !!d && d >= since && d <= isoDay(now) }
  // The flight list's address for page n, keeping the page's own filters (dates, crew, carrier…). Tested.
  const listPageUrl = (href, n) => { const u = new URL(href); u.searchParams.set('pageNumber', String(n)); return u.toString() }

  globalThis.__cbHtmlToText = htmlToText
  globalThis.__cbCrewDuty = crewDuty
  globalThis.__cbSplitExport = splitExportByMonth
  globalThis.__cbLabelDate = labelDate
  globalThis.__cbSinceOk = sinceOk
  globalThis.__cbListPageUrl = listPageUrl
  globalThis.__cbExportIndex = exportIndex
  globalThis.__cbExportId = exportId
  globalThis.__cbExportParams = exportParams
  globalThis.__cbLooksLikeExport = looksLikeExport
  globalThis.__cbParseRow = parseRow
  globalThis.__cbPickOfp = pickOfp
  globalThis.__cbInMonth = inMonth
  globalThis.__cbSplitLabel = splitLabel
  globalThis.__cbAlreadySent = alreadySent
  if (typeof document === 'undefined') return

  const cfg = globalThis.__cbCvr || {}
  if (location.hostname !== 'cvr.batikair.com.my') { alert('Open cvr.batikair.com.my (Voyage Reports) first, then tap the bookmark again.'); return }
  if (!cfg.api || !cfg.code) { alert('This bookmark is incomplete. Copy it again from SuperApp → Settings → Cloud Sync.'); return }

  const now = new Date()
  const monthName = now.toLocaleString('en', { month: 'long', year: 'numeric' }).toUpperCase()
  const MON3 = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
  const periodName = cfg.since ? `SINCE ${cfg.since.slice(8)} ${MON3[+cfg.since.slice(5, 7) - 1]} ${cfg.since.slice(0, 4)}` : monthName
  const TITLE = cfg.since ? '· BACKFILL' : '· SEND OFP'
  const parseRows = els => els.map(row => parseRow(
    [...row.querySelectorAll('[onclick],[href]')].map(e => e.getAttribute('onclick') || e.getAttribute('href')).join(' '),
    row.textContent)).filter(Boolean)
  const selected = label => (cfg.since ? sinceOk(label, cfg.since, now) : inMonth(label, now))
  // The flights to send (one row per report and sector: a report can hold more than one sector) and the rows that cannot be sent.
  // A row with no readable date is kept in the second list: it cannot be told apart from the wanted ones.
  let flights = [], skipped = []
  function setRows(rows) {
    flights = rows.filter(r => !r.skip && selected(r.label)).filter((f, i, a) => a.findIndex(x => x.reportId === f.reportId && x.sector === f.sector) === i)
    skipped = rows.filter(r => r.skip && (!labelDate(r.label) || selected(r.label))).filter((s, i, a) => a.findIndex(x => x.label === s.label) === i)
  }
  setRows(parseRows([...document.querySelectorAll('.roster-item')]))
  // A backfill reads every page of the flight list itself (newest first) down to `since`, stopping at an empty page, a page that
  // repeats the last one (a page number past the end can answer with the last page again) or the 40-page limit.
  async function loadPages() {
    const all = []
    let lastFirst = ''
    for (let n = 1; n <= 40; n++) {
      const r = await fetch(listPageUrl(location.href, n), { headers: { Accept: 'text/html, */*' } })
      if (!r.ok) throw new Error(`CVR answered ${r.status} for page ${n} of the flight list.`)
      const els = [...new DOMParser().parseFromString(await r.text(), 'text/html').querySelectorAll('.roster-item')]
      if (!els.length) {
        if (n === 1) throw new Error('The flight list did not come back. Your CVR login may have expired: reload this page, sign in, then tap the bookmark again.')
        break
      }
      const rows = parseRows(els)
      const first = rows[0]?.label || ''
      if (n > 1 && first === lastFirst) break
      lastFirst = first
      all.push(...rows)
      const oldest = rows.map(x => labelDate(x.label)).filter(Boolean).sort()[0]
      if (oldest && oldest < cfg.since) break
    }
    return all
  }

  // ── The panel. It lives on CVR's page, so it brings its own CSS, scoped under #cb-cvr and written out in full
  // (CVR's own button/font rules must not leak in). Colours are SuperApp's dark theme tokens. ──
  const CSS = `
    #cb-cvr, #cb-cvr * { box-sizing: border-box; margin: 0; letter-spacing: normal; text-transform: none; text-align: left; }
    #cb-cvr {
      --s1:#141a2e; --s2:#1b2340; --mint:#3FE0C5; --blue:#3B8DFF; --grad:linear-gradient(135deg,#3FE0C5 0%,#3B8DFF 55%,#5B6BFF 100%);
      --ink:#e8ecf5; --dim:#9aa5c0; --line:rgba(255,255,255,.1); --line2:rgba(255,255,255,.16); --green:#4ade80; --yellow:#fcd34d; --red:#f87171;
      --sp:cubic-bezier(.34,1.56,.64,1); --ea:cubic-bezier(.22,1,.36,1); --edge:#03050b; --pedge:color-mix(in srgb,var(--blue) 50%,#000);
      position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); z-index:2147483647; width:34px; height:34px; display:flex; flex-direction:column; overflow:hidden; border-radius:17px;
      font:400 12px/1.4 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; color:var(--ink);
      background:var(--grad) top/100% 2px no-repeat, linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px) 0 0/24px 24px,
        linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px) 0 0/24px 24px, color-mix(in srgb,var(--s1) 93%,transparent);
      backdrop-filter:blur(18px) saturate(170%); -webkit-backdrop-filter:blur(18px) saturate(170%);
      border:1px solid var(--line2);
      box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 2px 4px rgba(0,0,0,.25),0 22px 50px rgba(0,0,0,.45);
      transition:width .7s var(--sp),height .7s var(--sp),top .7s var(--ea),transform .7s var(--ea),border-radius .5s var(--ea),box-shadow .5s var(--ea),opacity .3s var(--ea) .4s;
    }
    #cb-cvr.gone { opacity:0; pointer-events:none; }
    #cb-cvr.open { width:min(376px, calc(100vw - 20px)); height:min(560px, calc(100vh - 40px)); height:min(560px, calc(100dvh - 40px)); border-radius:4px;
      box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 2px 4px rgba(0,0,0,.25),0 22px 50px rgba(0,0,0,.45),0 0 40px color-mix(in srgb,var(--mint) 12%,transparent); }
    #cb-cvr.mini { top:14px; transform:translate(-50%,0); width:min(272px, calc(100vw - 20px)); height:34px; border-radius:17px; background:var(--grad) top/100% 2px no-repeat, rgba(4,7,14,.96); }
    #cb-cvr .hd { flex:none; display:flex; align-items:center; gap:10px; height:34px; padding:0 9px; white-space:nowrap; }
    #cb-cvr.open .hd { height:40px; border-bottom:1px solid var(--line); }
    #cb-cvr .dot { flex:none; width:16px; height:16px; border-radius:50%; background:var(--grad); box-shadow:0 0 12px color-mix(in srgb,var(--mint) 65%,transparent); }
    #cb-cvr .dot.warn { background:var(--yellow); box-shadow:0 0 12px rgba(252,211,77,.6); }
    #cb-cvr .dot.bad { background:var(--red); box-shadow:0 0 12px rgba(248,113,113,.6); }
    #cb-cvr .ttl { flex:1; min-width:0; display:flex; align-items:baseline; gap:9px; opacity:0; overflow:hidden; text-overflow:ellipsis; font-size:12px; color:var(--ink); transition:opacity .4s var(--ea) .25s; }
    #cb-cvr.open .ttl, #cb-cvr.mini .ttl { opacity:1; }
    #cb-cvr .wm { font:800 16px/1 'Tourney', system-ui, sans-serif; letter-spacing:.08em; color:var(--mint); }
    @supports ((-webkit-background-clip:text) or (background-clip:text)) { #cb-cvr .wm { background:var(--grad); -webkit-background-clip:text; background-clip:text; color:transparent; } }
    #cb-cvr .sub { font-size:11px; letter-spacing:.2em; color:var(--dim); }
    #cb-cvr .x { flex:none; width:24px; height:24px; padding:0; border-radius:4px; border:1px solid var(--line2); background:var(--s2); box-shadow:0 2px 0 var(--edge); color:var(--dim); cursor:pointer;
      font-family:inherit; font-size:14px; line-height:1; display:flex; align-items:center; justify-content:center; opacity:0; transition:transform .35s var(--sp),border-color .15s,color .15s,opacity .3s .3s; }
    #cb-cvr.open .x, #cb-cvr.mini .x { opacity:1; }
    #cb-cvr .x:hover { border-color:var(--mint); color:var(--mint); }
    #cb-cvr .x.cl:hover { border-color:var(--red); color:var(--red); }
    #cb-cvr .x:active { transform:translateY(2px); box-shadow:0 0 0 var(--edge); }
    #cb-cvr .stack { flex:1; min-height:0; display:flex; flex-direction:column; opacity:0; transition:opacity .4s var(--ea) .3s; }
    #cb-cvr.open .stack { opacity:1; }
    #cb-cvr .top { flex:none; padding:12px 12px 0; }
    #cb-cvr .top:empty, #cb-cvr .foot:empty { display:none; }
    #cb-cvr .list { flex:1; min-height:0; overflow-y:auto; padding:2px 12px 4px; scrollbar-width:thin; scrollbar-color:rgba(255,255,255,.22) transparent;
      -webkit-mask-image:linear-gradient(to bottom,transparent 0,#000 8px,#000 calc(100% - 12px),transparent 100%); mask-image:linear-gradient(to bottom,transparent 0,#000 8px,#000 calc(100% - 12px),transparent 100%); }
    #cb-cvr .list::-webkit-scrollbar { width:6px; }
    #cb-cvr .list::-webkit-scrollbar-thumb { background:rgba(255,255,255,.22); border-radius:3px; }
    #cb-cvr .foot { flex:none; padding:8px 12px 14px; border-top:1px solid var(--line); }
    #cb-cvr .sec { display:flex; align-items:center; gap:10px; margin-bottom:10px; font-size:11px; letter-spacing:.2em; color:var(--mint); white-space:nowrap; }
    #cb-cvr .sec i { flex:1; height:1px; background:var(--line2); }
    #cb-cvr .sec span:last-child { color:var(--dim); letter-spacing:.12em; }
    #cb-cvr .segs { display:flex; gap:3px; margin-bottom:10px; }
    #cb-cvr .seg { position:relative; flex:1; min-width:3px; height:6px; border-radius:1px; background:rgba(255,255,255,.1); overflow:hidden; transition:background .4s var(--ea),box-shadow .4s var(--ea); }
    #cb-cvr .seg.on { background:var(--mint); box-shadow:0 0 10px color-mix(in srgb,var(--mint) 70%,transparent); }
    #cb-cvr .seg.skip { background:#5d6a8f; }
    #cb-cvr .seg.dry { background:var(--yellow); }
    #cb-cvr .seg.fail { background:var(--red); box-shadow:0 0 10px rgba(248,113,113,.6); }
    #cb-cvr .seg.cur::after { content:""; position:absolute; inset:0; background:linear-gradient(90deg,transparent,rgba(63,224,197,.9),transparent); transform:translateX(-100%); animation:cbsw 1s linear infinite; }
    @keyframes cbsw { to { transform:translateX(100%); } }
    @keyframes cbri { from { opacity:0; transform:translateY(14px) scale(.97); } }
    @keyframes cbpop { 0% { transform:scale(.4); opacity:0; } 100% { transform:scale(1); opacity:1; } }
    @keyframes cbspin { to { transform:rotate(360deg); } }
    @keyframes cbrp { to { transform:scale(1); opacity:0; } }
    #cb-cvr .row { position:relative; overflow:hidden; display:flex; align-items:center; gap:10px; padding:8px 10px 8px 14px; margin-bottom:6px; border-radius:4px;
      background:color-mix(in srgb,var(--s2) 70%,transparent); border:1px solid var(--line); box-shadow:inset 0 1px 0 rgba(255,255,255,.05); animation:cbri .55s var(--sp) backwards; }
    #cb-cvr .row::before { content:""; position:absolute; left:0; top:0; bottom:0; width:3px; background:var(--line2); transition:background .3s; }
    #cb-cvr .row[data-k=run]::before { background:var(--mint); }
    #cb-cvr .row[data-k=ok]::before { background:var(--green); }
    #cb-cvr .row[data-k=dry]::before { background:var(--yellow); }
    #cb-cvr .row[data-k=skip]::before { background:#5d6a8f; }
    #cb-cvr .row[data-k=fail]::before { background:var(--red); }
    #cb-cvr .ic { flex:none; width:20px; height:20px; border-radius:4px; display:flex; align-items:center; justify-content:center; font-size:12px; border:1px solid var(--line2); color:var(--dim); }
    #cb-cvr .ic[data-s=run] { border:2px solid rgba(63,224,197,.25); border-top-color:var(--mint); border-radius:50%; animation:cbspin .8s linear infinite; }
    #cb-cvr .ic[data-s=ok] { background:color-mix(in srgb,var(--green) 16%,transparent); border-color:color-mix(in srgb,var(--green) 50%,transparent); color:var(--green); animation:cbpop .45s var(--sp); }
    #cb-cvr .ic[data-s=dry] { background:color-mix(in srgb,var(--yellow) 14%,transparent); border-color:color-mix(in srgb,var(--yellow) 50%,transparent); color:var(--yellow); animation:cbpop .45s var(--sp); }
    #cb-cvr .ic[data-s=skip] { background:rgba(255,255,255,.06); animation:cbpop .45s var(--sp); }
    #cb-cvr .ic[data-s=fail] { background:color-mix(in srgb,var(--red) 16%,transparent); border-color:color-mix(in srgb,var(--red) 50%,transparent); color:var(--red); animation:cbpop .45s var(--sp); }
    #cb-cvr .rt { flex:1; min-width:0; line-height:1.35; }
    #cb-cvr .rt b { display:block; font-weight:500; font-size:13px; letter-spacing:.06em; color:var(--ink); }
    #cb-cvr .rt span { display:block; font-size:11px; color:var(--dim); letter-spacing:.1em; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    #cb-cvr .rt .why { white-space:normal; letter-spacing:.02em; margin-top:2px; color:var(--red); overflow-wrap:anywhere; }
    #cb-cvr .rt .why.warn { color:var(--yellow); }
    #cb-cvr .rt .why.info { color:var(--dim); }
    #cb-cvr .tgs { flex:none; display:flex; flex-direction:column; align-items:flex-end; gap:4px; }
    #cb-cvr .tgs .tg { font-size:10px; padding:2px 6px; display:inline-flex; align-items:center; gap:6px; }
    #cb-cvr .tg.cb-busy { color:var(--mint); border-color:color-mix(in srgb,var(--mint) 35%,transparent); }
    #cb-cvr .tg .sp { width:9px; height:9px; border-radius:50%; border:1.5px solid rgba(63,224,197,.25); border-top-color:var(--mint); animation:cbspin .8s linear infinite; }
    #cb-cvr .tg { flex:none; font-size:11px; letter-spacing:.08em; padding:2px 7px; border-radius:4px; border:1px solid var(--line2); color:var(--dim); }
    #cb-cvr .tg.ok { color:var(--mint); border-color:color-mix(in srgb,var(--mint) 40%,transparent); background:color-mix(in srgb,var(--mint) 9%,transparent); }
    #cb-cvr .tg.warn { color:var(--yellow); border-color:color-mix(in srgb,var(--yellow) 40%,transparent); background:color-mix(in srgb,var(--yellow) 9%,transparent); }
    #cb-cvr .tg.bad { color:var(--red); border-color:color-mix(in srgb,var(--red) 40%,transparent); background:color-mix(in srgb,var(--red) 9%,transparent); }
    #cb-cvr .sum { animation:cbri .6s var(--sp); }
    #cb-cvr .tiles { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; }
    #cb-cvr .tile { position:relative; overflow:hidden; padding:12px 6px 9px; text-align:center; border-radius:4px; background:color-mix(in srgb,var(--s2) 70%,transparent); border:1px solid var(--line); box-shadow:inset 0 1px 0 rgba(255,255,255,.06); }
    #cb-cvr .tile * { text-align:center; }
    #cb-cvr .tile.g::before { content:""; position:absolute; left:0; right:0; top:0; height:2px; background:var(--grad); }
    #cb-cvr .tile b { display:block; font-size:26px; font-weight:500; line-height:1.1; font-variant-numeric:tabular-nums; color:var(--ink); }
    #cb-cvr .tile span { font-size:11px; letter-spacing:.18em; color:var(--dim); }
    #cb-cvr .tile.g b { color:var(--mint); text-shadow:0 0 14px color-mix(in srgb,var(--mint) 55%,transparent); }
    #cb-cvr .tile.r b { color:var(--red); }
    #cb-cvr .note { font-size:11px; color:var(--dim); line-height:1.55; margin-top:10px; letter-spacing:.03em; }
    #cb-cvr .acts { display:flex; gap:8px; margin-top:12px; }
    #cb-cvr .btn { position:relative; overflow:hidden; flex:1; padding:9px 8px; border-radius:4px; border:1px solid var(--line2); background:var(--s2); color:var(--ink); cursor:pointer; box-shadow:0 2px 0 var(--edge),0 1px 3px rgba(0,0,0,.3);
      font:400 12px/1.2 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; letter-spacing:.1em; text-align:center;
      transition:transform .45s var(--sp),box-shadow .3s var(--ea),border-color .15s,color .15s,background .15s; }
    #cb-cvr .btn:hover { transform:translateY(-1px); border-color:var(--blue); box-shadow:0 2px 0 var(--edge),0 6px 18px rgba(0,0,0,.3); }
    #cb-cvr .btn:active { transform:translateY(2px); box-shadow:0 0 0 var(--edge); }
    #cb-cvr .btn.pri { border-color:transparent; color:#0a1020; font-weight:700; background:var(--grad); box-shadow:0 2px 0 var(--pedge),0 1px 3px rgba(0,0,0,.3); }
    #cb-cvr .btn.pri:hover { border-color:transparent; filter:brightness(1.08); box-shadow:0 2px 0 var(--pedge),0 6px 22px color-mix(in srgb,var(--mint) 22%,transparent); }
    #cb-cvr .btn.pri:active { box-shadow:0 0 0 var(--pedge); }
    #cb-cvr .cdf { position:absolute; inset:0; background:color-mix(in srgb,var(--mint) 22%,transparent); transform-origin:left center; transition:transform 5s linear; }
    #cb-cvr .cdf.run { transform:scaleX(0); }
    #cb-cvr .cdl { position:relative; display:inline-flex; gap:8px; justify-content:center; }
    #cb-cvr .cdn { display:inline-block; min-width:1.2em; font-weight:500; text-align:center; }
    #cb-cvr .cdn.tick { animation:cbtk .3s var(--sp); }
    @keyframes cbtk { from { transform:scale(1.6); opacity:.3; } }
    #cb-cvr .rip { position:absolute; border-radius:50%; pointer-events:none; transform:scale(0); background:color-mix(in srgb,var(--mint) 30%,transparent); animation:cbrp .8s var(--ea) forwards; }
    #cb-cvr .card { text-align:center; padding:14px 8px 4px; animation:cbri .6s var(--sp); --c:var(--yellow); }
    #cb-cvr .card.r { --c:var(--red); }
    #cb-cvr .card * { text-align:center; }
    #cb-cvr .card .big { width:52px; height:52px; margin:0 auto 12px; border-radius:4px; display:flex; align-items:center; justify-content:center; font-size:22px; color:var(--c);
      background:color-mix(in srgb,var(--c) 10%,transparent); border:1px solid color-mix(in srgb,var(--c) 45%,transparent); box-shadow:0 0 28px color-mix(in srgb,var(--c) 22%,transparent); }
    #cb-cvr .card p { font-size:12px; letter-spacing:.14em; color:var(--ink); margin-bottom:5px; }
    #cb-cvr .card small { display:block; font-size:11px; color:var(--dim); line-height:1.55; overflow-wrap:anywhere; }
    #cb-cvr .cant { margin-top:12px; padding-top:10px; border-top:1px solid var(--line); font-size:11px; line-height:1.55; color:var(--dim); overflow-wrap:anywhere; }
    #cb-cvr .cant b { display:block; font-weight:500; letter-spacing:.14em; color:var(--yellow); margin-bottom:2px; }
    @media (prefers-reduced-motion: reduce) { #cb-cvr, #cb-cvr * { animation-duration:.01ms !important; transition-duration:.01ms !important; } }`
  document.getElementById('cb-cvr-css')?.remove()
  const style = document.createElement('style')
  style.id = 'cb-cvr-css'
  style.textContent = CSS
  document.head.appendChild(style)
  if (!document.getElementById('cb-cvr-font')) {
    const font = document.createElement('link')
    font.id = 'cb-cvr-font'
    font.rel = 'stylesheet'
    font.href = 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Tourney:wght@800&display=swap'
    document.head.appendChild(font)
  }

  const h = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e }
  const sleep = (ms) => new Promise(r => setTimeout(r, ms))

  document.getElementById('cb-cvr')?.remove()
  const box = h('div')
  box.id = 'cb-cvr'
  const dot = h('span', 'dot')
  const ttl = h('span', 'ttl')
  const x = h('button', 'x', '–')
  x.setAttribute('aria-label', 'Minimise')
  // CLOSE shrinks the panel back to the dot and removes it for good. Closing while sending stops the flights
  // not yet started (a flight already in flight finishes; what was sent stays in the inbox).
  let closed = false, cdTimer
  const dismiss = () => {
    if (closed) return
    closed = true
    clearInterval(cdTimer)
    box.classList.remove('open', 'mini')
    box.classList.add('gone')
    setTimeout(() => box.remove(), 800)
  }
  const hd = h('div', 'hd')
  hd.append(dot, ttl, x)
  // Fixed size, centred in the window: the header, the progress (top) and the summary (foot) stay put; only the list scrolls.
  const top = h('div', 'top')
  const rowsEl = h('div')               // what a (re)run fills; the "cannot send" list stays below it
  const list = h('div', 'list')
  list.appendChild(rowsEl)
  const foot = h('div', 'foot')
  const stack = h('div', 'stack')
  stack.append(top, list, foot)
  box.append(hd, stack)
  document.body.appendChild(box)

  // The header: SUPERAPP wordmark + what it is doing, or (minimised) the short result. `tone`: '' | 'warn' | 'bad'.
  const state = { sub: TITLE, pill: 'sending…', tone: '' }
  function paint() {
    dot.className = 'dot' + (state.tone ? ' ' + state.tone : '')
    ttl.replaceChildren(...(box.classList.contains('mini')
      ? [h('span', '', state.pill)]
      : [h('span', 'wm', 'SUPERAPP'), h('span', 'sub', state.sub)]))
  }
  const set = (sub, pill, tone = '') => { Object.assign(state, { sub, pill, tone }); paint() }
  x.onclick = () => {
    const mini = box.classList.toggle('mini')
    box.classList.toggle('open', !mini)
    x.textContent = mini ? '+' : '–'
    x.setAttribute('aria-label', mini ? 'Open' : 'Minimise')
    paint()
  }
  paint()
  setTimeout(() => box.classList.add('open'), 200)   // dot → panel

  function ripple(e) {
    const b = e.currentTarget, q = b.getBoundingClientRect(), s = Math.max(q.width, q.height) * 2.2, d = h('span', 'rip')
    d.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - q.left - s / 2}px;top:${e.clientY - q.top - s / 2}px`
    b.appendChild(d)
    setTimeout(() => d.remove(), 800)
  }
  const btn = (label, cls, onclick) => { const b = h('button', 'btn ' + cls, label); b.onpointerdown = ripple; b.onclick = onclick; return b }
  const acts = (...b) => { const a = h('div', 'acts'); a.append(...b); return a }
  const close = () => btn('CLOSE', '', dismiss)
  // CLOSE that drains over 5 s and then closes the panel; a tap anywhere on the panel closes it at once.
  function countdownClose() {
    const b = btn('', 'pri', dismiss)
    const fill = h('i', 'cdf'), num = h('span', 'cdn', '5'), lab = h('span', 'cdl')
    lab.append('CLOSE', num)
    b.append(fill, lab)
    let left = 5
    setTimeout(() => fill.classList.add('run'), 60)
    cdTimer = setInterval(() => {
      if (--left <= 0) return dismiss()
      num.textContent = left
      num.classList.remove('tick'); void num.offsetWidth; num.classList.add('tick')
    }, 1000)
    box.addEventListener('click', dismiss, { once: true })
    return b
  }
  const count = (e, to) => { let i = 0; e.textContent = 0; if (!to) return; const t = setInterval(() => { e.textContent = ++i; if (i >= to) clearInterval(t) }, 120) }

  // A message card in the list (nothing to send, login expired, SuperApp unreachable), its buttons in the foot.
  // `keep`: add it under the rows already shown instead of replacing them.
  function card(tone, glyph, title, text, buttons, keep) {
    const c = h('div', 'card' + (tone === 'bad' ? ' r' : ''))
    c.append(h('div', 'big', glyph), h('p', '', title), h('small', '', text))
    if (keep) rowsEl.appendChild(c)
    else { top.replaceChildren(); rowsEl.replaceChildren(c) }
    foot.replaceChildren(acts(...buttons))
    list.scrollTop = list.scrollHeight
  }

  // Rows that cannot be sent, newest first as on the page: why, and what the row's buttons call.
  function showSkipped() {
   if (skipped.length) {
    const sk = h('div', 'cant')
    sk.appendChild(h('b', '', `CANNOT SEND (${skipped.length})`))
    skipped.slice(0, 6).forEach(s => sk.appendChild(h('div', '', `${s.label}: ${s.skip}. ${s.has.length ? `Row has: ${s.has.join(', ')}` : 'Row has no buttons'}.`)))
    if (skipped.length > 6) sk.appendChild(h('div', '', `…and ${skipped.length - 6} more`))
    list.appendChild(sk)
   }
  }
  if (!cfg.since) showSkipped()

  // An expired login answers with the sign-in page (HTML, status 200) instead of the data. Expired / refused logins
  // stop the whole run (`fatal`): every other flight would fail the same way.
  const fatal = (e) => Object.assign(e, { fatal: true })
  const RELOGIN = 'CVR did not answer with flight plan data. Your CVR login may have expired: reload this page, sign in, then tap the bookmark again.'
  // A refused request: the status and the start of what CVR said, short enough to read here.
  const refused = async (r) => {
    const said = (await r.text().catch(() => '')).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140)
    const e = new Error(`CVR answered ${r.status}${said ? `: ${said}` : '.'}` + (r.status === 401 || r.status === 403 ? ' Reload this page, sign in again, then retry.' : ''))
    return r.status === 401 || r.status === 403 ? fatal(e) : e
  }
  const getJson = async (url) => {
    const r = await fetch(url, { headers: { Accept: 'application/json, text/plain, */*' } })
    if (!r.ok) throw await refused(r)
    return r.json().catch(() => { throw fatal(new Error(RELOGIN)) })
  }

  // What SuperApp's inbox holds now: [{ id, label, sentAt }].
  async function listInbox() {
    const r = await fetch(`${cfg.api}/api/dutylog-sync?` + new URLSearchParams({ code: cfg.code, kind: 'ofp' }))
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(`SuperApp refused the list (${r.status}): ${d.error || ''}`)
    return d.items || []
  }

  // One flight: find its OFP, skip it if the inbox has that OFP number, else download and send it.
  // Returns { kind: 'sent' | 'dry' | 'skip', ofpNo, revised, warn }; throws with the reason when it cannot.
  async function sendFlight(f, inbox) {
    const d = await getJson('/VoyageReports/FlightPlanFiles?' + new URLSearchParams({ reportId: f.reportId, sector: f.sector }))
    let picked
    // CVR's answer carries its own `message`: when nothing can be taken, show that too.
    try { picked = pickOfp(d.archives, f.sector) } catch (e) { throw new Error(e.message + (d.message ? ` CVR says: ${String(d.message).slice(0, 140)}` : '')) }
    const { archive, file, ofpNo, unsure } = picked
    if (alreadySent(inbox, f, ofpNo)) return { kind: 'skip', ofpNo }
    const revised = inbox.some(i => i.id === inboxId(f))   // the inbox has this flight with an older OFP
    const label = f.label + (ofpNo ? ` · OFP ${ofpNo}` : '')
    const r = await fetch('/VoyageReports/FlightPlanFile?' + new URLSearchParams({ reportId: f.reportId, key: archive.objectKey, entry: file.path }), { headers: { Accept: '*/*' } })
    if (!r.ok) throw await refused(r)
    const text = await r.text()
    if (!/<FlightPlan/.test(text)) throw /<html|<!doctype/i.test(text.slice(0, 500)) ? fatal(new Error(RELOGIN)) : new Error('That file was not an XmlOFP.')
    const warn = unsure ? 'CVR did not mark this package as this sector: check the flight on the OFP card.' : ''
    if (cfg.dry) return { kind: 'dry', ofpNo, revised, warn, kb: Math.round(text.length / 1024) }
    const s = await fetch(`${cfg.api}/api/dutylog-sync?` + new URLSearchParams({ code: cfg.code, kind: 'ofp', id: inboxId(f), label }), {
      method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: text,
    })
    if (!s.ok) throw new Error(`SuperApp refused it (${s.status}): ${(await s.json().catch(() => ({}))).error || ''}`)
    return { kind: 'sent', ofpNo, revised, warn }
  }

  // The month's reports export: asked for the way the page's Export button does (a POST with its anti-forgery token),
  // then sent to the actual-data inbox. Returns { kind: 'sent' | 'dry', flights } or throws with the reason.
  async function sendActual() {
    const el = id => document.getElementById(id)
    const tokenEl = document.querySelector('input[name="__RequestVerificationToken"]') || document.querySelector('meta[name="__RequestVerificationToken"]')
    const start = el('startDate')
    const page = {
      token: tokenEl ? tokenEl.value || tokenEl.content : '',
      isoDates: !!start && (start.type === 'date' || /^\d{4}-\d{2}-\d{2}$/.test(start.value)),
      filters: Object.fromEntries(EXPORT_FILTERS.map(k => [k, el(k)?.value || ''])),
    }
    const r = await fetch('/VoyageReports/Export', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'text/csv, */*' }, body: exportParams(page, now, cfg.since).toString(),
    })
    if (!r.ok) throw await refused(r)
    const text = await r.text()
    if (!looksLikeExport(text)) throw /<html|<!doctype/i.test(text.slice(0, 500)) ? fatal(new Error(RELOGIN)) : new Error('CVR did not answer with the reports file.')
    const flights = Math.max(0, text.split(/\r?\n/).filter(Boolean).length - 1)
    const index = exportIndex(text)
    if (cfg.dry) return { kind: 'dry', flights, index, kb: Math.round(text.length / 1024) }
    // One entry a month (`export-YYYY-MM`): this month's whole file, or for a backfill the file cut by the month of each flight.
    const cut = cfg.since ? splitExportByMonth(text).filter(x => x.ym) : []
    const pieces = cut.length ? cut : [{ ym: exportId(now).slice(7), text }]
    for (const piece of pieces) {
      const s = await fetch(`${cfg.api}/api/dutylog-sync?` + new URLSearchParams({ code: cfg.code, kind: 'actual', id: `export-${piece.ym}`, label: `REPORTS ${piece.ym}` }), {
        method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: piece.text,
      })
      if (!s.ok) throw new Error(`SuperApp refused it (${s.status}): ${(await s.json().catch(() => ({}))).error || ''}`)
    }
    return { kind: 'sent', flights, index }
  }

  // One flight's duty report and end times, as the pilot filed them: its report page's crew table (a GET, the same as the page's details
  // button). Returns { report, end } or null: a page it cannot read only means no duty times for that flight, it never fails the run.
  async function readDuty(f) {
    try {
      const r = await fetch('/VoyageReports/Details?' + new URLSearchParams({ reportId: f.reportId }), { headers: { Accept: 'text/html, */*' } })
      return r.ok ? crewDuty(await r.text()) : null
    } catch (_) { return null }
  }

  // One flight's row in the list: the flight, and two chips (OFP and ACTUAL) that each spin until their own result. The row's icon
  // spins until both are in, then shows the OFP's outcome (or a failure of either). Returns { ofp(kind, tag, why, warn), act(kind, tag) }.
  function flightRow(f) {
    const p = splitLabel(f.label)
    const row = h('div', 'row')
    row.dataset.k = 'run'
    const ic = h('span', 'ic')
    ic.dataset.s = 'run'
    const rt = h('div', 'rt')
    rt.append(h('b', '', p.flight), h('span', '', [p.route, p.date].filter(Boolean).join(' · ')))
    const tgs = h('div', 'tgs')
    const chip = label => { const t = h('span', 'tg cb-busy'); t.append(h('i', 'sp'), label); tgs.appendChild(t); return t }
    const tOfp = chip('OFP'), tAct = chip('ACTUAL')
    row.append(ic, rt, tgs)
    rowsEl.appendChild(row)
    list.scrollTop = list.scrollHeight
    const got = {}
    const settle = (key, t, kind, tag) => {
      got[key] = kind
      t.className = 'tg ' + ({ ok: 'ok', dry: 'warn', fail: 'bad' }[kind] || '')
      t.textContent = tag
      if (got.ofp && got.act) {
        const k = got.ofp === 'fail' || got.act === 'fail' ? 'fail' : got.ofp
        row.dataset.k = ic.dataset.s = k
        ic.textContent = { ok: '✓', dry: '✓', skip: '–', fail: '✕' }[k]
      }
      list.scrollTop = list.scrollHeight
    }
    return {
      ofp: (kind, tag, why = '', warn = false) => {
        settle('ofp', tOfp, kind, tag)
        if (why) rt.appendChild(h('span', 'why' + (warn === 'info' ? ' info' : warn ? ' warn' : ''), why))
      },
      act: (kind, tag) => settle('act', tAct, kind, tag),
    }
  }

  let pagesRead = false
  async function start() {
    rowsEl.replaceChildren()
    top.replaceChildren()
    foot.replaceChildren()
    set(TITLE, 'sending…')
    if (cfg.since && !pagesRead) {
      set(TITLE, 'reading the flight list…')
      top.append(h('div', 'sec', h('span', '', 'READING THE FLIGHT LIST…')))
      foot.replaceChildren(acts(close()))
      try { setRows(await loadPages()) } catch (e) {
        if (closed) return
        card('bad', '⚠', 'FLIGHT LIST NOT READ', e.message, [close(), btn('TRY AGAIN', 'pri', start)])
        set('· NOT SENT', 'not sent', 'bad')
        return
      }
      if (closed) return
      pagesRead = true
      list.querySelector('.cant')?.remove()
      showSkipped()
      top.replaceChildren()
    }
    if (!flights.length) {
      card('warn', '∅', `NO FLIGHTS ${cfg.since ? '' : 'DATED '}${periodName}`, cfg.since ? 'The flight list has no flight from that date on.' : `Open Voyage Reports, make sure ${monthName.charAt(0) + monthName.slice(1).toLowerCase()} is listed, then tap the bookmark again.`, [close()])
      set(TITLE, 'nothing to send', 'warn')
      return
    }
    const sec = h('div', 'sec')
    const cnt = h('span', '', `0 / ${flights.length}`)
    sec.append(h('span', '', periodName), h('i'), cnt)
    const segsEl = h('div', 'segs')
    flights.forEach(() => segsEl.appendChild(h('div', 'seg')))
    top.append(sec, segsEl)
    foot.replaceChildren(acts(close()))   // while sending: stops the flights not yet started

    let inbox = []
    try { inbox = await listInbox() } catch (e) {
      // A dry run sends nothing, so it can go on without the list.
      if (closed) return
      if (!cfg.dry) {
        card('bad', '⚠', 'NOT SENT', e.message, [close(), btn('TRY AGAIN', 'pri', start)])
        set('· NOT SENT', 'not sent', 'bad')
        return
      }
    }
    const n = { sent: 0, dry: 0, skip: 0, fail: 0 }
    const segs = [...segsEl.children]
    // The month's reports export goes up once, from the start, while the first flight's OFP is fetched. Each row's ACTUAL chip
    // then says whether ITS flight is in that export.
    const exportP = sendActual().then(r => ({ r }), e => ({ e }))
    let inExport = 0
    const duties = []   // { ofpNo, flight, report, end } of the flights whose report page could be read
    for (let i = 0; i < flights.length; i++) {
      if (closed) return
      const f = flights[i]
      if (cfg.since && i) await new Promise(res => setTimeout(res, 350))   // a backfill is paced: the server takes 60 requests a minute
      if (closed) return
      const show = flightRow(f)
      segs[i].classList.add('cur')
      let r, err
      const dutyP = readDuty(f)   // beside the OFP: the report page is read while the flight plan is fetched
      try { r = await sendFlight(f, inbox) } catch (e) { err = e }
      if (closed) return
      segs[i].classList.remove('cur')
      if (err) {
        n.fail++
        show.ofp('fail', 'FAILED', err.fatal ? 'Login expired.' : err.message)
        segs[i].classList.add('fail')
      } else {
        n[r.kind]++
        const tag = (r.revised ? '↻ ' : '') + (r.ofpNo ? `OFP ${r.ofpNo}` : r.kind === 'dry' ? 'READ' : 'SENT')
        show.ofp(r.kind === 'sent' ? 'ok' : r.kind, tag, r.kind === 'dry' ? `${r.kb} kB read, not sent.${r.warn ? ' ' + r.warn : ''}` : r.warn, true)
        segs[i].classList.add({ sent: 'on', dry: 'dry', skip: 'skip' }[r.kind])
      }
      {
        const [ex, duty] = await Promise.all([exportP, dutyP, new Promise(res => setTimeout(res, 450))])   // the chip spins at least a moment
        if (closed) return
        if (duty && r?.ofpNo) duties.push({ ofpNo: r.ofpNo, flight: splitLabel(f.label).flight, date: labelDate(f.label), ...duty })
        const has = ex.r && r?.ofpNo ? ex.r.index[r.ofpNo] : undefined   // true: has times, false: listed without times, undefined: not listed
        if (ex.e) show.act('fail', 'FAILED')
        else if (!r?.ofpNo) show.act('skip', 'NO OFP')
        else if (has === true) { inExport++; show.act(ex.r.kind === 'dry' ? 'dry' : 'ok', 'ACTUAL ✓') }
        else show.act('skip', has === false ? 'NO TIMES' : 'NOT YET')
      }
      cnt.textContent = `${i + 1} / ${flights.length}`
      state.pill = `${i + 1} / ${flights.length}`
      paint()
      if (err?.fatal) {
        card('bad', '⚠', 'YOUR CVR LOGIN EXPIRED', 'Reload this page, sign in, then tap the bookmark again.', [close(), btn('RELOAD PAGE', 'pri', () => location.reload())], true)
        set('· NOT SENT', 'login expired', 'bad')
        return
      }
    }

    // The export's own outcome: a failure counts as one failed; a login that expired stops here like it does for a flight.
    const ex = await exportP
    if (closed) return
    if (ex.e) {
      n.fail++
      if (ex.e.fatal) {
        card('bad', '⚠', 'YOUR CVR LOGIN EXPIRED', 'Reload this page, sign in, then tap the bookmark again.', [close(), btn('RELOAD PAGE', 'pri', () => location.reload())], true)
        set('· NOT SENT', 'login expired', 'bad')
        return
      }
    }

    // The duty times go up as one `duty-YYYY-MM` entry per month of flights (by OFP number); an upload that fails counts as one failed.
    let dutyErr = null
    if (duties.length && !cfg.dry) {
      const months = new Map()
      for (const d of duties) { const ym = (d.date || isoDay(now)).slice(0, 7); months.set(ym, [...(months.get(ym) || []), d]) }
      try {
        for (const [ym, list_] of months) {
          const d = await fetch(`${cfg.api}/api/dutylog-sync?` + new URLSearchParams({ code: cfg.code, kind: 'actual', id: `duty-${ym}`, label: `DUTY ${ym}` }), {
            method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ v: 1, flights: list_ }),
          })
          if (!d.ok) throw new Error(`SuperApp refused the duty times (${d.status}): ${(await d.json().catch(() => ({}))).error || ''}`)
        }
      } catch (e) { dutyErr = e; n.fail++ }
      if (closed) return
    }

    const sum = h('div', 'sum')
    const tiles = h('div', 'tiles')
    const tile = (cls, label, value) => { const t = h('div', 'tile ' + cls), b = h('b'); t.append(b, h('span', '', label)); tiles.appendChild(t); count(b, value) }
    tile('g', cfg.dry ? 'READ' : 'SENT', cfg.dry ? n.dry : n.sent)
    tile('', 'ON FILE', n.skip)
    tile(n.fail ? 'r' : '', 'FAILED', n.fail)
    const note = h('div', 'note', (cfg.dry ? 'Dry run: nothing was sent to SuperApp.' : (ex.e ? 'Actual data was not sent: ' + ex.e.message.replace(/[.\s]+$/, '') + '.' : `Actual data sent: ${ex.r.flights} flights in ${cfg.since ? 'the' : 'this month\'s'} reports, ${inExport} of yours.`) + (dutyErr ? ' Duty times were not sent: ' + dutyErr.message.replace(/[.\s]+$/, '') + '.' : ` Duty times read for ${duties.length} of ${flights.length} flights.`) + (cfg.since ? ' Open SuperApp, then add the OFP from CVR to a saved briefing.' : ' Open SuperApp, then add the OFP from CVR to a saved briefing.')) + (n.fail ? ' Retry the failed ones.' : ''))
    // Any failure keeps the panel open (RETRY FAILED + CLOSE); otherwise it closes itself after 5 s.
    sum.append(tiles, note, acts(...(n.fail ? [btn('RETRY FAILED', '', start), btn('CLOSE', 'pri', dismiss)] : [countdownClose()])))
    foot.replaceChildren(sum)
    // The summary takes room from the list: scroll back down so the last row (the actual data) is not left under it.
    requestAnimationFrame(() => { list.scrollTop = list.scrollHeight })
    setTimeout(() => { list.scrollTop = list.scrollHeight }, 700)   // again once the summary's own entrance has settled
    const done = cfg.dry ? n.dry : n.sent
    const pill = [done ? `${done} ${cfg.dry ? 'read' : 'sent'}` : n.fail ? '' : 'OFPs up to date', ex.r && !cfg.dry ? 'actual sent' : '', n.fail ? `${n.fail} failed` : ''].filter(Boolean).join(' · ')
    set(n.fail ? '· DONE WITH ERRORS' : cfg.dry ? '· DRY RUN' : '· ALL SENT', pill, n.fail ? 'warn' : '')
  }
  start()
})()
