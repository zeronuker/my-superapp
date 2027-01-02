---
paths:
  - "public/cvr-send.js"
  - "api/dutylog-sync.js"
  - "src/services/actualLookup.js"
  - "src/components/ActualParts.jsx"
  - "src/components/FlightDetailsTab.jsx"
  - "src/components/BriefingView.jsx"
  - "src/utils/ofp*.js"
  - "src/modules/dutylog/pages/LogEditor.jsx"
---
# CVR actuals, Flight Details, OFP on saved briefings

- **Actual data from CVR (`public/cvr-send.js` `sendActual`, `api/dutylog-sync.js` `&kind=actual`, `services/cvrInbox.js` / `actualLookup.js`,
  `utils/cvrActual.js`, `utils/actualCompare.js`, `components/ActualParts.jsx`, store `attachActual`, Flight Details tab's ACTUAL view)** — the same
  bookmark, after the OFPs, also asks CVR for the month's REPORTS EXPORT: `POST /VoyageReports/Export` with the page's anti-forgery token and `format=csv`, exactly
  what the page's own Export button posts (a download; the bookmark never calls the page's Update / Sync / Email). With yyyy-mm-dd date boxes the range is this
  month up to today, else the page's own range; the page's other filters ride along. The CSV (134 columns, one row per flight, full UTC date and time on every time;
  checked against 240 real flights) goes to the actual-data inbox, `dutylogs/<code>/actuals/export-YYYY-MM` (one entry a month, each run replaces it; same
  gzip/CORS/rate rules as the OFP inbox: it is the same handler, `handleInbox`, so no new function). The export goes up ONCE, from the start, while the first flight's OFP is fetched; every flight's panel row has two chips, OFP and ACTUAL, that spin together and settle on their own result (the ACTUAL chip says whether THAT flight is in the export, found by OFP number with `exportIndex`: ACTUAL ✓ / NO TIMES / NOT YET), the row icon waits for both, and there is no row of its own. The count and tiles are the flights; the summary note says how many flights the export held and how many were the pilot's, and an export failure counts as one FAILED. When the summary appears the list scrolls back to the last row.
  The CSV's OFP REF CODE equals the briefing's OFP number (`route.flightDetails.info.ofpNo`), so the flight is found exactly, no picking:
  `actualLookup.lookupActual` reads the newest exports and `cvrActual.findActual` takes the row (a flight listed twice, one row without times: the row with times
  wins). The figures live on the save as `actual` = `{ …figures, sentAt, attachedAt }` (IndexedDB; in the cloud entry; `row.actualAt` makes SYNC resend the
  entry, not the map). `attachOfp` keeps `actual` only for the same OFP number (`keepActual`). It is attached WITH the OFP when the OFP is added From CVR
  (`BriefingView` looks it up while the map is drawn, loader step ACTUAL DATA), and later by the ACTUAL view's ATTACH / REFRESH button.
  A briefing with no OFP has no Flight Details tab, so no ACTUAL view. Planned times are always the OFP's own STD / STA, never CVR's schedule.
  What is read: flight, reg, aircraft type code, flight types (the junk `|||` dropped), off block / take off / landing / on block, taxi out and in, block and
  flight time, PAX, ZFW, RTOW, actual TOW, fuel (off / on block, burn, uplift litres, extra above MBF, tankering / weather / traffic / tech / round up / over fill /
  in tanks, extra-burn notes), crew (PIC and SIC with who flew and who monitored, cabin ICC + CC, engineer / instructor / observers when listed).
  NOT read, by decision: CVR's own delay and delay codes, specific gravity, receipt, remarks (all empty or absent in the export), pictures, dispatcher, and the duty times as CVR prints them (see Duty times below). CVR's own mistakes are met, not hidden: times out of order (a wrong date on the on-block time) = `actualTimes` 'wrong':
  no profile, verdict or time differences, with a note. The ACTUAL view (PLANNED | ACTUAL, the Calculator's mode strip) leaves the plan as it is and folds in, in
  `--cp-actual` (green), a line under each plan figure, a flight profile drawn to scale under STD / STA (ground, climb, cruise, descent; the climb and descent shapes are
  for looks only), the verdict between STD and STA (against the OFP's STA), a strip per card for figures with no plan twin, and a crew card (cabin crew folded
  until tapped). Folds are `.fd-*` rules in index.css (grid 0fr / 1fr at `--cp-dur`). Chips: times, burn, ZFW, TOW green when less or early, red when more or late;
  block and arrival fuel green for plus. `TimeCol side` puts local beside UTC (Flight Details only; the Briefing tab's card keeps the stacked one).
  **Duty times (`public/cvr-send.js` `readDuty` / `crewDuty`, the `duty-YYYY-MM` inbox entry, `actualLookup.js`, `utils/dutyStamp.js`, `ActualCrew`'s REPORT / END line)** —
  the REPORT and END the pilot FILED on the flight's report, read off each flight's report page: `GET /VoyageReports/Details?reportId=` (the page's details button; a
  GET, run beside the OFP fetch), the crew table ("Crew Details … 5218 NAME CPT PIC - 25-Nov-2026 12:45 26-Nov-2026 00:02"), the PIC's row, UTC. They go up once, as
  `duty-YYYY-MM` (JSON `{ v: 1, flights: [{ ofpNo, flight, report, end }] }`, by OFP number, same inbox and handler as the export); the lookup puts the flight's own
  `{ report, end }` on `actual.duty`. Each flight shows ITS report's times (the first and second flight of a duty can show a different end). CVR sometimes prints the
  wrong DATE on the end (a day early, before the report): the end is the first time after the report with the printed hour and minute (`crewDuty`). A page that cannot be
  read only means no duty line for that flight; the summary says "Duty times read for N of M flights". WHY NOT WORKED OUT: the airline's rule (report = roster departure
  − 1 h 15, end = landing + 15 min) was tried first and checked against 12 real duties' printed times (13 report PDFs + the flight list): the end matched 9 of 12 exactly
  and the report 6 of 11, and it failed exactly on the disrupted or retimed days (the list's "D:" differs from the flight plan's STD), where what the crew filed follows what
  crewing said at the time. Do not go back to a rule without new evidence.
- **Backfill (done once on 28 Nov 2026; the tools are gone, the `since` option stays)** — CVR keeps flight PLANS (the XmlOFP packages) only about 4 months, sliding
  forward daily (28 Jul 2026 was gone on 28 Nov; "only packages uploaded from the app are stored"), while the voyage reports and the export go back much further (the
  export file ran from 1 Nov 2025). To bring the 33 briefings saved since 24 Sep up to date, `public/cvr-send.js` got `cfg.since` ('yyyy-mm-dd'): with it the bookmark reads
  every page of the flight list itself (`loadPages`: the page's own address with `pageNumber=1, 2, …` and its filters, stopping at the date, an empty page, a repeated page
  or 40 pages; worked on the real site), sends every flight from that date (OFPs, duty times; paced 350 ms apart) and the export for the whole range, cut by flight month
  (`splitExportByMonth`) into `export-YYYY-MM` entries (duty times one `duty-YYYY-MM` per month). It is no longer reachable from Settings: to run it again make a bookmark
  by hand like the normal one with `since:'2026-09-20'` added to `window.__cbCvr`. OFP inbox limit is 500, `LOOK_IN` 14 exports. A temporary UPDATE ALL button then went
  through the saved briefings (28 updated, 5 test briefings left alone): with an OFP number it attached the actual data and duty times; a manual briefing whose route AND
  date matched exactly one CVR flight in the OFP inbox got that OFP attached with the map redrawn (it opened each briefing and ran the usual OFP → From CVR job). It was
  removed afterwards (git history: commit 4c42940). What it showed: a manual briefing is dated by the day it was SAVED, which can differ from the flight's date (test
  briefings), and a briefing's OFP number can differ from the export's OFP REF CODE (one briefing found no actual data); neither was worth more code for one case.
- **Flight Details tab (`FlightDetailsTab.jsx`, `utils/ofpDetails.js`,
  `utils/flightDetailsCalc.js`)** — the briefing overlay's first tab, only for a
  briefing started from an imported OFP (`route.flightDetails`, built in
  `BriefingModule.jsx` and dropped if dep/arr were edited after the import;
  saved briefings keep it). `ofpDetails.js` reads the same figures from the
  XmlOFP and the PFP/PFB text into one shape: cost index, fuel, weights with
  their operational limits, each destination alternate's routing, remarks, the
  route as the OFP prints it, and FIR entry times (from the filed `EET/`, the
  departure FIR at 0:00). Each section fails soft to null, so an odd OFP still
  imports. Choices to keep: block fuel = T/O fuel + taxi (the PDFs leave it
  blank); arrival fuel = the PDF's "LDW FUEL", which the XmlOFP only gives as
  `ArrivalFuel` with the contingency still in it (so minus contingency);
  anything the named fuel lines don't cover shows as "Extra" so the bar adds up.
  Weight bars: share of the OPERATIONAL limit, one green-yellow-red gradient over
  the whole limit, its stops matching the legend's 70% / 80%. Only one format prints some items: MORA, pax/cargo, take-off
  alternate and EDTO status (PDF); commercial flight number (XmlOFP).
- **Briefing → "Go to duty log" (`BriefingView.jsx` `openLog`, `LogEditor.jsx` focus effect)** — the duty log tab is
  switched in FIRST and then the window closes (1x pop-out), so the tab's slide-in plays under the closing window
  (the overlay is mounted whatever the tab). After the close (+ the sector fold) the page glides to the linked sector
  and its row blinks twice (`.cp-link-flash` in index.css = kit `cb-blink`). With animations off: instant, no blink.
  Duty log → Open briefing is unchanged (the window's own pop-in).
- **Add OFP to a saved briefing (`BriefingView.jsx` OFP ▾ chip, `utils/ofpAttach.js`, store `attachOfp`)** — on the info
  row of the pilot's own saved briefings (not cloud copies), beside the DUTY LOG chip (a menu: Go to duty log / Change… /
  Unlink). The OFP chip follows the same rule as the DUTY LOG one (`LinkChips.jsx`): dashed "+ OFP ▾" while the save has no
  OFP (`MenuChip`'s `empty`), solid "OFP ▾" once it has. Its menu has a heading (Add OFP / Replace OFP once one is there) over
  the sources From file and From CVR; disabled offline, since the map picture is redrawn from CARTO. The file is read on the device
  (`readOfpFile`); a different dep/arr asks "Add anyway?". The From CVR picker passes `prefer` to `FromCvr`, which orders
  the rows with `utils/cvrRank.js`: same dep/arr and same date as the save first, then same dep/arr, each newest flight
  first. A CVR label names airports by IATA, so `data/iata.json` (IATA → ICAO, `node scripts/generate-iata.mjs`) maps
  them; the save's date is its OFP STD (else the day it was saved), matched as the UTC or the departure-local date.
  Only the Flight Details (`route.flightDetails`) and the route's waypoints (`route.routeText`, `data.routeFixes`)
  change: everything else in the save (name, airports, alternates, FIRs, weather/NOTAM/SIGMET, Satellite pictures) is
  left as saved, and the OFP's own alternates/FIRs are ignored. While it works a loader covers the whole map card (`SatLoader` `cover` + `OfpRouteArt`, chips `OFP_STEPS`, held for every
  step's turn like the other loaders), so the old picture, the live map under it and the swap are never seen; the window
  itself is NOT rebuilt (`App.jsx` keys a saved briefing by its id alone, not its route). The live map is photographed with
  the fix names on (SIGMET zones as of the save time, `sigmetsAt`) and the new picture REPLACES the old one
  (`mapSnapshot`/`mapView`); if the photo fails nothing changes. `ofpAt` on the save (also in `briefingRow`) makes the
  row show SYNC again, which resends the briefing and its map (`markBriefingUnsynced`, `pushOne`).
  **Remove OFP** (same menu, asks first, works offline; store `removeOfp`): drops `route.flightDetails` and `actual`, bumps `ofpAt`;
  the route line, map picture and everything else stay (the pre-OFP map no longer exists to go back to).
