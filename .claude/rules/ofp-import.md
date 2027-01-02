---
paths:
  - "src/components/BriefingModule.jsx"
  - "src/components/FromCvr.jsx"
  - "src/components/Ofp*.jsx"
  - "src/utils/ofp*.js"
  - "src/services/ofpFile.js"
  - "src/services/cvrInbox.js"
  - "public/cvr-send.js"
  - "api/dutylog-sync.js"
---
# OFP import (file and CVR)

- **OFP import (`BriefingModule.jsx` IMPORT OFP, `utils/ofpParse.js`,
  `utils/pdfText.js`, `services/ofpFile.js`)** — on the Briefing tab. Reads the
  company XmlOFP (ARINC 633 `.txt`/`.xml`) or the PFP
  PDF on the device (nothing is uploaded). Dep/arr, the two destination
  alternates (the filed `(FPL…)` line) and the enroute alternates (the
  `ENROUTE ALT` remark minus dep/arr/dest alts) come from text both formats
  share; route points come from the XML waypoints (arc-seconds, south/west
  negative) or the PFP navlog (two lines per row, stops at the arrival row).
  The loaded flight shows as a boarding-pass summary card (that is the "is this
  right?" check): flight (the filed callsign), tail with the aircraft type
  (XmlOFP's "B737 800WS CFM56-7B24" is rewritten to the PFP's
  "B737-800WS/CFM56-7B24"), OFP number, STD/STA in UTC and in local time with
  offset (zone from `airports.json`, `utils/ofpTimes.js`; each time carries its
  own date, flight date = the UTC date), BLOCK = STA − STD (NOT the XmlOFP's
  `BlockTime`, which is trip + a placeholder taxi time), trip, distance, then
  the alternates in the app's role colours (`ROLE_COLORS`) and the route as
  filed (from the FPL line, shown only while the imported points are present).
  A wrong-OFP warning shows when STD is more than 6 h from now: red "generated X
  ago" (counted from the computed time) once STD is more than 6 h gone, yellow
  "STD is X ahead" when it is more than 6 h away. GENERATE BRIEFING goes on, EDIT OFP
  opens the manual form already filled in. The FIRS line (amber, plain text like
  the route) lists the FIRs flown through, each once, in order: from the
  XmlOFP's per-waypoint airspaces, or for the PFP/PFB from the filed plan's
  `EET/` list (it can run onto a second line) with the departure FIR taken from
  the departure airport (`icaoToFir`, a country-prefix guess). The same list
  fills the manual form's FIR chips (which also has the NOTAM/SIGMET tabs' AUTO-DETECT FIRs
  button for a hand-typed flight; an empty list falls back to the same auto-detect when
  generating) and is passed as `route.firs`, which REPLACES
  the Briefing's own FIR auto-detect (so alternates' own FIRs, e.g. Lahore for
  OPMT/OPIS, are only included if they are on the route or added by hand). A
  long list means more than 12 NOTAM locations, which `fetchNotams` already
  splits into batches of 12.
  Opening a briefing also fills the METAR/TAF, NOTAM and SIGMET tabs
  (`briefingSync.js`). Points ride in the route text as `NAME:lat:lon`
  tokens, so saves and the setup cache carry them with no extra
  state; `parseRoute` returns them as `pts` and `lookupRoute` uses them with no
  autorouter call or fix limit (adding a plain fix to the text drops them).
  The floating Resume Briefing pill shows only for a briefing PAUSED by the
  NOTAM "view all" tab-jump (still live, maybe unsaved); saved briefings are
  reopened from the Briefing tab's Saved Briefings list. On the Briefing tab
  the pill rides above the Generate bar.
  pdfjs-dist is lazy-loaded; its 1.4 MB worker is precached. The pilot gets
  the OFP from cvr.batikair.com.my (flight → Flight Plan → XmlOFP/PFP →
  Download). That site is behind Cloudflare and a login, so the app cannot
  fetch it itself; whether the OFP is there before departure is unconfirmed
  (on 2026-10-25 it listed only flown flights).
