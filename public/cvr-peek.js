// CVR inspector (version 3) — a TEMPORARY, read-only look at EVERYTHING cvr.batikair.com.my holds for the latest 10 flights, to decide
// which actual data the SuperApp should pull. Loaded by the "SuperApp CVR inspector" bookmark (Settings → Cloud Sync) on the Voyage
// Reports page, where the pilot is logged in. It uploads NOTHING: the result is shown on screen, in parts, with COPY buttons.
// It only reads (GETs): the roster rows, the page's own code (which endpoints it knows), each flight's file list and files, every report
// of each flight (the same GET as the page's details button) and the headers of the report's download links. It never calls the page's
// functions, never POSTs, and skips any address that looks like send / email / submit / save / delete.
// Names are NOT hidden: the pilot wants to check that the data is right. The box is editable, so anything can be removed before copying.
// Delete this file, the Settings button and its test once we know what CVR holds.
(() => {
  // ── Pure bits (tested in src/utils/cvrPeek.test.js) ──────────────────────────────────────────
  // An HTML answer as plain text (tags become spaces; scripts and styles go).
  const decode = (s) => s.replace(/&nbsp;/g, ' ').replace(/&rarr;/g, '→').replace(/&larr;/g, '←').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
  const htmlText = (html) => decode(String(html ?? '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()

  // The raw HTML, made readable and smaller: styles out, long data: addresses and long scripts cut, blanks squeezed. Nothing else is
  // dropped, so hidden fields, data attributes and scripts that carry data stay visible.
  function cleanHtml(html, max = 60000) {
    let s = String(html ?? '')
      .replace(/<style[\s\S]*?<\/style>/gi, '<style>…</style>')
      .replace(/data:[a-z/+.-]+;base64,[A-Za-z0-9+/=]{80,}/g, (m) => `data:…(${m.length} chars)`)
      .replace(/(<script[^>]*>)([\s\S]*?)(<\/script>)/gi, (m, a, b, c) => a + (b.length > 3000 ? b.slice(0, 3000) + `…(${b.length} chars)` : b) + c)
      .replace(/>\s+</g, '>\n<').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n')
    return s.length > max ? s.slice(0, max) + `\n…(cut: ${s.length} chars in all)` : s
  }

  // "Label: value" pairs from a report, in order, each under the section heading before it: [{ key: 'Fuel Information › Off Block Fuel', value }].
  // It reads the page's text NODES in order (a label is a node ending in ":", its value the nodes after it up to the next label), so
  // it does not have to guess where one label stops and the previous value ends. A node that holds both ("Label: value") is split at its colon.
  const HEADINGS = ['flight information', 'flight & fuel details', 'fuel information', 'extra fuel breakdown', 'fuel delivery receipt', 'crew details']
  function parseNodes(nodes) {
    const out = []
    let section = '', cur = null
    for (const raw of nodes || []) {
      const t = String(raw).replace(/\s+/g, ' ').trim()
      if (!t) continue
      const bare = t.replace(/:$/, '')
      if (HEADINGS.includes(bare.toLowerCase())) { section = bare; cur = null; continue }
      const key = (label) => (section ? section + ' › ' : '') + label
      const same = /^([A-Za-z][^:]{0,38}):\s+(\S.*)$/.exec(t)
      if (t.endsWith(':') && t.length <= 40) { cur = { key: key(t.slice(0, -1)), value: '' }; out.push(cur); continue }
      if (same) { cur = { key: key(same[1]), value: same[2] }; out.push(cur); continue }
      if (cur) cur.value = cur.value ? cur.value + ' ' + t : t
    }
    return out
  }

  // The crew table of a report's text: [{ id, name, rank, pos, duty, report, end }]. Empty when there is no such table.
  function parseCrew(text) {
    const t = String(text ?? '')
    const from = t.indexOf('Crew Details')
    if (from < 0) return []
    const when = '(\\d{2}-[A-Za-z]{3}-\\d{4}\\s+\\d{2}:\\d{2})'
    const re = new RegExp(`(\\d{3,6})\\s+(.+?)\\s+([A-Z]{2,5})\\s+([A-Z]{1,4}\\d?)\\s+(\\S+)\\s+${when}\\s+${when}`, 'g')
    return [...t.slice(from).matchAll(re)].map(m => ({ id: m[1], name: m[2].trim(), rank: m[3], pos: m[4], duty: m[5], report: m[6], end: m[7] }))
  }

  // Every address a page's code mentions (a quoted path starting with /), without the values after "=": ['/VoyageReports/Details?reportId=', ...].
  function findEndpoints(code) {
    const found = new Set()
    for (const m of String(code ?? '').matchAll(/['"`](\/[A-Za-z][\w-]*(?:\/[\w.-]+)*(?:\?[^'"`\s]{0,80})?)['"`]/g)) found.add(m[1].replace(/=[^&]*/g, '='))
    return [...found].filter(u => !/\.(css|js|png|jpe?g|gif|svg|ico|woff2?|ttf)(\?|$)/i.test(u))
  }

  // Which of a flight's reports is the PIC's: the one submitted by the person the crew table lists as PIC (else the first).
  function pickPic(reports) {
    const pic = reports.flatMap(r => parseCrew(r.text)).find(c => c.pos === 'PIC')
    const i = pic ? reports.findIndex(r => new RegExp(`Submitted By:[^]*?\\(${pic.id}\\)`).test(r.text.slice(0, 600))) : -1
    return i < 0 ? 0 : i
  }

  // Sections ({ title, body }) as parts of at most `max` characters, never splitting a section unless it alone is too long.
  function chunkSections(sections, max = 24000) {
    const parts = []
    let cur = ''
    const push = () => { if (cur) { parts.push(cur); cur = '' } }
    for (const s of sections) {
      const block = `--- ${s.title} ---\n${s.body}\n\n`
      if (block.length > max) {
        push()
        const lines = block.split('\n')
        for (const line of lines) { if (cur.length + line.length + 1 > max) push(); cur += line + '\n' }
        continue
      }
      if (cur.length + block.length > max) push()
      cur += block
    }
    push()
    return parts
  }

  globalThis.__cbPeek = { htmlText, cleanHtml, parseNodes, parseCrew, findEndpoints, pickPic, chunkSections }
  if (typeof document === 'undefined') return

  // ── Runtime ──────────────────────────────────────────────────────────────────────────────────
  if (location.hostname !== 'cvr.batikair.com.my') { alert('Open cvr.batikair.com.my (Voyage Reports) first, then tap the bookmark again.'); return }
  if (document.getElementById('cb-peek')) return

  const FLIGHTS = 10
  const tidy = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
  const sleep = (ms) => new Promise(r => setTimeout(r, ms))
  const SKIP = /send|email|mail|submit|save|update|delete|remove|cancel|post|approve|sync/i   // never fetch an address that sounds like it does something

  // ── The box ──
  const box = document.createElement('div')
  box.id = 'cb-peek'
  box.style.cssText = 'position:fixed;inset:10px;z-index:2147483647;display:flex;flex-direction:column;gap:8px;padding:10px;background:#0b1020;color:#e8ecf5;border:1px solid #3FE0C5;border-radius:8px;font:12px/1.4 ui-monospace,Menlo,monospace'
  const title = document.createElement('div')
  title.style.cssText = 'color:#3FE0C5;letter-spacing:.08em'
  title.textContent = 'CVR INSPECTOR · read-only · nothing is uploaded'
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
  const say = (s) => { area.value = s }
  mk('CLOSE', () => box.remove())

  // A report's text nodes, in order (no scripts or styles).
  const textNodes = (html) => {
    const doc = new DOMParser().parseFromString(html || '', 'text/html')
    doc.querySelectorAll('script,style').forEach(e => e.remove())
    const w = document.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
    const out = []
    for (let n = w.nextNode(); n; n = w.nextNode()) out.push(n.nodeValue)
    return out
  }
  const labelsOf = (r) => parseNodes(textNodes(r.html))

  const get = async (url) => {
    const res = await fetch(url, { headers: { Accept: '*/*' } })
    return { status: res.status, type: res.headers.get('content-type') || '', size: res.headers.get('content-length'), res, body: null }
  }
  const getText = async (url) => { const r = await get(url); r.body = await r.res.text(); return r }
  const headOnly = async (url) => { const r = await get(url); try { await r.res.body?.cancel() } catch (_) { /* done */ } return r }

  async function run() {
    const log = []
    const step = (s) => { log.push(s); say(log.slice(-14).join('\n')) }
    const sections = []

    // 1. rows: the latest flights
    const rows = [...document.querySelectorAll('.roster-item')].map(row => {
      const attrs = [...row.querySelectorAll('[onclick],[href]')].map(e => e.getAttribute('onclick') || e.getAttribute('href')).join(' ')
      const ids = [...new Set([...attrs.matchAll(/(?:viewReportDetails|sendReportEmail)\(\s*(\d+)|reportId=(\d+)/g)].map(m => m[1] || m[2]))]
      const text = tidy(row.textContent)
      const t = /([A-Z0-9]{2}\d{1,4})\s*\|\s*([A-Z]{3})\s+([A-Z]{3})\s*\|\s*(\d{2}-[A-Za-z]{3}-\d{4})/.exec(text)
      return { ids, text, flight: t ? `${t[1]} ${t[2]}-${t[3]} ${t[4]}` : text.slice(0, 40), sector: t ? t[1] + t[2] + t[3] : '', calls: [...new Set(attrs.match(/[A-Za-z_]\w*(?=\s*\()/g) || [])].filter(n => n !== 'stopPropagation') }
    }).filter(r => r.ids.length)
    const flights = rows.slice(0, FLIGHTS)
    step(`Found ${rows.length} flights on the page; reading the latest ${flights.length}.`)

    // 2. the page's own code: which addresses it knows
    step('Reading the page code…')
    let code = [...document.scripts].filter(s => !s.src).map(s => s.textContent).join('\n')
    const srcs = [...document.scripts].filter(s => s.src && new URL(s.src).origin === location.origin).map(s => s.src)
    for (const u of srcs.slice(0, 12)) { try { code += '\n' + (await (await fetch(u)).text()).slice(0, 800000) } catch (_) { /* skip */ } }
    const endpoints = findEndpoints(code)
    const fnNames = [...new Set((code.match(/function\s+([A-Za-z_]\w*)/g) || []).map(s => s.replace('function ', '')))].filter(n => /report|flight|crew|plan|export|download|view|detail|fuel|roster|audit|pdf|sign/i.test(n))
    sections.push({ title: 'ADDRESSES THE CVR PAGE KNOWS (from its own code)', body: endpoints.join('\n') || 'none found' })
    sections.push({ title: 'FUNCTION NAMES IN THE PAGE (report, flight, crew, plan, export, download …)', body: fnNames.join(', ') || 'none' })

    // 3. each flight: its file list and every report
    const data = []
    for (let i = 0; i < flights.length; i++) {
      const f = flights[i]
      step(`Flight ${i + 1} of ${flights.length}: ${f.flight}`)
      const rec = { n: i + 1, f, reports: [], files: [], archive: null }
      try {
        const d = JSON.parse((await getText('/VoyageReports/FlightPlanFiles?' + new URLSearchParams({ reportId: f.ids[0], sector: f.sector }))).body)
        const a = (d.archives || [])[0]
        if (a) { rec.archive = a; rec.files = (a.files || []).map(x => ({ name: x.name, path: x.path })) }
      } catch (e) { rec.fileErr = e.message }
      for (const id of f.ids.slice(0, 4)) {
        try {
          const r = await getText('/VoyageReports/Details?reportId=' + id)
          rec.reports.push({ id, status: r.status, type: r.type, html: r.body, text: htmlText(r.body) })
        } catch (e) { rec.reports.push({ id, html: '', text: '', err: e.message }) }
        await sleep(120)
      }
      rec.pic = pickPic(rec.reports.filter(r => r.text))
      data.push(rec)
    }
    const pics = data.map(d => ({ d, r: d.reports.filter(x => x.text)[d.pic] })).filter(x => x.r)

    // 4. FINDINGS
    const parsed = pics.map(({ d, r }) => ({ n: d.n, labels: labelsOf(r), crew: parseCrew(r.text) }))
    const allKeys = []
    parsed.forEach(p => p.labels.forEach(l => { if (!allKeys.includes(l.key)) allKeys.push(l.key) }))
    const everyFlight = allKeys.filter(k => parsed.every(p => p.labels.some(l => l.key === k)))
    const sometimes = allKeys.filter(k => !everyFlight.includes(k))
    const missing = (k) => parsed.filter(p => !p.labels.some(l => l.key === k)).map(p => 'F' + p.n).join(' ')
    sections.push({ title: 'FINDINGS', body: [
      `Flights read: ${data.length}. Reports read: ${data.reduce((n, d) => n + d.reports.filter(r => r.text).length, 0)} (PIC's report used for the tables).`,
      `Labels found in the PIC reports: ${allKeys.length}. On every flight: ${everyFlight.length}. On some flights only: ${sometimes.length}.`,
      `Crew list sizes: ${parsed.map(p => 'F' + p.n + '=' + p.crew.length).join(' ')}`,
      `Reports with no crew table found: ${parsed.filter(p => !p.crew.length).map(p => 'F' + p.n).join(' ') || 'none'}`,
    ].join('\n') })

    // 5. the flights
    sections.push({ title: 'THE FLIGHTS (F1 = newest)', body: data.map(d => `F${d.n}  ${d.f.flight}  reports ${d.f.ids.join('/')}  PIC report ${d.reports.filter(r => r.text)[d.pic]?.id ?? '-'}  files ${d.files.length}${d.fileErr ? ' (list failed: ' + d.fileErr + ')' : ''}`).join('\n') })

    // 6. label matrix: every label, its value on every flight
    const cell = (p, k) => { const l = p.labels.find(x => x.key === k); return l ? l.value.slice(0, 26) : '·' }
    sections.push({ title: 'EVERY LABEL × EVERY FLIGHT (PIC report; · = not on that flight)', body: allKeys.map(k => `${k}\n   ${parsed.map(p => 'F' + p.n + '=' + cell(p, k)).join(' | ')}`).join('\n') })
    sections.push({ title: 'LABELS NOT ON EVERY FLIGHT', body: sometimes.map(k => `${k}  (missing on ${missing(k)})`).join('\n') || 'every label is on every flight' })

    // 7. crew of every flight
    sections.push({ title: 'CREW OF EVERY FLIGHT (id, name, rank, position, duty, report time, end time)', body: parsed.map(p => `F${p.n}\n` + (p.crew.map(c => `  ${c.id} ${c.name} · ${c.rank} · ${c.pos} · ${c.duty} · ${c.report} → ${c.end}`).join('\n') || '  (none found)')).join('\n') })

    // 8. the PIC report against the other pilot's
    const diffs = []
    data.forEach(d => {
      const rs = d.reports.filter(r => r.text)
      if (rs.length < 2) return
      const a = labelsOf(rs[d.pic]), b = labelsOf(rs[d.pic === 0 ? 1 : 0])
      const bad = a.filter(x => { const y = b.find(z => z.key === x.key); return y && y.value !== x.value && !/Report ID|Submitted|License/i.test(x.key) }).map(x => `${x.key}: PIC "${x.value.slice(0, 30)}" vs other "${(b.find(z => z.key === x.key) || {}).value?.slice(0, 30)}"`)
      diffs.push(`F${d.n} (${d.f.flight}): ` + (bad.join('; ') || 'same'))
    })
    sections.push({ title: 'PIC REPORT AGAINST THE OTHER REPORT OF THE SAME FLIGHT', body: diffs.join('\n') || 'no flight had two readable reports' })

    // 9. files
    const counts = {}
    data.forEach(d => d.files.forEach(x => { counts[x.name] = (counts[x.name] || 0) + 1 }))
    sections.push({ title: 'FILES IN THE FLIGHT PLAN PACKAGES (name × flights that have it)', body: Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n} ×${c}`).join('\n') || 'none' })

    // 10. the first flight in full: every file (size, type, start of text) and the whole report
    const first = data[0]
    if (first && first.archive) {
      const lines = []
      for (let i = 0; i < first.files.length; i++) {
        const x = first.files[i]
        step(`Package file ${i + 1} of ${first.files.length}: ${x.name}`)
        const url = '/VoyageReports/FlightPlanFile?' + new URLSearchParams({ reportId: first.f.ids[0], key: first.archive.objectKey, entry: x.path })
        try {
          if (/\.(txt|json|xml)$/i.test(x.name) && !/NOTAM|Sigmet|Weather|UpperAir/i.test(x.name)) {
            const r = await getText(url)
            lines.push(`${x.name} · ${r.status} · ${r.body.length} chars · ${tidy(r.body).slice(0, 110)}`)
          } else {
            const r = await headOnly(url)
            lines.push(`${x.name} · ${r.status} · ${r.type} · ${r.size ?? '?'} bytes`)
          }
        } catch (e) { lines.push(`${x.name} · failed (${e.message})`) }
        await sleep(60)
      }
      sections.push({ title: `PACKAGE OF THE NEWEST FLIGHT, FILE BY FILE (${first.f.flight})`, body: lines.join('\n') })
    }
    const firstPic = first && first.reports.filter(r => r.text)[first.pic]
    if (firstPic) {
      sections.push({ title: `THE NEWEST FLIGHT'S PIC REPORT, WHOLE (raw HTML, report ${firstPic.id}, ${firstPic.html.length} chars)`, body: cleanHtml(firstPic.html) })
      // download links in it: only their headers are read
      const links = [...new Set([...firstPic.html.replace(/data:[^"')\s]+/g, '').matchAll(/(?:href|src|data-[\w-]+|onclick)\s*=\s*["']([^"']*)["']/g)].flatMap(m => (m[1].match(/\/[A-Za-z][\w/.-]*(?:\?[^\s"'()]*)?/g) || [])))]
        .filter(u => !/\.(css|js|png|jpe?g|gif|svg|ico|woff2?)(\?|$)/i.test(u) && !SKIP.test(u))
      const lines = []
      for (const u of links.slice(0, 12)) {
        try { const r = await headOnly(u); lines.push(`${u} · ${r.status} · ${r.type} · ${r.size ?? '?'} bytes`) } catch (e) { lines.push(`${u} · failed (${e.message})`) }
      }
      sections.push({ title: 'LINKS IN THAT REPORT (headers only, nothing downloaded)', body: lines.join('\n') || 'none' })
    }
    // the roster rows themselves
    sections.push({ title: 'THE ROSTER ROWS (text and the functions their buttons call)', body: flights.map(f => `F${flights.indexOf(f) + 1}: ${f.text.slice(0, 700)}\n   buttons: ${f.calls.join(', ')}`).join('\n') })

    // done: show it in parts
    const parts = chunkSections(sections)
    const text = parts.map((p, i) => `=== PART ${i + 1} OF ${parts.length} ===\n${p}`).join('\n')
    say(text)
    title.textContent = `CVR INSPECTOR · done · ${parts.length} part(s): tap COPY PART 1, paste it in the chat, then PART 2…`
    parts.forEach((p, i) => mk(`COPY PART ${i + 1}`, async () => {
      area.value = `=== PART ${i + 1} OF ${parts.length} ===\n${p}`
      area.select()
      try { await navigator.clipboard.writeText(area.value) } catch (_) { document.execCommand('copy') }
    }))
    mk('SHOW ALL', () => say(text))
  }
  run().catch(e => { say('The inspector stopped: ' + e.message + '\n\n' + area.value) })
})()
