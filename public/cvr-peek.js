// CVR inspector — a TEMPORARY, read-only look at what cvr.batikair.com.my holds for a flight, to learn whether it has a crew
// list and actual times. Loaded by the "SuperApp CVR inspector" bookmark (Settings → Cloud Sync) on the Voyage Reports page,
// where the pilot is logged in. It uploads NOTHING: the result is shown on screen with a COPY button, to paste into a chat.
// It only reads (GETs the page itself makes): the page's rows, the source of the page's report functions (never called), CVR's
// flight-plan file list, each report's details (the same GET as the page's details button) and two small text files of the package.
// Names are NOT hidden: the pilot wants to check that the data is right. The box is editable, so anything can be removed before copying.
// Delete this file, the Settings button and its test once we know what CVR holds.
(() => {
  // ── Pure bits (tested in src/utils/cvrPeek.test.js) ──────────────────────────────────────────
  // role words, in capitals or as Title Case (a name must start with a capital, so the match itself stays case-sensitive)
  const ROLE = '(?:PIC|SIC|CAPT(?:AIN)?|Capt(?:ain)?|F/?O|FIRST OFFICER|First Officer|SO|PURSER|Purser|SCCM|CCM|CCI|CC|CABIN CREW|Cabin Crew|COMMANDER|Commander|PILOT|Pilot)'
  // up to 6 capitalised words, none of them another role word (so "PIC AMIR RASHID FO LEE" is two people, not one)
  const NAME_RUN = `((?:(?!${ROLE}\\b)[A-Z][A-Za-z.'’-]+\\s*){1,6})`
  const roleName = () => new RegExp(`\\b(${ROLE})\\b\\s*[:\\-]?\\s*${NAME_RUN}`, 'g')

  // How many people follow each role word: { PIC: 1, FO: 1, CCM: 3 }.
  function findCrew(raw) {
    const out = {}
    for (const m of String(raw ?? '').matchAll(roleName())) { const r = m[1].toUpperCase(); out[r] = (out[r] || 0) + 1 }
    return out
  }

  // Labelled times: [{ label: 'OFF BLOCK', time: '02:15' }] — also CVR's "D: 14:00  A: 20:50" — and whether the words that say
  // ACTUAL / SCHEDULED appear at all.
  const TIME_LABEL = '(STD|STA|ATD|ATA|ETD|ETA|OFF\\s*BLOCK|ON\\s*BLOCK|BLOCK\\s*OFF|BLOCK\\s*ON|TAKE-?\\s*OFF|T/O|LANDING|LDG|BLOCK\\s*TIME|FLIGHT\\s*TIME|AIR\\s*TIME|DEPARTURE|ARRIVAL|SCHEDULED|ACTUAL)'
  function findTimes(raw) {
    const text = String(raw ?? '')
    const word = [...text.matchAll(new RegExp(`\\b${TIME_LABEL}\\b[^0-9\\n]{0,14}(\\d{1,2}:?\\d{2})\\b`, 'gi'))].map(m => ({ label: m[1].replace(/\s+/g, ' ').toUpperCase(), time: m[2] }))
    const da = [...text.matchAll(/\b([DA]):\s*(\d{1,2}:\d{2})\b/g)].map(m => ({ label: m[1], time: m[2] }))
    return { pairs: [...word, ...da].slice(0, 30), actualWords: /\b(ATD|ATA|ACTUAL)\b/i.test(text), scheduledWords: /\b(STD|STA|SCHEDULED)\b/i.test(text) }
  }

  // A JSON answer as short lines "path: type = sample".
  function outline(value, path = '$', lines = [], depth = 0) {
    if (lines.length >= 140 || depth > 7) return lines
    if (Array.isArray(value)) {
      lines.push(`${path}: array(${value.length})`)
      if (value.length) outline(value[0], `${path}[0]`, lines, depth + 1)
    } else if (value && typeof value === 'object') {
      lines.push(`${path}: object`)
      for (const [k, v] of Object.entries(value)) outline(v, `${path}.${k}`, lines, depth + 1)
    } else {
      lines.push(`${path}: ${value === null ? 'null' : typeof value} = ${typeof value === 'string' ? value.slice(0, 60) : String(value)}`)
    }
    return lines
  }

  // An HTML answer as plain text.
  const htmlText = (html) => String(html ?? '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()

  globalThis.__cbPeek = { findCrew, findTimes, outline, htmlText }
  if (typeof document === 'undefined') return

  // ── Runtime ──────────────────────────────────────────────────────────────────────────────────
  if (location.hostname !== 'cvr.batikair.com.my') { alert('Open cvr.batikair.com.my (Voyage Reports) first, then tap the bookmark again.'); return }
  if (document.getElementById('cb-peek')) return

  const tidy = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
  const raws = []         // every piece of text seen, for the findings at the top
  const out = []          // the report, as lines
  const crewArrays = []   // fields in CVR's own data that look like a crew list: "$.crew ×2"

  // ── The box ──
  const box = document.createElement('div')
  box.id = 'cb-peek'
  box.style.cssText = 'position:fixed;inset:10px;z-index:2147483647;display:flex;flex-direction:column;gap:8px;padding:10px;background:#0b1020;color:#e8ecf5;border:1px solid #3FE0C5;border-radius:8px;font:12px/1.4 ui-monospace,Menlo,monospace'
  const title = document.createElement('div')
  title.textContent = 'CVR INSPECTOR · read-only · nothing is uploaded'
  title.style.cssText = 'color:#3FE0C5;letter-spacing:.08em'
  const area = document.createElement('textarea')
  area.style.cssText = 'flex:1;width:100%;background:#141a2e;color:#e8ecf5;border:1px solid #2a3354;border-radius:6px;padding:8px;font:11px/1.4 ui-monospace,Menlo,monospace;resize:none'
  area.setAttribute('aria-label', 'Inspector result')
  const bar = document.createElement('div')
  bar.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap'
  const mk = (label, fn) => {
    const b = document.createElement('button')
    b.textContent = label
    b.style.cssText = 'padding:10px 14px;border-radius:6px;border:1px solid #3FE0C5;background:#0d2840;color:#3FE0C5;font:inherit;letter-spacing:.06em'
    b.onclick = fn
    bar.appendChild(b)
  }
  box.append(title, area, bar)
  document.body.appendChild(box)
  const show = () => { area.value = findingsText() + '\n' + out.join('\n') }

  // ── Findings: the answer to "is there a crew list / actual times", from everything seen ──
  function findingsText() {
    const all = raws.join('\n')
    const crew = findCrew(all), t = findTimes(all)
    const crewLine = Object.keys(crew).length ? Object.entries(crew).map(([r, n]) => `${r}×${n}`).join(', ') : 'none found (no role word followed by a name)'
    const timeLine = t.pairs.length ? [...new Set(t.pairs.map(p => `${p.label} ${p.time}`))].slice(0, 16).join(' · ') : 'none found'
    return ['=== FINDINGS ===',
      `Crew list (role word + name): ${crewLine}`,
      `Crew-like fields in CVR's data: ${crewArrays.length ? crewArrays.join(', ') : 'none'}`,
      `Times: ${timeLine}`,
      `Words for ACTUAL (ATD/ATA/actual): ${t.actualWords ? 'yes' : 'no'}   Words for SCHEDULED (STD/STA/scheduled): ${t.scheduledWords ? 'yes' : 'no'}`,
      '(Names and numbers are shown as CVR has them. Delete anything you do not want to share before you paste.)', ''].join('\n')
  }

  // ── Rows: every report number a row's buttons mention (a flight has one CVR per pilot) ──
  const ID_ALL = /(?:viewReportDetails|sendReportEmail)\(\s*(\d+)|reportId=(\d+)/g
  const rows = [...document.querySelectorAll('.roster-item')].map(row => {
    const attrs = [...row.querySelectorAll('[onclick],[href]')].map(e => e.getAttribute('onclick') || e.getAttribute('href')).join(' ')
    const ids = [...new Set([...attrs.matchAll(ID_ALL)].map(m => m[1] || m[2]))]
    return { ids, id: ids[0], attrs: tidy(attrs).slice(0, 400), text: tidy(row.textContent), calls: [...new Set(attrs.match(/[A-Za-z_]\w*(?=\s*\()/g) || [])].filter(n => n !== 'stopPropagation') }
  })
  const pick = rows.filter(r => r.id).slice(0, 3)

  out.push(`Page: ${rows.length} rows, looking at the first ${pick.length} with a report number.`, '')
  for (const r of pick) {
    raws.push(r.text)
    out.push(`--- ROW (reports ${r.ids.join(', ')}) ---`, `Buttons call: ${r.calls.join(', ') || 'nothing'}`, `Button attributes: ${r.attrs}`, `Text: ${r.text.slice(0, 1200)}`, '')
  }

  // The page's own functions: what they do (source only, never called here).
  out.push('--- PAGE FUNCTIONS (source, first 1200 characters) ---')
  for (const name of ['viewReportDetails', 'viewFlightPlan', 'sendReportEmail']) {
    const f = window[name]
    out.push(`${name}: ${typeof f === 'function' ? tidy(String(f)).slice(0, 1200) : 'not a global function'}`, '')
  }

  const get = async (url) => {
    const res = await fetch(url, { headers: { Accept: '*/*' } })
    return { status: res.status, type: res.headers.get('content-type') || '', body: await res.text() }
  }

  // CVR's own flight-plan file list (a GET the page itself makes): which files exist for each flight. For the first flight two small
  // text files of the package are read too: they may name the crew or give times.
  async function files() {
    out.push('--- FILES CVR HOLDS (names only) ---')
    let firstArchive = null
    for (const r of pick) {
      const t = /([A-Z0-9]{2}\d{1,4})\s*\|\s*([A-Z]{3})\s+([A-Z]{3})\s*\|/.exec(r.text)   // "OD1703 | TWU BKI |" -> OD1703TWUBKI, as the sender does
      const sector = t ? t[1] + t[2] + t[3] : ''
      try {
        const d = JSON.parse((await get('/VoyageReports/FlightPlanFiles?' + new URLSearchParams({ reportId: r.id, sector }))).body)
        const a = (d.archives || [])[0]
        if (a && !firstArchive) firstArchive = { reportId: r.id, a }
        out.push(`report ${r.id}: ` + ((d.archives || []).map(x => `${x.objectKey || '?'} [${(x.files || []).map(f => f.name).join(', ')}]`).join(' | ') || `no packages${d.message ? ` (${String(d.message).slice(0, 80)})` : ''}`))
      } catch (e) { out.push(`report ${r.id}: could not list (${e.message})`) }
    }
    out.push('')
    for (const name of ['Admin.txt', 'Release.txt']) {
      out.push(`--- ${name} (first flight, first 1500 characters) ---`)
      const f = firstArchive && (firstArchive.a.files || []).find(x => x.name === name)
      if (!f) { out.push('not in the package', ''); continue }
      try {
        const r = await get('/VoyageReports/FlightPlanFile?' + new URLSearchParams({ reportId: firstArchive.reportId, key: firstArchive.a.objectKey, entry: f.path }))
        raws.push(r.body)
        out.push(r.body.slice(0, 1500), '')
      } catch (e) { out.push(`could not read (${e.message})`, '') }
    }
  }

  // Each report's details: the same GET the page's details button makes (/VoyageReports/Details?reportId=...). The first two
  // flights, every report they have (one per pilot), at most 4 in all. HTML is shown as plain text; JSON as an outline.
  async function details() {
    const ids = pick.slice(0, 2).flatMap(r => r.ids).slice(0, 4)
    for (const id of ids) {
      out.push(`--- REPORT DETAILS (report ${id}) ---`)
      try {
        const r = await get('/VoyageReports/Details?reportId=' + id)
        out.push(`${r.status} ${r.type}, ${r.body.length} characters`)
        let json = null
        try { json = JSON.parse(r.body) } catch (_) { /* HTML */ }
        if (json) {
          raws.push(r.body)
          const lines = outline(json)
          for (const l of lines) { const m = /^(\S*(?:crew|pilot|staff)\S*): array\((\d+)\)/i.exec(l); if (m) crewArrays.push(`${m[1]} ×${m[2]}`) }
          out.push(...lines)
        } else {
          const text = htmlText(r.body)
          raws.push(text)
          out.push(text.slice(0, 3500))
        }
      } catch (e) { out.push(`could not read (${e.message})`) }
      out.push('')
    }
  }

  mk('COPY', async () => {
    area.select()
    try { await navigator.clipboard.writeText(area.value) } catch (_) { document.execCommand('copy') }
  })
  mk('CLOSE', () => box.remove())
  area.value = 'Reading…'
  files().then(details).then(show, show)
})()
