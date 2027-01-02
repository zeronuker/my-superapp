---
paths:
  - "api/**"
  - "src/services/notamAPI.js"
  - "src/services/routeAPI.js"
  - "src/services/weatherAPI.js"
  - "src/components/Aerodromes.jsx"
  - "src/components/RouteInput.jsx"
  - "src/components/CartoRouteMap.jsx"
  - "src/components/METARTAFCalculator.jsx"
  - "src/components/NotamViewer.jsx"
---
# NOTAM, route, airport and map data sources

- **NOTAM (`api/notam.js`)** is live via the autorouter.aero API (OAuth, free).
  Requires `AUTOROUTER_EMAIL` / `AUTOROUTER_PASSWORD` in Vercel env vars — these
  are the account login email/password (autorouter uses them as the OAuth
  client_id/client_secret). Verified working against WMKK.
  autorouter allows only **20 valid tokens per account**; going over answers
  `toomanytokens`. Their docs say a token lasts an hour, but the live reply
  says `expires_in: 259200` (**3 days**), so every login holds a slot for days.
  Both autorouter functions log in through `api/_autorouterToken.js`: it keeps
  the token until a caller gets a 401 (no clock of its own), makes callers that
  arrive during a login wait for it, pauses 30 s after a refused login, and logs
  every login / failure (no secrets) so tokens taken can be counted in the Vercel
  logs (they only keep ~70 min). The token is also kept in a **durable shared
  store** (`api/_tokenStore.js`): Firestore doc `appSecrets/autorouter-<VERCEL_ENV>`
  (the same Firebase project as the Duty Log), AES-256-GCM encrypted with a key
  derived from `AUTOROUTER_PASSWORD`, so a cold start or the other function
  reuses it instead of taking another slot. Vercel's Runtime Cache was tried
  first and forgot the token within hours — do not go back to it. Every store
  call has a 5 s limit and any failure just falls back to logging in. Firestore
  rules deny all client access (`allow read, write: if false`); keep it that way.
  Their Terms say API use needs an "API usage agreement" (never asked about).
  `fetchNotams` sends ONE `/api/notam?icaos=A,B,C` request per briefing (max 12
  locations, paged 100 rows at a time) instead of one per airport, and only
  sends 4-character codes (autorouter rejects the whole batch for one typo).
- **Pasted route (`api/route.js`)** — the optional ROUTE box in the Briefing
  tab's manual form (`RouteInput.jsx`; METAR/TAF, NOTAM and SIGMET no longer
  carry a route, so an old one cannot draw for another flight on the same city
  pair). `utils/routeParse.js` keeps only the
  fixes (airways, SIDs/STARs, runways, DCT dropped: autorouter does not know
  the Asian airways and mixed up duplicate names when they were sent), the
  function asks autorouter's flight-plan parser for each fix's position (parse
  only, never files), and the Dark map draws the line. Fixes autorouter lacks
  go in `src/data/fixOverrides.js`. SIDs/STARs and airway bends are not drawn.
  The manual form has ONE paste box (`RouteInput.jsx`, grows with its text) for either that route or the OFP's
  `(FPL-…)` block with the Flight Remarks (`parseFplBlock` / `parseEnrouteAlts` in `utils/ofpParse.js`): it fills
  departure, arrival, destination alternates, FIRs and the enroute alternates (the `ENROUTE ALT` line minus
  dep/arr/dest alts) and sends the route as names only. The whole text is re-read at every change; what it finds
  replaces the form's values (`pasteFill`); a flight plan with no ENROUTE ALT line CLEARS the enroute alternates
  so an earlier flight's never stay (paste the remarks too, together or after). Several flight plans pasted: the
  last wins, with only the remarks under it. Enroute alternates have NO limit anywhere (the old
  cap of 5 is gone from Briefing, METAR/TAF, NOTAM and SIGMET; `padEnroute` keeps the state array at least 5 long).
- **AeroDataBox (`api/aerodatabox.js`)** only does one thing now — airport
  runway data (`/airports/{icao}/runways`), used by METAR/TAF's wind-component
  calc. Requires `AERODATABOX_API_KEY` in Vercel env vars (X-RapidAPI-Key from
  rapidapi.com/aedbx-aedbx/api/aerodatabox). There is no flight-status/gate
  lookup here or anywhere else in the app — Malaysia Airports' gate finder
  (`api/gatefinder.js`) uses Malaysia Airports' own public API directly, not
  AeroDataBox or SkyLink.
- **Melbourne and Sydney in the Aerodromes tab** (`api/_airports.js`,
  answered by the same `api/gatefinder.js`, because the project is at Vercel's
  12-function cap) — read from the airports' own website endpoints, keyless and
  undocumented, so they can change or block us: Melbourne
  `/api/data/search` (gate in the list), Sydney `/_a/flights` (list only; the gate
  is in one `/_a/flights/<no>/<id>/departing|picking-up` call per flight, made
  only for the up-to-25 flights returned and skipped for finished ones). Both are
  translated into the Malaysia flight shape. Codeshare names: from that day's
  flights, then the Malaysia airline list in `Aerodromes.jsx`, else the
  bare flight number. Times are airport-local; today starts an hour ago.
  `vercel dev` cannot serve the Vite app here; verify the UI with `npm run dev`
  plus the handler run directly in node.
- **Perth and Brisbane (aviationstack)** — their own sites sit behind bot checks
  (Cloudflare / "Client Challenge") that block server requests, and getting past
  those is not on, so they use aviationstack's FREE plan (`/v1/flights`, needs
  `AVIATIONSTACK_API_KEY` in Vercel env vars; without it the tab says "not set
  up"). The plan is ~100 requests a month and non-commercial, today only (any
  other date is `function_access_restricted`), so the UI limits these two to
  flight-number search, today, and `fetchAviationstack` does one
  `flight_iata` + `dep_iata`/`arr_iata` request per search (identical searches
  within 10 min reuse the answer, in memory only). Limit errors come back as 429
  `usage_limit_reached` / `daily_usage_limit_reached` / `fair_use_limit_reached`
  (allowance used up) or `rate_limit_reached` (short throttle); the quota's reset
  date is not documented anywhere reachable, so read it off the dashboard. Each codeshare partner comes
  back as its own record beside the operating flight; `fromAviationstack` folds
  them. Times are airport-local labelled "+00:00". Gates matched the airports'
  own sites on 9 of 10 checked flights (small regional flights can lack one, e.g.
  WO342); there is no gate-open/boarding status, so the gate box stays grey.
- **CARTO basemaps (`CartoRouteMap.jsx`)** — the briefing's Dark/Vector map
  tabs load vector styles directly from `basemaps.cartocdn.com` (client-side,
  no proxy). CARTO now requires an API key on every basemap request (this
  used to be optional); get a free one at carto.com/basemaps/apikey and set
  it as `VITE_CARTO_API_KEY` in Vercel env vars. Their query param is `key`,
  not `api_key`. Without a key, the map tab shows "Map unavailable".
- **SkyLink (`api/skylink.js`)** is fallback-only for METAR/TAF and NOTAM —
  aviationweather.gov and autorouter.aero are always primary (see
  `weatherAPI.js` / `notamAPI.js`), SkyLink only gets called if those fail.
  Its `aircraft` / `aircraft-performance` resources exist in the proxy but
  have no frontend caller currently.
