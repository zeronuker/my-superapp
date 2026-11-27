// CVR inspector — a TEMPORARY, read-only look at what cvr.batikair.com.my holds for a flight, to learn whether it has a crew
// list and actual times. Loaded by the "SuperApp CVR inspector" bookmark (Settings → Cloud Sync) on the Voyage Reports page,
// where the pilot is logged in. It uploads NOTHING: the result is shown on screen with a COPY button, to paste into a chat.
// It only reads: the page's rows, the page functions' source (never calls send / email / submit), CVR's own flight-plan file
// list, and — only when the pilot taps OPEN REPORT DETAILS — what the page's own viewReportDetails() fetches.
// Crew names (after a role word, or under a name-like field) are masked; the box is editable so the pilot can check it first.
// Delete this file, the Settings button and its test once we know what CVR holds.
(() => {
  // ── Pure bits (tested in src/utils/cvrPeek.test.js) ──────────────────────────────────────────
  // role words, in capitals or as Title Case (a name must start with a capital, so the match itself stays case-sensitive)
  const ROLE = '(?:PIC|SIC|CAPT(?:AIN)?|Capt(?:ain)?|F/?O|FIRST OFFICER|First Officer|SO|PURSER|Purser|SCCM|CCM|CCI|CC|CABIN CREW|Cabin Crew|COMMANDER|Commander|PILOT|Pilot)'
  // up to 4 capitalised words, none of them another role word (so "PIC AMIR RASHID FO LEE" is two people, not one)
  const NAME_RUN = `((?:(?!${ROLE}\\b)[A-Z][A-Za-z.'’-]+\\s*){1,4})`
  const roleName = () => new RegExp(`\\b(${ROLE})\\b\\s*[:\\-]?\\s*${NAME_RUN}`, 'g')

  // "AMIR RASHID" -> "A*** R***"
  const maskName = (s) => String(s).trim().split(/\s+/).map(w => w[0] + '***').join(' ')

  // Free text: names after a role word, e-mail addresses and long phone numbers are masked.
  function maskText(text) {
    return String(text ?? '')
      .replace(roleName(), (m, role, names) => `${role} ${maskName(names)} `)
      .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
      .replace(/\+?\d[\d\s-]{8,}\d/g, '[number]')
  }

  // How many people follow each role word: { PIC: 1, FO: 1, CCM: 3 }. Counted on the raw text; only the counts leave.
  function findCrew(raw) {
    const out = {}
    for (const m of String(raw ?? '').matchAll(roleName())) { const r = m[1].toUpperCase(); out[r] = (out[r] || 0) + 1 }
    return out
  }

  // Labelled times: [{ label: 'OFF BLOCK', time: '02:15' }], and whether the words that say ACTUAL / SCHEDULED appear at all.
  const TIME_LABEL = '(STD|STA|ATD|ATA|ETD|ETA|OFF\\s*BLOCK|ON\\s*BLOCK|BLOCK\\s*OFF|BLOCK\\s*ON|TAKE-?\\s*OFF|T/O|LANDING|LDG|BLOCK\\s*TIME|FLIGHT\\s*TIME|AIR\\s*TIME|DEPARTURE|ARRIVAL|SCHEDULED|ACTUAL)'
  function findTimes(raw) {
    const text = String(raw ?? '')
    const pairs = [...text.matchAll(new RegExp(`\\b${TIME_LABEL}\\b[^0-9\\n]{0,14}(\\d{1,2}:?\\d{2})\\b`, 'gi'))]
      .map(m => ({ label: m[1].replace(/\s+/g, ' ').toUpperCase(), time: m[2] })).slice(0, 24)
    return { pairs, actualWords: /\b(ATD|ATA|ACTUAL)\b/i.test(text), scheduledWords: /\b(STD|STA|SCHEDULED)\b/i.test(text) }
  }

  const NAMEY = /name|pilot|captain|officer|crew|staff|employee|signature|email|phone|mobile|contact|licen[cs]e|user/i
  // A JSON answer as short lines "path: type = sample". Values under name-like keys are masked.
  function outline(value, path = '$', lines = [], depth = 0) {
    if (lines.length >= 140 || depth > 7) return lines
    if (Array.isArray(value)) {
      lines.push(`${path}: array(${value.length})`)
      if (value.length) outline(value[0], `${path}[0]`, lines, depth + 1)
    } else if (value && typeof value === 'object') {
      lines.push(`${path}: object`)
      for (const [k, v] of Object.entries(value)) outline(v, `${path}.${k}`, lines, depth + 1)
    } else {
      const key = path.split('.').pop()
      const shown = typeof value === 'string' ? (NAMEY.test(key) && value ? maskName(value) : maskText(value).slice(0, 48)) : String(value)
      lines.push(`${path}: ${value === null ? 'null' : typeof value} = ${shown}`)
    }
    return lines
  }

  globalThis.__cbPeek = { maskName, maskText, findCrew, findTimes, outline }
  if (typeof document === 'undefined') return

  // ── Runtime ──────────────────────────────────────────────────────────────────────────────────
  if (location.hostname !== 'cvr.batikair.com.my') { alert('Open cvr.batikair.com.my (Voyage Reports) first, then tap the bookmark again.'); return }
  if (document.getElementById('cb-peek')) return

  const sleep = (ms) => new Promise(r => setTimeout(r, ms))
  const tidy = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
  const raws = []   // every piece of text seen, for the findings at the top
  const out = []    // the report, as lines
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
    return b
  }
  box.append(title, area, bar)
  document.body.appendChild(box)
  const show = () => { area.value = findingsText() + '\n' + out.join('\n') }

  // ── Findings: the answer to "is there a crew list / actual times", from everything seen ──
  function findingsText() {
    const all = raws.join('\n')
    const crew = findCrew(all), t = findTimes(all)
    const crewLine = Object.keys(crew).length ? Object.entries(crew).map(([r, n]) => `${r}×${n}`).join(', ') : 'none found (no role word followed by a name)'
    const timeLine = t.pairs.length ? [...new Set(t.pairs.map(p => `${p.label} ${p.time}`))].slice(0, 12).join(' · ') : 'none found'
    return ['=== FINDINGS ===',
      `Crew list: ${crewLine}`,
      `Crew-like fields in CVR's data: ${crewArrays.length ? crewArrays.join(', ') : 'none seen yet (tap OPEN REPORT DETAILS)'}`,
      `Times: ${timeLine}`,
      `Words for ACTUAL (ATD/ATA/actual): ${t.actualWords ? 'yes' : 'no'}   Words for SCHEDULED (STD/STA/scheduled): ${t.scheduledWords ? 'yes' : 'no'}`,
      '(Names are masked. Check the text below before you paste it.)', ''].join('\n')
  }

  const ID = /(?:viewReportDetails|viewFlightPlan|sendReportEmail)\(\s*(\d+)|reportId=(\d+)/
  const rows = [...document.querySelectorAll('.roster-item')].map(row => {
    const attrs = [...row.querySelectorAll('[onclick],[href]')].map(e => e.getAttribute('onclick') || e.getAttribute('href')).join(' ')
    const m = ID.exec(attrs)
    return { id: m && (m[1] || m[2]), attrs: tidy(attrs).slice(0, 300), text: tidy(row.textContent), calls: [...new Set(attrs.match(/[A-Za-z_]\w*(?=\s*\()/g) || [])].filter(n => n !== 'stopPropagation') }
  })
  const pick = rows.filter(r => r.id).slice(0, 3)

  out.push(`Page: ${rows.length} rows, looking at the first ${pick.length} with a report number.`, '')
  for (const r of pick) { raws.push(r.text); out.push(`--- ROW (report ${r.id}) ---`, `Buttons call: ${r.calls.join(', ') || 'nothing'}`, `Button attributes: ${r.attrs}`, `Text: ${maskText(r.text).slice(0, 700)}`, '') }

  // The page's own functions: what they do (source only, never called here).
  out.push('--- PAGE FUNCTIONS (source, first 1200 characters) ---')
  for (const name of ['viewReportDetails', 'viewFlightPlan', 'sendReportEmail']) {
    const f = window[name]
    out.push(`${name}: ${typeof f === 'function' ? tidy(String(f)).slice(0, 1200) : 'not a global function'}`, '')
  }

  // CVR's own flight-plan file list (a GET the page itself makes): which files exist for each flight.
  async function files() {
    out.push('--- FILES CVR HOLDS (names only) ---')
    for (const r of pick) {
      const t = /([A-Z0-9]{2}\d{1,4})\s*\|\s*([A-Z]{3})\s+([A-Z]{3})\s*\|/.exec(r.text)   // "OD1703 | TWU BKI |" -> OD1703TWUBKI, as the sender does
      const sector = t ? t[1] + t[2] + t[3] : ""
      try {
        const res = await fetch('/VoyageReports/FlightPlanFiles?' + new URLSearchParams({ reportId: r.id, sector }), { headers: { Accept: 'application/json' } })
        const d = await res.json()
        out.push(`report ${r.id}: ` + ((d.archives || []).map(a => `${a.objectKey || '?'} [${(a.files || []).map(f => f.name).join(', ')}]`).join(' | ') || `no packages${d.message ? ` (${String(d.message).slice(0, 80)})` : ''}`))
      } catch (e) { out.push(`report ${r.id}: could not list (${e.message})`) }
    }
    out.push('')
  }

  // Tapped by the pilot: calls the page's own viewReportDetails(id) for the first row and writes down what it fetches
  // and what appears. May open the report or a pop-up; if the page changes, run the inspector again.
  async function details() {
    const r = pick[0]
    if (!r) { out.push('--- REPORT DETAILS: no row to open ---'); show(); return }
    const fn = window.viewReportDetails
    out.push(`--- REPORT DETAILS (report ${r.id}) ---`)
    if (typeof fn !== 'function') { out.push('viewReportDetails is not a function on this page.', ''); show(); return }
    const seen = []
    const oFetch = window.fetch, oOpen = XMLHttpRequest.prototype.open, oSend = XMLHttpRequest.prototype.send
    window.fetch = async (...a) => {
      const res = await oFetch.apply(window, a)
      try { seen.push({ url: String(a[0]?.url || a[0]), status: res.status, type: res.headers.get('content-type') || '', body: (await res.clone().text()).slice(0, 80000) }) } catch (_) { /* unreadable */ }
      return res
    }
    XMLHttpRequest.prototype.open = function (m, u, ...rest) { this.__u = u; return oOpen.call(this, m, u, ...rest) }
    XMLHttpRequest.prototype.send = function (...a) {
      this.addEventListener('load', () => { try { seen.push({ url: String(this.__u), status: this.status, type: this.getResponseHeader('content-type') || '', body: String(this.responseText).slice(0, 80000) }) } catch (_) { /* unreadable */ } })
      return oSend.apply(this, a)
    }
    try { fn(Number(r.id)) } catch (e) { out.push(`It threw: ${e.message}`) }
    await sleep(5000)
    window.fetch = oFetch; XMLHttpRequest.prototype.open = oOpen; XMLHttpRequest.prototype.send = oSend
    out.push(`It made ${seen.length} request(s).`)
    for (const s of seen) {
      out.push(`> ${s.url.replace(/\?.*/, '')} → ${s.status} ${s.type}`)
      let json = null
      try { json = JSON.parse(s.body) } catch (_) { /* not JSON */ }
      if (json) {
        raws.push(s.body)
        const lines = outline(json)
        for (const l of lines) { const m = /^(\S*(?:crew|pilot|staff)\S*): array\((\d+)\)/i.exec(l); if (m) crewArrays.push(`${m[1]} ×${m[2]}`) }
        out.push(...lines.map(l => '    ' + l))
      }
      else { const text = tidy(s.body.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')); raws.push(text); out.push('    ' + maskText(text).slice(0, 1500)) }
    }
    const modal = document.querySelector('.modal.show, .modal.in, [role=dialog], .swal2-popup')
    if (modal && !box.contains(modal)) { const text = tidy(modal.textContent); raws.push(text); out.push('On screen: ' + maskText(text).slice(0, 1500)) }
    out.push('')
    show()
  }

  mk('COPY', async () => {
    area.select()
    try { await navigator.clipboard.writeText(area.value) } catch (_) { document.execCommand('copy') }
  })
  mk('OPEN REPORT DETAILS', details)
  mk('CLOSE', () => box.remove())
  area.value = 'Reading…'
  files().then(show)
})()
