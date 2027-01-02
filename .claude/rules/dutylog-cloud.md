---
paths:
  - "src/modules/dutylog/**"
  - "src/services/briefing*.js"
  - "src/services/cloudDelete.js"
  - "src/services/syncQueue.js"
  - "src/services/useSyncQueue.js"
  - "src/components/SavedBriefingsCloud.jsx"
  - "src/components/SyncStatus.jsx"
---
# Duty Log editor, sync, delete and offline briefings

- **Duty Log editor layout (`modules/dutylog/pages/LogEditor.jsx`, `utils/sectorNav.js`, `.dutylog-*` rules in
  `index.css`)** — the Remarks window and DUTY NOTES use `AutoGrowTextarea`: it keeps its starting height, grows with
  the text up to 1.5x that, then scrolls (no drag-resize handle). Sectors are one-line rows. Aircraft are always-open cards on a wide screen (`useWide()`, the same test as the CSS: two side by side, a single one centered at half width, no fold arrow) and one-line rows on a phone (always start closed; a big ▾ / ▴ button opens and folds them, reg · type · config on the row); REMOVE AIRCRAFT sits at the card's foot, REMOVE SECTOR at the left of the sector footer (‹ SECTOR x of y › on the right), both asking CANCEL / REMOVE first, so delete is never beside the fold button; unselected sector rows show no icon, the selected one a ●; each aircraft card is framed in its aircraft colour;
  sector: flight, route, aircraft chip), ONE sector open at a time. Wide screens (landscape or ≥640px): the rows in a
  left panel (`.dutylog-sector-panel`), the open sector's editor in a right column that stays in view (`position: sticky`); phone: the
  editor opens in place under its row. The open row has a TOTALS BOX under it (`TotalsBox`, figures in `utils/dutyTotals.js`, tested):
  the whole duty's TOTAL BLOCK TIME big (off block → on block, added over the sectors that have both times; "2 of 3 sectors counted"
  when some are skipped), then this sector's block time, flight time (T/O → LDG) and burn (fuel off − fuel on block; not counted if on
  is more than off). With one sector the block time is only the big number. The box folds open under the picked row and the one
  that was open folds shut (`Collapse`, per row); on a phone the editor does the same (`data-slot-open` marks the open one, and the
  page scrolls to it once the fold is done). `FOLD` sets Collapse's duration to match the moment it drops the content (the
  app-wide `.cp-collapse` rule in oxygen.css used to run 1.8x longer than that timer and cut the tall editor off; it is 1x now). Figures roll via `RollDigits`. The editor ends with ‹ SECTOR x of y › (buttons only, no keyboard arrows); ENG OUT is
  always shown and + ADD REMARKS is a button. Each sector has its own colour (`sectorRowColors`, 8, ordered so look-alike
  colours are never neighbours) on its row's left bar; the open sector's frame uses that colour all round, 5px on the
  left; the aircraft shows as a solid chip with white text and frames its card (`aircraftStripeColors`: dark ochre-brown and deep ultramarine, chosen to look nothing like the 8 bright sector colours — measured with CIEDE2000, keep it that way if you change either list). The same colours colour each duty's strip in the Duty Log
  list and the read-only `ViewedSector` (`LogList.jsx`). Borders there use separate width/style/colour props (`frame()`):
  a `border` shorthand next to `borderLeft` loses the left edge when React re-renders. A new sector/aircraft opens by itself; arriving from a
  briefing (`focusSectorId`) opens that sector. Limits stay 2 aircraft, 8 sectors (the add buttons read MAX…). The saved
  log data, the briefing links and the cloud sync are unchanged.