- **OFP from CVR, no file (`public/cvr-send.js`, `api/dutylog-sync.js` `&kind=ofp`,
  `services/cvrInbox.js`, Briefing New page "From CVR" list, Settings → About → Cloud sync
  CVR bookmark COPY)** — gets an OFP into the Briefing tab with no file. Works after
  the flight only: before the report is submitted CVR gives no way to the OFP (see below).
  Settings makes a bookmarklet carrying this device's sync code + the app origin; run on
  cvr.batikair.com.my's Voyage Reports page (where the pilot is logged in) it loads
  `/cvr-send.js`, reads the flights off the page (`viewFlightPlan(reportId,'SECTOR','LABEL')`
  buttons) and, with no further tap, sends every flight dated in the CURRENT CALENDAR MONTH (device clock; the
  date is the row's dd-Mon-yyyy, `inMonth`), one after another. A flight whose inbox entry already has the same OFP
  number is skipped (`alreadySent`: the entry's label ends " · OFP n", the inbox list is fetched first; a revised OFP
  has a new number, so it is sent again and replaces the entry). Per flight it fetches the OFP via the CVR WEBSITE's own two endpoints —
  `GET /VoyageReports/FlightPlanFiles?reportId=&sector=` then
  `GET /VoyageReports/FlightPlanFile?reportId=&key=<objectKey>&entry=<...XmlOFP.txt>` — which
  return the XmlOFP **already decrypted as plain text** (the company app's
  `/api/eff/download-zip` gives a ZipCrypto-ENCRYPTED zip a browser can't open, so it is NOT
  used). Same-origin, so the login cookie rides along: no password, no token stored, no zip.
  It POSTs the XmlOFP to the OFP inbox (`dutylogs/<code>/ofps/<id>`), a new mode of
  `api/dutylog-sync.js` (no new function; CORS open to cvr.batikair.com.my for this mode only;
  the sync code alone authorises; the text is stored gzipped as base64, about a tenth of its
  size, and refused over 4 MB as sent; an entry's id is `cvr-<report number>-<sector>`, so a
  revised OFP sent again replaces it and shows as NEW). The Briefing tab's + NEW page shows a
  **From CVR** list below IMPORT OFP (`FromCvr.jsx`); a row is read with the same
  `readOfpFile` as a file and **stays until the pilot taps ×**. The list checks on open, on
  REFRESH and whenever the app comes back to the screen (`visibilitychange`: the pilot sends
  from Safari, then switches back). The list shows 5 rows a page with the saved briefings' PREV / NEXT
  footer (`paginate`, back to page 1 on each check). The list shows every step (spinner, dots, sliding bar,
  ✓/✗), holding each for ≥ 700 ms and a success for ~1.8 s on purpose. The CVR panel (a batch) has no hold: it is
  ClaudeBorne + the OxygenOS feel (square corners, brand grid and gradient stripe, Tourney wordmark, mono labels,
  frosted glass, spring motion), ALWAYS dark with the mint accent whatever Settings say (CVR's page cannot read the
  app's storage; following Settings would mean baking theme/accent into the bookmark text, not done). It starts as a
  dot, grows into a FIXED-size panel centred in the window (376 × 560 px, smaller on a small screen, `calc(100dvh - 40px)`),
  and – shrinks it to a pill at the top centre with the result (+ reopens it). There is no × in the header: CLOSE shrinks
  it back to the dot and removes it (`dismiss`). While sending the foot holds a CLOSE (it stops the flights not yet
  started: the one in flight finishes, what was sent stays in the inbox); when the run ends with no failure the summary's
  CLOSE drains over 5 s (the fill is the countdown, the number pops each second) and then closes, and a tap anywhere on
  the panel closes it at once; with failures the panel stays (RETRY FAILED + CLOSE, no countdown). The header, the month + progress bar (top)
  and the summary + buttons (foot) stay put; only the list of flights scrolls, to the newest row while sending. One row per flight (spinner,
  ✓ sent, – already there, ↻ a revised OFP, ✕ with the reason), a segmented progress bar, SENT / HAVE IT / FAILED
  tiles and RETRY FAILED (a re-run: sent ones are skipped). There is no "open SuperApp" button: a bookmarklet cannot
  launch an installed iPad home-screen PWA (a link opens Safari, whose storage has no sync code), so the note tells the
  pilot to open it from the home screen. An expired/refused CVR login (`fatal`) stops the run with a RELOAD PAGE card.
  Its CSS is scoped under `#cb-cvr` and fully written out so CVR's own styles don't leak in; Tourney / JetBrains Mono
  come from Google Fonts (system fallback). `splitLabel` (label → flight / route / date) is tested.
  The inbox mode allows 60 requests a minute (20 for other modes) so a month of flights fits.
  Only the XmlOFP is taken (not the PFP/PFB or the pictures).
  Its bits of logic are tested (`src/utils/cvrSend.test.js`): `inMonth` and `alreadySent` (above), `parseRow` (a roster row to a
  flight, or to a "cannot send" line with the reason and what the row's buttons call, listed in
  the panel so a flight-day row is never silently left out) and `pickOfp` (of this sector's
  packages the highest OFP number, i.e. the newest revision; never another sector's when there
  are several; each missing part has its own message, followed by the `message` field of CVR's
  own answer, `{ groupId, found, message, archives }`, when it has one). An expired CVR login (the sign-in page
  instead of data) and a refused request (status + the start of CVR's answer) are said in plain
  words. The inbox mode is tested in
  `api/_dutylog-sync.test.js`. Both endpoints need the row's numeric report number
  (none, 0, another flight's or the app's flight code = 400/404). The list reads it from each
  `.roster-item`'s Flight Plan button, or, when that is not shown yet, from its
  `viewReportDetails` / `sendReportEmail` / `ExportReportPdf?reportId=` buttons (flight from
  the row text, marked "not submitted"). Future dates list 0 flights. Before-flight is a DEAD END (tested on the
  flight day, OD670 KUL-KMG, 14 Nov 2026): a "Not Submitted" row has NO buttons at all (no
  Flight Plan, no report number anywhere on the page) and its ▾ details show only flight,
  aircraft, times and crew. The number on the row is the OFP number, not the report number.
  Before the flight the pilot imports the OFP file (IMPORT OFP). Do not chase this again unless
  CVR's page changes.
