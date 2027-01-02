---
paths:
  - "src/modules/prayer/**"
---
# Prayer times

- **Prayer times (`modules/prayer/services/`)** — JAKIM has used Fajr **18°** (not 20°) since 2020; Aladhan's method 17 still says 20°,
  so `prayerTimes.js` never shows its numbers for id 17 (`trustApi` recalculates with `methods.js`). In Malaysia (box in
  `jakimAPI.js` `inMalaysia`; Auto or JAKIM, Shafi'i only) the times are JAKIM's own e-Solat year table for the zone
  (`api.waktusolat.app/zones/{lat}/{lng}` finds it, `takwimsolat&period=year` has the times, CORS open; saved in localStorage
  `prayer-jakim-v1`, so Malaysia is exact offline). The year table spells August "Ogos" and the month table "Ogo...": parse the
  first 3 letters. Table-less fallback = id 17 in `methods.js`: 18/18 plus JAKIM's ihtiyat minutes fitted to e-Solat (within ~1 min).
  `methods.js` also carries Aladhan's own per-method minutes (Diyanet, Dubai, Lisbon, Jordan) so offline equals online; Umm Al-Qura
  Isha is 120 min in Ramadan (`isRamadan`, `adhanLocal.js`). Auto asks Aladhan, which picks the NEAREST reference city (Sydney got
  Indonesia's 20°), so `autoPickIsLocal` (radius per method, default 1000 km) swaps a far pick for MWL. Cache key is `-v4`: bump
  it whenever a rule changes, or old times stay for 8 days. Benchmark when checking: e-Solat, not Google (Google differs 1-2 min).