- **Row SYNC buttons (Saved Briefings list, Duty Log list)** — each sends ONLY its own row. Taps join ONE app-wide
  line (`services/syncQueue.js`, read with `useSyncQueue()`; keys `b:<id>` / `l:<id>` / `all`), shared by both lists
  and Settings' CREATE QR (a job `all`), and the uploads go one at a time in the order tapped: the running row shows
  SYNCING, the others "◷ QUEUED" (tap = take it out of the line); Settings' button shows QUEUED and waits too. The line
  lives outside React (keeps going across tab switches) and is not saved. A failure is shown per list
  (`error.briefing` / `error.log`) and the next row still goes; a 403 drops everything waiting. NOT in parallel on
  purpose: the per-log PUT reads the whole stored log array, changes one log and writes it all back (no transaction),
  so two logs sent together can lose one while the app shows SYNCED. Duty-log `put()` waits and retries once on a 429
  (20 requests a minute), like the briefing `call()`. `syncOneBriefing(id)` (`pushSaves` with
  one save, deletes nothing) and `syncOneLog(id)` (`pushLog` → `PUT /api/dutylog-sync?code=…&logId=…` body `{ log,
  deviceId }`: the server replaces or adds that one log in the stored array, same owner check and size limit).
  Linked items are NOT synced along (a briefing's cloud copy may lack its duty-log link until that log is synced).
  A log counts as synced when `updatedAt` <= the later of the global `lastSyncedAt` (set when the code is made or
  imported) and its own `logSyncedAt[id]` (`isLogSynced`).
- **Deleting removes the cloud copy (`services/cloudDelete.js`)** — there is no whole-device SYNC button any more.
  `deleteLog` and `deleteSavedBriefing` queue `{ kind, id, code }` in the duty log store's `pendingDeletes` (only with a
  sync code); each goes up through the sync line (DELETE `?logId=` for a log, `&kind=briefing&id=` for a briefing) and is
  kept until the server answers: retried on the next delete, app start or `online`. A 403 (another device owns the
  code) drops it. An item back on the device (import) is not deleted. Nothing is ever removed just because it is
  missing here.
- **Saved Briefings cloud backup (`services/briefingCloud.js`,
  `components/SavedBriefingsCloud.jsx`, `api/dutylog-sync.js` `&kind=briefing`)** —
  works like the Duty Log's backup and shares its sync code, owner device and
  function (Vercel is at the 12-function cap). Settings → About → Cloud sync has `CREATE QR` (makes the code and
  pushes the duty logs, then the saves) and, once there is a code, `QR CODE` (QR, code, COPY) and the CVR bookmark;
  the bookmark row is for Batik Air Malaysia only, and its COPY also unfolds the setup steps and the bookmark text (the ▶ by the row name opens and closes them); after that each row's SYNC sends changes and deleting removes the cloud copy. Each briefing is its own Firestore
  doc `dutylogs/<code>/briefings/<id>` (entry stored as a JSON string: Firestore
  refuses nested arrays) sent in its own request, since Vercel rejects bodies over
  ~4.5 MB. The map picture is never left off: it is cut into
  700 000-character pieces (`parts` subcollection, `mapParts` count on the briefing
  doc) sent BEFORE the briefing, so a briefing in the cloud always has its whole
  map; a rename does not resend it. The Satellite tab's cloud and winds pictures (`satSnapshot.image`,
  `windSnapshot.image`) go the same way, each in its own pieces (`parts/sat-<n>`, `parts/wind-<n>`, counts
  `satParts` / `windParts`, `?what=sat|wind`), because the text (NOTAMs, weather) plus pictures can pass the
  900 000-byte document limit (a real WMKK→OPKC briefing was 1.05 MB); the entry is sent with `image: null`.
  The row summary carries `satAt` / `windAt` (the pictures' `takenAt`): a different time re-sends only that
  picture. Pieces of a replaced picture are left behind until the briefing is deleted. `call` waits once and
  retries on a 429 (150 briefing requests a minute).
  "Synced" per row = `briefing.cloud.synced[id] ===
  name` (localStorage `cb-briefing-cloud`). The "Have a code?" box on the Saved
  Briefings list VIEWs read-only, as rows in the Saved Briefings style
  (`BriefingRowText`, drawn from a small `row` summary — `briefingRow()` — stored
  beside each cloud briefing so the list needs no download; a briefing uploaded
  without one is re-sent by its row SYNC, map not resent; tapping shows
  `Dots`/`.cp-row-bar` loading; looking a code up shows the Duty Log's
  `ScanViewfinderLoader`; `components/SyncStatus.jsx` is the per-row sync
  status shared with the Duty Log list: spinner + SYNCING, then a SYNCED pop;
  the Settings card shows progress via `syncSaves`' `onProgress`) (tap a row: `openViewedBriefing` opens that one
  briefing as a "Cloud copy · read-only" overlay, `briefing.viewed`, nothing stored
  or claimed, and the METAR/TAF, NOTAM and SIGMET tabs are left alone until its
  "view all NOTAMs" link pauses it), IMPORT replaces the device's saves and makes the
  code this device's code. Tested against a fake Firestore only.
- **Offline briefings** — all four briefing buttons (Briefing, METAR/TAF,
  NOTAM, SIGMET tabs) are disabled offline; there is no offline reuse of a saved
  briefing in `openBriefing` (reopen saves from the Saved Briefings list).
