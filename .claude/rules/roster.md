---
paths:
  - "src/modules/roster/**"
  - "src/utils/roster*.js"
  - "src/utils/pixelAvatar.js"
  - "src/utils/expiry.js"
---
# Roster

- **Roster (`modules/roster/`, `utils/roster*.js`, `utils/pixelAvatar.js`, `utils/expiry.js`)** — Flight Operations tool (v4.1). The user imports
  their own roster PDF (the MASTER = "you", first import) and other people's (max 10 people, `MAX_PEOPLE`; 12 months each, `KEEP_MONTHS`); everything is read on the
  device with pdf.js (`pdfText.js` `pdfToItems`), never uploaded for parsing. Formats: Batik list (NCK/VPWS), Batik calendar grid (AR) and
  Firefly; `rosterParse.js` detects the layout and `PARSER_VERSION` (bump it with any parser fix: stored rosters are re-read from
  their saved PDF on load). Roster shape: `{format, airline, person, period, month, duties[], hotels[], printed, issues[]}`; duty kinds
  flight / standby / training / off / leave / ro / awol / other (RO = request off = free; AWOL and unknown codes are busy and flagged
  "to check"; every row the parser could not read is in `issues` and shown on the import sheet, never dropped). Batik times are local
  Rule for every parser: a duty it sees but cannot read goes in `unread` (its date, or null) and `rosterParse.keepUnread` turns
  it into a busy 'UNREAD' day; one bad duty is caught on its own, never the whole file (`rosterParse.test.js` damages the fixtures to hold this).
  Firefly print quirks (`rosterFirefly.js`): a page can end as low as y≈50 (only footer text is skipped there), the next page
  can put a flight number above its start time, and a crew list need not start with its captain (lists are split by where they
  sit, `splitCrewByCentre`).
  and turned to UTC through the airport's zone (`rosterTime.js`, airports.json + iata.json). Real roster PDFs are never committed:
  tests use anonymised pdf.js-item JSON in `utils/__fixtures__/`. Stored in IndexedDB `cb-rosters` (`rosters`: id `AIRLINE:staffNo:month`,
  `{roster, pdf, v, addedAt}`; `meta`: `order` = strip order + master, `expiry`, `sync`). Day logic is in the owner's base-local zone
  (`rosterCompare.js`: `dayCell`, `liveStatus`, `covers` — a date outside a roster's period is NOT counted free).
  Day rows stay base-local, but a duty's report / release TIMES are shown in local station time as the PDF prints them (`reportTz` / `releaseTz`).
  `liveStatus` 'layover' = off duty with the last landing away from base; the crew list's flight progress bar follows rostered times only.
  `rosterStats.js`,
  `rosterIcs.js` (master's flight / standby / training in UTC, leave all-day), `rosterWidget.js` (Home Next duty, loaded with dynamic
  import so the main bundle stays light). UI: header (no clock), then tabs ROSTER / STATISTICS / QUALIFICATIONS via `ModeStrip`. Add roster is an icon button: in the title bar on a phone,
  right of the month selector on an upright tablet, and a dashed ADD ROSTER button under the crew list in side mode
  (hide / show crew is a slim handle on the list's edge). The month selector sits on the tabs' row, right-aligned (short month names under 760px;
  a phone has no room and puts it on the faces' row). In side mode the faces head the crew list's column, so the table starts level with them
  (list hidden: they go back above the table). The ROSTER tab is
  the crew list (`CrewList.jsx`: the master's live card,
  then one slim row a person in `order`; ▶ opens the details with the ⋮ menu: make master / calendar file / remove; tap a row = move to front and compare) and the month table. "Side" mode (module ≥ 820px, landscape, over 500px high) puts the list left of
  the table with the hide / show crew handle (saved per device, `cp_roster_crew_hidden`); hidden, the table shows as many as all 10 and its column
  headings carry status and countdown. Otherwise the list sits above the table (first 4 + ALL n). A route shows whole where the cell has room, else `KUL-KBR-KUL… · 4` (`Long` in `MonthTable.jsx`, by CSS alone); live cards and the widget always shorten more than four airports (`routeShort`). A block reads route, then times and flight number
  (`blockText` in `rosterUi.js`); columns under 170px (`smallColumns`) leave the number out, under 130px (`narrowColumns`) they use short lines ("Off 06:00", "↓ SYD 08:00") and the number gets its own, except on a phone, which never shows it.
  **Hiding a column (`utils/rosterColumns.js`, not on an upright phone)** — tap an avatar in a heading: the column slides away and the avatar flies,
  faded, to the strip at the table's right (`dock`, 38px, only there while someone is hidden); tap it there = back as the last column. Either way the person goes
  to the bottom of the crew list (`sendToBack`, synced with `order`); hidden rows are dimmed under all others. With more people than columns, `kept` holds a
  place for those brought back; a tap on a crew row brings that person to the front and unhides them. The master is never hidden (their heading is not a
  button; change master with Make master in the crew menu). The last column cannot be hidden, and a month where
  only hidden people have a roster shows them. Saved per device and per sync code (`cp_roster_columns`), not synced.
  **Phone (module under 600px wide, not side mode)** — no crew list: ONE live card (`PhoneCard`; in flight the local departure and arrival times sit under the bar; its top line runs the full width so "SBY 11:00–19:00" fits) and two columns, you and one other person. The second heading (`SwapHead.jsx`)
  is that person's large face, its name beside it, then everyone else as small overlapped faces in two columns. Names there, on the live cards and in the crew list are `shortName` (the words before bin / binti / a/l …, three at most). Tap the large face = the next person and their live card, tap your
  own face = your live card (a coloured line marks whose card shows), tap the small faces = the crew menu (`CrewMenu`, dropped over the table: name, status, time to go). The small faces
  are EVERYONE else, also those without a roster in the months shown, so nobody is out of reach. The large face trades
  places with the small one (`spots` is read before React moves them, so a quick second tap carries on from there). Who is picked is local state only: not saved, not synced, and it does not change `order`. The page is at least screen-high so the table
  (and the side list) scroll inside (`.cp-roster-page` in index.css; a phone held sideways keeps a nearly full-screen table). `App.jsx` lets
  `<main>` grow to 1600px for this tool only, and only on the ROSTER tab: STATISTICS and QUALIFICATIONS shrink it to 960px (`data-roster` on the module root, `main:has(...)` in index.css, gliding both ways). Text uses the app's mono font at weight 500 and the 9px dim
  uppercase labels; avatars are 16x16 pixel busts in airline uniforms (`pixelAvatar.js`, palette is artwork, not theme): one picture and outline per crew
  rank (captain shield, FO octagon, senior cabin pentagon, cabin crew squircle), clothes in the person's colour; any other rank is a circle with one of ten ground roles picked from the staff number. Every avatar uses `Face`;
  A person's colour is a number stored on the record (the Duty Log's 8 sector colours, then grey and brown; `color`, `giveColors` in `rosterUi.js`: kept for good, one person's months share it,
  a new person takes the lowest free one; not synced, so another device may give another colour).
  **The table places a flight on the day it departs** (`dayView` in `rosterCompare.js`; local date as printed), so a night duty is not
  written on both days: a date with departures shows just those legs; a date with none, away from base with the next flight leaving
  from that station within 7 days, reads LAYOVER (busy, so never free); a flight that only lands that day reads "↓ … lands".
  **Quiet days, one frame a trip** — duty days are tiles in their duty colour, free days are plain dim text. A night stop (lands away, next leg leaves from
  there 5 h or more later: `stays`) joins its days in one teal frame (`--cp-away`) from the flight out to the flight back, with the city and nights
  written once (`tripRows` gives each row's `up` / `down` / `label`; a row edge that is `open` is dashed: the trip goes on outside the table). Today's date is a solid `--cp-today` block, with no band across the row.
  City names come from `cityOfIata`; its `CITY` list corrects airports the database files under a nearby town (KUL Sepang, DPS Kuta).
  Deadhead legs are named on their own `DH AAA-BBB` chip.
  **Two duties on one date** (`dayBars` in `rosterUi.js`): a night flight home and a new duty the same evening show as two thin bars
  in the one row, each with its route and report time (departure time for the duty that began the day before; no time in slim columns).
  **AirAsia** uses Batik's calendar report (airline `AK`, page says AIR ASIA; all in `rosterBatikGrid.js`): flight numbers printed
  without letters (shown as AK…), `A` / `E` before actual / estimated times, `Delay` lines, a second duty or a REST / SRST code
  under a duty in one column, crew listed by pairing (`A0188` = flight 188). SOFF = day off, ROFF = requested off, `KU..` = home
  standby. Printed REST / SRST go to `roster.restDates`, which `restDay` obeys before its own rule. Only the calendar layout has been seen.
  **Rest day (`restDay`)** — at base, no report that date, nothing printed for it, and one of its two local nights (8 h free
  between 22:00 and 08:00) is lost, so it is not a day off. An empty day gets a dashed REST DAY box, a day that also shows a
  departure has its tile cut by a slash, the duty on the left and REST on the right (rows never grow); Statistics counts it on its own and it never counts as a shared off day (not yet: the user wants that later). Down route stays LAYOVER.
  **Shared off days (`sharedOff` / `linkGroups` in `rosterCompare.js`, `LinkToggle` in `MonthTable.jsx`)** — a chain between every
  two neighbouring columns. Each unbroken run of closed chains is a group, the master's or not; a date everyone in a group has off (day
  off, annual leave or Request Off; rest days not yet) turns that group's cells into one green "Free from duties" bar, not tappable.
  On a change (link or column, never on opening or scrolling) a new bar slides in from the left and a dropped one slides back; a group
  that grows or shrinks stretches its bar, words centred (`Bars`; `nameGroups` keeps a group's identity).
  Hiding a column keeps a bar while two of its group stay. On a phone (`SwapHead`) a name with no room beside its face goes under it
  and the heading grows.
  Links belong to the column places, not the people (whoever moves in takes them over), start as master + column 2 only, and are saved
  per device (`cp_roster_links`). With two or more columns every heading is a soft card in the person's colour with the colour bar
  along the bottom (`cardBack` / `CardBar` in ui.jsx) instead of the left edge, and each chain (no button box, 36px, 30 in slim columns)
  sits half on each card. Columns under 170px put the face above the name, the chains level with the face. Linked: each ring in its
  person's colour. Unlinked: grey, the middle link hanging unhooked. A phone has two columns and so one chain (`SwapHead`; the card
  shown in the live card has the full bar, the other a dim one). It replaced the old "All free" bar.
  Live cards write a flight as its number in a chip (`Flt`, ui.jsx), then the route, and a standby with start and end (`dutyTimes`).
  Every live card (yours, the phone's, an opened crew row) shows the current month's block hours (`monthBlock`:
  whole month rostered, deadheads out; hidden with no flight that month), coloured green to yellow to red against 75 h
  (`blockColor`: 900 h a year over 12 months). At the top right with BLOCK HOURS under it; the wide card has it at the far
  right before ⋮; the phone card shows a larger bare figure at the top right, at the end of the name line. Beside the figure the name and
  status wrap, never cut (your card, an opened row).
  Live cards are `cp-card-bg3 cp-roster-live`: they follow Card style, but Glass leaves out the blur there, which would trap
  the ⋮ menu's tap-outside layer inside the card. Dim text on a card is `--cp-muted`, not `--cp-dim`.
  Table only: statistics, the crew list and the widget still go by duty.
  The table is continuous: it runs from the picked month through `settings.rosterMonths` months (1-6, default 2, Settings → Modules →
  Roster; `monthWindow` / `windowDates` in `rosterMonths.js`), one column a person (all their months merged, `has(date)` says which
  dates a roster speaks for: the rest read NO ROSTER and never count as free), a month heading before each month.
  The table runs past the month's last day to the last printed duty of anyone shown (`tableDates`, small JAN under those dates);
  statistics stay inside the roster's own period.
  The month table opens on today minus two in the current month, any other month at its first day. Today's view never starts in the middle
  of a trip (`topRow`: a later row up to today, else an earlier one that keeps today on screen; only the master's trips count, other people's may be cut), and `makeRoom` adds
  space under the last row so that row can reach the top. It is placed by a rect-measuring loop (`settle`, MonthTable) because iPad Safari scales `offsetTop` under the app's zoom; its sticky header is one open sheet with the rows (card colour, same column gap, soft fade);
  roster icons in all three sets (`public/icons/set-a|set-b/roster.svg`, emoji 👥). Reset All does NOT wipe rosters (user data).
  Opened crew rows close again when anyone is hidden or shown, the crew list is hidden or the tab changes.
  The master is marked by a bold name and a 6px gradient top bar (`--cp-plate-*` in index.css, one colour when a single accent is picked) on its live card (not a frame or a star). Every column heading has the same 4px left edge in its person's colour (`ColorEdge` in ui.jsx; no divider between columns; headings end level on the header's rule, the top tile starts 4px under it); your tiles are filled with the whole duty colour; other people's are tinted (`--cp-tile-soft`) behind a full-colour left edge.
  **Months (`utils/rosterMonths.js`)** — records stay one per person-month; the UI works in people (`personKey`). `MonthPicker` (‹, month and year
  lists, ›; go to this month is on the left, on STATISTICS only: on ROSTER the table's own today button scrolls to today and leaves the picked month alone; only when today is not in the table does it bring up the current month, from its first day, then scroll) on ROSTER picks a month ANYONE has (the master may have none: their column is left out
  and a line says so) and on STATISTICS a month the master has; it opens on the current one. The crew list and the Home
  widget use `mergeMonths`. REMOVE removes every month of a person.
  **STATISTICS (`StatsTab.jsx`, `monthStory` in `rosterStats.js`)** — the master only (the code avatars are hidden there): a month route map (`monthMap` in `rosterMap.js`, drawn by `CartoRouteMap`'s `lines`: one 1px line an airport pair, solid once a leg
  has landed, else dashed, grey only if never operated; offline = outline map; no calendar, duties open from the ROSTER tab; flight duties only), then PROGRESS (`Progress`: month totals of hours, sectors, flight duties | dial with the percentage done | the same left to go, dial on top on a
  phone; the next flight under them) across the whole width, four titled panels, always open (DUTIES = ring, unknown days read Others; SUMMARY = duty hours, sectors, longest duty, longest work run, off days;
  Layovers = a flag card a country, nights counted by `layovers`; Places visited = airports by country, the base's first, `placesVisited`); from 640px the panels
  sit two by two. RECORDS under them (`records`: longest sector, most flown route, straight-line km; deadheads left out). App mono font only. Every panel is framed and tinted in
  its own colour like a Qualifications month block (`HUE`, the map too; cards that touch never look alike), inner cards on `--cp-bg2`; a
  panel has a title and at most one summary figure, never a sentence repeating its numbers. Opening the tab counts the figures
  up and fills the dial and ring (`useGrow`, off with animations off).
  Duty colours are fixed per duty type (`KIND_COLOR` + `colorKind`): non-duty days (off, RO, leave) share grey, green is only for
  shared off days, and flights do not follow the accent. Nobody's tiles or name are dimmed (dim reads as inactive).
  **FTL (`rosterFtl.js`)** — per duty only, through `computeFTL`: acclimatised to base, two-pilot crew (cabin rank = cabin crew), report
  time in base-local, preceding rest from the previous busy duty's release, planned FDP = report to last arrival; no weekly / monthly /
  yearly limits. The detail sheet says so. 'tight' = within 30 minutes of the maximum.
  **View by sync code (`utils/rosterView.js`, `services/rosterViewCloud.js`, `components/RosterCodes.jsx`)** — one code window for Roster, Briefing and Duty Log (`components/CodeWindow.jsx`: TYPE by default | SCAN with the camera inside the window, running only there; recent codes as rows with the middle hidden; `CodeEntry` = the "Have a code?" row that opens it; each module keeps its own remembered codes). A row above the roster, its first face in line with the tabs,
  switches between MY ROSTER and up to 5 remembered codes (`cp_roster_view_codes`, named after the owner); The row is your pixel face, then the other buttons: each code is its owner's pixel face (`seed`, kept with the code; letters until known) in their colour (`colorCodes`) with an eye badge (the faces not in view are grey and dim) for view only, and a QR one that adds a code; tapping the
  open code closes it. The module always opens on your own roster; a device with none opens on the code viewed last (`viewCodes.js`:
  `cp_roster_view_last`, `App.jsx` fetches it at app start with `preloadView`), its row starting with a square add roster button, and only with no code remembered on the add roster screen, which has the
  code box (no switching row there). A code being fetched shows the Duty Log's `ScanViewfinderLoader`; a refresh of one already open shows a spinner. The state is a chip at the title's top right (`ViewChip`): green VIEW ONLY · code, orange OFFLINE / NOT UPDATED with the saved time, red FAILED which a tap turns into the reason. Viewing only GETs the `kind=roster` backup. Each remembered code keeps a copy on the device
  (`cb-rosters` meta `view:<code>`: the read rosters, no PDFs, no qualifications; never backed up), shown at once and offline (`OFFLINE · …`); a refresh downloads only new or changed rosters, 5 side by side.
  Removing the code, or a cloud that has nothing under it any more, deletes the copy (`forgetView`). No tabs, no add,
  no menu, own rosters untouched. The owner is whoever backs up under the code; anyone holding the code can also see its duty logs.
  **Duty window (`DutyDetail.jsx`, `utils/rosterMap.js`)** — titled with the destination city (`destOf`). A flight duty starts with its route on the Briefing's `CartoRouteMap`
  (`legs` = sector numbers, `lineColor`, `still` = no gestures, so a finger scrolls the window); offline it offers the outline map. Under it the
  tabs FLIGHT / CREW / LIMITS (the window grows to a taller tab and never shrinks back; on a phone held sideways the map stands beside them). Local station time is large and white; UTC is always a small gold outlined tag that says UTC.
  Leg cards show each city's country flag (`CountryFlag` in ui.jsx). Each leg's line is the same length with a side-view plane pointing to the arrival. A night stop or layover (also for a flight that lands past midnight) is one line at the foot of the window: a bed-and-zzz icon and "City, Country"
  (`placeOfIata`; NRT reads Narita there, Tokyo everywhere else).
  The roster does not create or open duty logs. **Qualifications** (`ExpiryTab.jsx`, `utils/expiry.js`, stored as `expiry`): added in
  a window (16 full-name items in `utils/expiryItems.js`, or your own); an empty date = no expiry, listed last. The two most urgent dated ones sit on
  top, large (`NextUp`), then a year calendar
  (12 month boxes in one row from 640px, else two rows of 6; the items' own coloured `ExpiryIcon`s in a box of the urgency colour; opens on the year of the
  earliest expiry), and the list under it: EXPIRED, one block a month, LATER, NO EXPIRY, each block in its urgency
  colour. The top two are in the list as well. Date logic: `timeline` in `utils/expiry.js`. From 640px the list is two columns
  (date order: cut where half the cards are, `halves`; A–Z: half each). **Lines** run from each calendar month to
  its block (or to each card where there is no month block: expired, later, A–Z), down lanes between the two columns (one column:
  in the right margin) (`Wires`, geometry in `utils/expiryWires.js`; measured off the screen and followed while cards glide).
  A tap on a month box or heading fades everything else.
  Sort: Earliest expiry (default) or A–Z (one flat list, `cp_roster_quals_sort`); sort, + and the year (‹ year ›, which drives the
  calendar) sit in the title bar on a phone, else in the tab row. Every card has a pencil, and a paperclip when it has a file (opens the file straight away). Cards are not pressable: only the pencil opens the window (what / when it expires / its file; Delete is in there too and asks
  first, `ConfirmDeleteModal`). ATTACH FILE in that window keeps ONE file (PDF up to 10 MB, or a picture redrawn as a JPEG of at most 2000 px) per qualification
  (`services/qualFile.js`, `FileViewer.jsx`; the window shows its first page as a thumbnail, a tap opens the file). It is stored on this device only, in the `meta` store as
  `file:<id>` (`store.files` = which ids have one), and is NEVER part of the backup: whoever holds the sync code can read that. Replacing or
  removing asks first and takes effect on SAVE. Deleting the qualification, here or on another device, deletes its file. The input has no
  `capture` on purpose: iPhone and iPad then offer camera, library and files.
  **Backup (`services/rosterCloud.js`, `utils/rosterSync.js`, `api/dutylog-sync.js` `&kind=roster`)** — under the Duty Log's sync code, in
  the same inbox handler (no new function; closed to the CVR site): each PDF as base64 (id = `syncId(rosterId)`, label name · month),
  plus one `roster-settings` JSON entry (master, order, expiry, `removed` = { cloud id: time }). One pass (module open, every change,
  app back on screen): merge settings (newer copy wins, deletions add up), drop what another device deleted, DELETE what this one
  deleted, pull what is missing or newer in the cloud, push what the cloud lacks or has older (a pulled or sent roster keeps the cloud's sent time as `addedAt`, so
  it is never sent back). A pass reads deletions afresh at every step (a delete made mid-pass once came
  back) and runs once more if asked for meanwhile (`rosterCloud.test.js`). Importing a month already stored asks "Replace?" first. No sync code = device only. Anyone holding the code can read the rosters. Not tested against a live
  Firestore, only the fake one (`api/_dutylog-sync.test.js`) and the pure `rosterSync` logic.
