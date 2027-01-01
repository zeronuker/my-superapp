import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { useCalculatorStore } from '../store/calculatorStore'
import { usePresence, animDurationMs } from '../useTransitionAnim'
import PageSwitch from './PageSwitch'
import { createPortal } from 'react-dom'
import { fetchWeather } from '../services/weatherAPI'
import { fetchNotams, autoDetectFirs, NOTAM_CATEGORIES } from '../services/notamAPI'
import { fetchAllSigmets } from '../services/sigmetAPI'
import { lookupRoute } from '../services/routeAPI'
import { buildRouteLine } from '../utils/routeParse'
import { FIX_OVERRIDES } from '../data/fixOverrides'
import { syncModuleCaches, BRIEFING_METAR_HOURS } from '../services/briefingSync'
import { lookupAirport } from '../data/airports'
import { readOfpFile } from '../services/ofpFile'
import { ofpToFields } from '../utils/ofpParse'
import { flightDetailsFrom, ofpWaypoints, ofpMismatch, applyOfp } from '../utils/ofpAttach'
import {
  CAT_COLORS, WIND_COLORS,
  getMetarFlightCat, getWindSev, tokenizeRaw, parseTafSegments,
  getRoleStyle,
} from '../utils/metarSeverity'
import { filterSigmetsByFir, reviveSigmets, sigmetsToGeoJSON } from '../utils/sigmet'
import { featuresAt, tapOnContainedImage } from '../utils/snapshotHit'
import { notamText } from '../utils/notamText'
import { autoBriefingName, findOldest, isAtCap, formatSnapshotStamp } from '../utils/savedBriefings'
import { BRIEFING_SAVES_CAP } from '../store/calculatorStore'
import SigmetCard from './SigmetCard'
import RadarSweepLoader, { computeAnimDuration } from './RadarSweepLoader'
import WindyRouteMap, { hasWindyLoadedBefore } from './WindyRouteMap'
import CartoRouteMap, { hasCartoLoadedBefore, sigmetPopupEl } from './CartoRouteMap'
import OfflineCoastlineMap from './OfflineCoastlineMap'
import FlightDetailsTab from './FlightDetailsTab'
import FromCvr from './FromCvr'
import SatLoader from './SatLoader'
import OfpRouteArt from './OfpRouteArt'
import { OFP_STEPS, OFP_CVR_STEPS, holdForLoader } from '../utils/loaderSteps'
import { lookupActual } from '../services/actualLookup'
import { briefingDates } from '../utils/cvrRank'
import SavedSatellite from './SavedSatellite'
import BriefingTabBar from './BriefingTabBar'
import Seg from './Seg'
import Collapse from './Collapse'
import ChamferFrame from '@brand/ChamferFrame'
import useDutyLogStore from '../modules/dutylog/store/dutylogStore'
import { resolveLinks, rankSectors } from '../utils/briefingLink'
import { writeLink, clearLink } from '../services/linkSave'
import LinkPicker from './LinkPicker'
import { AddChip, MenuChip } from './LinkChips'
import { useScrollLock } from '../useScrollLock'
import { sectorItem, briefingName, linkedSectorName } from './linkItems'
import Chevron from './Chevron'

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

// One fixed color per section (independent of the user's accent theme, same
// precedent as ROLE_COLORS in metarSeverity.js) so each section of the
// briefing reads as its own block at a glance. Hues are spread ~50-70°
// apart for real contrast (the original blue/violet pair sat only ~30°
// apart and read as near-identical) and avoid green/red/yellow, which
// METAR severity already claims inside the airport cards.
const SECTION_COLORS = {
  depArr:  '#2563EB', // blue
  destAlt: '#9333EA', // purple
  era:     '#0D9488', // teal
  notam:   '#D97706', // orange
  sigmet:  '#DB2777', // pink
}

// One section of the briefing — colored title + divider, and a faint tint
// over the whole block so sections stay visually distinct while scrolling.
function Section({ title, color, children }) {
  return (
    <div style={{
      marginBottom: 20, padding: '14px 16px 16px', borderRadius: 4,
      background: `color-mix(in srgb, ${color} 6%, transparent)`,
      border: `1px solid color-mix(in srgb, ${color} 20%, transparent)`,
    }}>
      <div className="cp-section-header">
        <span className="cp-section-title" style={{ color }}>{title}</span>
        <div className="cp-divider" style={{ background: `color-mix(in srgb, ${color} 35%, transparent)` }} />
      </div>
      {children}
    </div>
  )
}

// Top-level sections (Flight Details when the briefing came from an OFP, METAR/TAF, NOTAMs, SIGMETs) as tabs instead of one
// long stacked scroll. Styled as folder tabs (eLogbook's tab bar) rather
// than the calculator's gradient-topbar .cp-tab style: the active tab's
// own -1px bottom margin bleeds over the row's divider line instead of
// just hiding its own border, which is what a border-only fix can't do —
// the row's divider is a separate element sitting right where the active
// tab ends, so removing the tab's own border still leaves that line exposed.
const FLIGHT_TAB = { id: 'flight', label: 'Flight Details' }
const BRIEFING_TABS = [
  { id: 'metar', label: 'METAR/TAF' },
  { id: 'notam', label: 'NOTAMs' },
  { id: 'sigmet', label: 'SIGMETs' },
]
const SATELLITE_TAB = { id: 'satellite', label: 'Satellite' }

// Airports/taxiways/obstacles/navaids are what a pilot scans a NOTAM list
// for first, so they come first; the other categories follow, grouped.
const NOTAM_PRIORITY = { AERODROME: 0, OBSTACLE: 1, NAVAID: 2 }
const NOTAM_PAGE = 5

// ── Build the same ordered, deduped airport list every module builds ──
// `key` (dep/arr/alt1/alt2/eraN) matches METARTAFCalculator's own target
// keys — needed to write results back into its cache shape (briefingSync).
function buildAirportTargets(dep, arr, destAlts, enrouteCount, enrouteAlts) {
  const list = []
  const add = (key, icao, label) => {
    if (!icao || typeof icao !== 'string') return
    if (icao.trim().length >= 3) list.push({ key, icao: icao.trim().toUpperCase(), label })
  }
  add('dep', dep, 'DEPARTURE')
  add('arr', arr, 'ARRIVAL')
  add('alt1', destAlts?.alt1, 'DESTINATION ALTERNATE 1')
  add('alt2', destAlts?.alt2, 'DESTINATION ALTERNATE 2')
  for (let i = 0; i < enrouteCount; i++) add(`era${i + 1}`, enrouteAlts?.[i], `ENROUTE ALTERNATE ${i + 1}`)
  const seen = new Set()
  return list.filter(t => { if (seen.has(t.icao)) return false; seen.add(t.icao); return true })
}

// One NOTAM on one line; the ones that don't fit get "read full text", which
// opens that NOTAM in place.
function NotamLine({ n, first }) {
  const [open, setOpen] = useState(false)
  const [cut, setCut] = useState(false)
  const textRef = useRef(null)
  const text = notamText(n)
  useEffect(() => {
    const el = textRef.current
    if (!el || open) return   // while open the text wraps, so keep the last answer
    const measure = () => setCut(el.scrollWidth > el.clientWidth)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [text, open])
  return (
    <div style={{ padding: '6px 0', fontSize: 11.5, lineHeight: 1.45, borderTop: first ? 'none' : '1px solid var(--cp-border3)' }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <span style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 10.5, color: 'var(--cp-dim)', flexShrink: 0 }}>{n.id}</span>
        <span ref={textRef} style={{
          color: 'var(--cp-muted)', minWidth: 0,
          ...(open ? { wordBreak: 'break-word' } : { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }),
        }}>{text}</span>
      </div>
      {(cut || open) && (
        <button onClick={() => setOpen(o => !o)} style={{
          marginTop: 2, padding: 0, border: 'none', background: 'none', cursor: 'pointer',
          fontFamily: 'var(--cb-font-mono)', fontSize: 10, color: 'var(--cp-acc)',
          textDecoration: 'underline', textUnderlineOffset: 2,
        }}>{open ? 'show less' : 'read full text'}</button>
      )}
    </div>
  )
}

// Active NOTAMs grouped by category like the METAR/TAF boxes, NOTAM_PAGE per
// page — shared by AirportNotamCard (per-airport) and FirNotamCard (per-FIR,
// e.g. airspace/oceanic notices).
function NotamListSection({ notams }) {
  const [page, setPage] = useState(1)
  const sorted = (notams || []).filter(n => n.validity.status === 'ACTIVE').sort((a, b) =>
    (NOTAM_PRIORITY[a.category] ?? 99) - (NOTAM_PRIORITY[b.category] ?? 99)
    || (a.category || '').localeCompare(b.category || ''))
  const pages = Math.max(1, Math.ceil(sorted.length / NOTAM_PAGE))
  const cur = Math.min(page, pages)
  const from = (cur - 1) * NOTAM_PAGE
  const groups = []   // a category that runs over a page break continues on the next page
  for (const n of sorted.slice(from, from + NOTAM_PAGE)) {
    const last = groups[groups.length - 1]
    if (last && last.category === n.category) last.items.push(n)
    else groups.push({ category: n.category, items: [n] })
  }
  const navBtn = { fontSize: 10, letterSpacing: '0.16em', padding: '4px 10px' }

  return (
    <div>
      <div className="cp-label" style={{ marginBottom: 6 }}>NOTAMS · {sorted.length} ACTIVE</div>
      {sorted.length === 0 ? (
        <div style={{ fontSize: 11, color: 'var(--cp-dim)', fontStyle: 'italic' }}>No active NOTAMs</div>
      ) : (
        <>
          <PageSwitch inner pageKey={cur}>
          <div key={cur} data-steps="">
          {groups.map(g => {
            const cat = NOTAM_CATEGORIES[g.category]
            return (
              <div key={g.category} style={{ marginBottom: 9 }}>
                <div className="cp-label" style={{ marginBottom: 3, color: cat?.color }}>{(cat?.label || g.category || 'Other').toUpperCase()}</div>
                <div style={{ background: 'var(--cp-bg3)', borderRadius: 4, padding: '2px 9px', fontFamily: 'var(--cb-font-mono)' }}>
                  {g.items.map((n, i) => <NotamLine key={n.id} n={n} first={i === 0} />)}
                </div>
              </div>
            )
          })}
          </div>
          </PageSwitch>
          {pages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4 }}>
              <button className="cp-btn" onClick={() => setPage(cur - 1)} disabled={cur === 1}
                style={{ ...navBtn, opacity: cur === 1 ? 0.4 : 1 }}>‹ PREV</button>
              <div style={{ textAlign: 'center', fontFamily: 'var(--cb-font-mono)' }}>
                <div style={{ fontSize: 13 }}>{from + 1}–{Math.min(sorted.length, from + NOTAM_PAGE)} of {sorted.length}</div>
                <div style={{ fontSize: 10, color: 'var(--cp-dim)', letterSpacing: '0.08em' }}>PAGE {cur} OF {pages}</div>
              </div>
              <button className="cp-btn" onClick={() => setPage(cur + 1)} disabled={cur === pages}
                style={{ ...navBtn, opacity: cur === pages ? 0.4 : 1 }}>NEXT ›</button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

// A NOTAM card whose header (`children`: code, name, role) opens and closes it.
// The count stays visible while it is closed.
function CollapsibleNotamCard({ accent, notams, defaultOpen, failed, children }) {
  const [open, setOpen] = useState(defaultOpen)
  const active = (notams || []).filter(n => n.validity.status === 'ACTIVE').length
  return (
    <div className="cp-card" style={{ padding: 0, overflow: 'hidden' }}>
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} style={{
        width: '100%', display: 'flex', alignItems: 'baseline', gap: 9, padding: '10px 14px', cursor: 'pointer',
        textAlign: 'left', color: 'inherit', font: 'inherit', background: 'none', border: 'none',
        borderLeft: `3px solid ${accent}`,
      }}>
        {children}
        <span style={{ marginLeft: 'auto', flexShrink: 0, fontFamily: 'var(--cb-font-mono)', fontSize: 9, letterSpacing: '0.1em', color: failed ? 'var(--cp-orange, #fb923c)' : 'var(--cp-dim)' }}>{failed ? 'NOT LOADED' : `${active} ACTIVE`}</span>
        <Chevron open={open} style={{ flexShrink: 0, fontSize: 11, color: 'var(--cp-dim)' }} />
      </button>
      <Collapse open={open}>
        <div style={{ padding: '12px 14px 14px', borderTop: '1px solid var(--cp-border3)' }}>
          {failed && !(notams || []).length
            ? <div style={{ fontSize: 12, color: 'var(--cp-orange, #fb923c)' }}>⚠ Could not load NOTAMs here — not the same as none.</div>
            : <NotamListSection notams={notams} />}
        </div>
      </Collapse>
    </div>
  )
}

// ── One FIR's NOTAMs — airspace/oceanic notices, not tied to any one airport ──
function FirNotamCard({ fir, notams, failed }) {
  return (
    <CollapsibleNotamCard accent="var(--cp-acc)" notams={notams} defaultOpen={false} failed={failed}>
      <span style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 15, fontWeight: 700, color: 'var(--cp-txt)' }}>
        {fir.icao}
      </span>
      {fir.name && (
        <span style={{ minWidth: 0, fontSize: 11, color: 'var(--cp-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {fir.name}
        </span>
      )}
    </CollapsibleNotamCard>
  )
}

// ── One FIR's SIGMETs, in the SIGMETs tab — same header as FirNotamCard plus
// live / expired counts; a FIR with none says so (it was checked and is clear) ──
function FirSigmetCard({ fir, sigmets, now, firstNum, failed }) {
  const expired = sigmets.filter(s => s.validTo && s.validTo.getTime() < now).length
  const active = sigmets.length - expired
  const badge = (color) => ({
    fontFamily: 'var(--cb-font-mono)', fontSize: 9, fontWeight: 700, letterSpacing: '0.1em',
    padding: '2px 8px', borderRadius: 4, color, border: `1px solid ${color}`, whiteSpace: 'nowrap',
  })
  return (
    <div className="cp-card" style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 9, padding: '10px 14px',
        borderBottom: '1px solid var(--cp-border3)', borderLeft: '3px solid var(--cp-acc)',
      }}>
        <span style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 15, fontWeight: 700, color: 'var(--cp-txt)' }}>
          {fir.icao}
        </span>
        {fir.name && (
          <span style={{ fontSize: 11, color: 'var(--cp-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {fir.name}
          </span>
        )}
        <span style={{ marginLeft: 'auto', ...badge(failed ? 'var(--cp-orange, #fb923c)' : active ? 'var(--cp-green)' : 'var(--cp-dim)') }}>{failed ? 'NOT LOADED' : `${active} ACTIVE`}</span>
        {expired > 0 && <span style={badge('var(--cp-red)')}>{expired} EXPIRED</span>}
      </div>
      <div style={{ padding: '12px 14px 14px' }}>
        {sigmets.length === 0 ? (
          failed
            ? <div style={{ fontSize: 11, color: 'var(--cp-orange, #fb923c)' }}>⚠ SIGMETs could not be loaded — not the same as none.</div>
            : <div style={{ fontSize: 11, color: 'var(--cp-dim)', fontStyle: 'italic' }}>No active SIGMETs</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {sigmets.map((s, i) => <SigmetCard key={i} s={s} now={now} num={firstNum + i} />)}
          </div>
        )}
      </div>
    </div>
  )
}

// ── One airport's NOTAMs, in the NOTAMs tab — same header treatment as
// AirportCard (role-colored, name), without the METAR/TAF fields ──
function AirportNotamCard({ target, notams, defaultOpen, failed }) {
  const role = getRoleStyle(target.label)
  const airport = lookupAirport(target.icao)
  return (
    <CollapsibleNotamCard accent={role.color} notams={notams} defaultOpen={defaultOpen} failed={failed}>
      <span style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 15, fontWeight: 700, color: 'var(--cp-txt)' }}>
        {target.icao}
      </span>
      <span style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 9, letterSpacing: '0.12em',
        textTransform: 'uppercase', color: role.color, whiteSpace: 'nowrap' }}>
        {target.label}
      </span>
      {airport && (
        <span style={{ minWidth: 0, fontSize: 11, color: 'var(--cp-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {airport.name}
        </span>
      )}
    </CollapsibleNotamCard>
  )
}

// ── One airport's METAR/TAF summary, latest report only ──
function AirportCard({ target, weather }) {
  const role = getRoleStyle(target.label)
  const airport = lookupAirport(target.icao)
  const latestMetar = weather?.metar?.[0] || null
  const latestTaf = weather?.taf?.[0] || null
  const cat = getMetarFlightCat(latestMetar)
  const catColor = cat ? CAT_COLORS[cat] : role.color
  const windSev = getWindSev(latestMetar?.wspd, latestMetar?.wgst)
  const windColor = windSev !== 'NORMAL' ? WIND_COLORS[windSev] : null
  const metarTokens = latestMetar ? tokenizeRaw(latestMetar.rawOb, catColor, windColor) : null
  const tafSegments = latestTaf ? parseTafSegments(latestTaf.rawTAF) : null

  return (
    <div className="cp-card" style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
        padding: '10px 14px', borderBottom: '1px solid var(--cp-border3)', borderLeft: `3px solid ${role.color}`,
      }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 9, minWidth: 0 }}>
          <span style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 15, fontWeight: 700, color: 'var(--cp-txt)' }}>
            {target.icao}
          </span>
          <span style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 9, letterSpacing: '0.12em',
            textTransform: 'uppercase', color: role.color, whiteSpace: 'nowrap' }}>
            {target.label}
          </span>
          {airport && (
            <span style={{ fontSize: 11, color: 'var(--cp-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {airport.name}
            </span>
          )}
        </div>
        {cat && (
          <span style={{
            fontFamily: 'var(--cb-font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.06em',
            padding: '3px 8px', borderRadius: 4, color: catColor, background: `${catColor}22`, flexShrink: 0,
          }}>
            {cat}
          </span>
        )}
      </div>

      <div style={{ padding: '12px 14px 14px' }}>
        <div style={{ marginBottom: 9 }}>
          <div className="cp-label" style={{ marginBottom: 3 }}>METAR</div>
          <div style={{
            fontFamily: 'var(--cb-font-mono)', fontSize: 11.5, lineHeight: 1.5,
            background: 'var(--cp-bg3)', borderRadius: 4, padding: '7px 9px', wordBreak: 'break-word',
          }}>
            {metarTokens
              ? metarTokens.map((t, i) => <span key={i} style={{ color: t.color }}>{t.text}</span>)
              : weather?.failed?.metar
                ? <span style={{ color: 'var(--cp-orange, #fb923c)' }}>⚠ Could not load METAR — not the same as none</span>
                : <span style={{ color: 'var(--cp-dim)' }}>No METAR data</span>}
          </div>
        </div>

        <div style={{ marginBottom: 9 }}>
          <div className="cp-label" style={{ marginBottom: 3 }}>TAF</div>
          <div style={{
            fontFamily: 'var(--cb-font-mono)', fontSize: 11.5, lineHeight: 1.5,
            background: 'var(--cp-bg3)', borderRadius: 4, padding: '7px 9px', wordBreak: 'break-word',
          }}>
            {tafSegments && tafSegments.length > 0
              ? tafSegments.map((seg, si) => (
                  <div key={si} style={{ opacity: seg.isTemporal ? 0.7 : 1, marginTop: si > 0 ? 3 : 0 }}>
                    {seg.tokens.map((t, i) => <span key={i} style={{ color: t.color }}>{t.text}</span>)}
                  </div>
                ))
              : weather?.failed?.taf
                ? <span style={{ color: 'var(--cp-orange, #fb923c)' }}>⚠ Could not load TAF — not the same as none</span>
                : <span style={{ color: 'var(--cp-dim)' }}>No TAF data</span>}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Route map: CARTO vector basemap + role-colored airport dots ──
const BASEMAP_TABS = [
  { id: 'static', label: 'Static' },
  { id: 'live', label: 'Live' },
]

// `saved`: a saved briefing is a frozen snapshot — it shows the map picture
// taken when it was saved (or, if none was captured, the bundled offline map)
// and never loads the live CARTO or Windy maps, online or offline.
// The tap-a-zone box on a saved map picture: the same content as the live map's
// popup, in a white box placed at the tap (x, y in the picture box's pixels).
function SavedSigmetPopup({ tap, boxW, onClose }) {
  const last = useRef(tap)
  if (tap) last.current = tap   // keep showing the last one while it fades out
  const presence = usePresence(!!tap)
  const bodyRef = useRef(null)
  useEffect(() => {
    if (tap && bodyRef.current) bodyRef.current.replaceChildren(sigmetPopupEl(tap.features, onClose))
  }, [tap, onClose, presence.mounted])
  const shown = last.current
  if (!presence.mounted || !shown) return null
  const above = shown.y > 160
  // The outer div positions it; the inner one animates (an animation's transform would replace the position's).
  return (
    <div onClick={e => e.stopPropagation()} style={{
      position: 'absolute', left: Math.max(135, Math.min(shown.x, boxW - 135)), top: shown.y + (above ? -10 : 10),
      transform: above ? 'translate(-50%, -100%)' : 'translateX(-50%)', width: 260, zIndex: 3,
    }}>
      <div ref={bodyRef} className={`cp-pop-in${presence.closing ? ' is-closing' : ''}`} style={{
        boxSizing: 'border-box', padding: '10px 12px', background: '#fff', borderRadius: 4,
        boxShadow: '0 2px 12px rgba(0,0,0,0.35)', transformOrigin: above ? 'bottom center' : 'top center',
      }} />
    </div>
  )
}

const RouteMap = forwardRef(function RouteMap({ dep, arr, destAltList, eraList, isOffline, mapSnapshot, mapView, savedAt, saved, sigmets, routeFixes, routeError, fixNamesOn, redrawing }, ref) {
  const [tab, setTab] = useState('static')
  // Tap on a saved picture: { x, y, features } in the picture box's pixels, or null.
  const [tap, setTap] = useState(null)
  // Zones as drawn when the briefing was saved, so ones that have expired since stay tappable.
  const savedZones = useMemo(() => (saved && mapView ? sigmetsToGeoJSON(sigmets, savedAt).features : []), [saved, mapView, sigmets, savedAt])
  const closeTap = useCallback(() => setTap(null), [])
  const onPictureTap = (e) => {
    if (!savedZones.length) return
    const img = e.currentTarget
    const box = img.getBoundingClientRect()
    const x = e.clientX - box.left, y = e.clientY - box.top
    const p = tapOnContainedImage(x, y, box.width, box.height, img.naturalWidth, img.naturalHeight)
    const features = p ? featuresAt(mapView, savedZones, p.fx, p.fy) : []
    setTap(features.length ? { x, y, features } : null)
  }
  // The Static map follows the app theme: dark map in dark mode, light in light.
  const styleKey = useCalculatorStore(s => s.darkMode) ? 'dark' : 'light'
  const [showFixNames, setShowFixNames] = useState(!!fixNamesOn)
  const cartoRef = useRef(null)
  // Fade (not slide) when switching Static ↔ Live — the map is swapped
  // in place, so it is animated through the element rather than remounted.
  const mapBoxRef = useRef(null)
  const firstTab = useRef(true)
  useEffect(() => {
    if (firstTab.current) { firstTab.current = false; return }
    const ms = animDurationMs()
    if (!ms || !mapBoxRef.current?.animate) return
    mapBoxRef.current.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: ms, easing: 'ease-out' })
  }, [tab])

  // Save Briefing only ever wants a still of the Static map (in whichever
  // theme is showing) — Live isn't cached/saved at all (see WindyRouteMap.jsx).
  // So if Live is showing, switch back to Static first and give the map a
  // moment to mount and load before photographing it, so every save online
  // gets a map picture. Offline the Static map can't be (re)loaded, so make a
  // single attempt only.
  useImperativeHandle(ref, () => ({
    getMapSnapshot: async () => {
      if (saved) return null
      if (tab !== 'static') {
        if (isOffline) return null
        setTab('static')
      }
      const deadline = Date.now() + (isOffline ? 0 : 6000)
      for (;;) {
        const snap = await Promise.race([cartoRef.current?.getSnapshot() ?? null, sleep(2000).then(() => null)])
        if (snap) return snap
        if (Date.now() >= deadline) return null
        await sleep(250)
      }
    },
  }), [tab, saved, isOffline])

  const depAp = dep && lookupAirport(dep)
  const arrAp = arr && lookupAirport(arr)
  // A pasted route draws through its fixes; otherwise the dashed direct line.
  const routeLine = useMemo(
    () => (routeFixes && depAp && arrAp ? buildRouteLine(depAp, arrAp, routeFixes, FIX_OVERRIDES) : null),
    [routeFixes, depAp, arrAp],
  )

  const markers = []
  if (depAp) markers.push({ icao: dep, label: 'DEPARTURE', lat: depAp.lat, lng: depAp.lng, big: true })
  if (arrAp) markers.push({ icao: arr, label: 'ARRIVAL', lat: arrAp.lat, lng: arrAp.lng, big: true })
  for (const a of destAltList) {
    const ap = lookupAirport(a.icao)
    if (ap) markers.push({ icao: a.icao, label: a.label, lat: ap.lat, lng: ap.lng })
  }
  for (const a of eraList) {
    const ap = lookupAirport(a.icao)
    if (ap) markers.push({ icao: a.icao, label: a.label, lat: ap.lat, lng: ap.lng })
  }
  if (markers.length === 0) return null

  return (
    <div style={{
      position: 'relative', border: '1px solid var(--cp-border3)', borderRadius: 4,
      overflow: 'hidden', marginBottom: 20, background: 'var(--cp-bg3)', boxShadow: '0 2px 12px rgba(0,0,0,0.2)',
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '10px 14px', position: 'relative', zIndex: 2,
      }}>
        <div style={{
          fontFamily: 'var(--cb-font-mono)', fontSize: 10,
          letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--cp-dim)',
        }}>
          Route &amp; Alternates
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {routeLine && !saved && tab === 'static' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }} title="Show or hide the fix names along the route">
            <span style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--cp-dim)' }}>FIX</span>
            <Seg options={[{ value: false, label: 'OFF' }, { value: true, label: 'ON' }]}
              value={showFixNames} onChange={setShowFixNames} />
          </div>
        )}
        <div style={{
          display: 'flex', gap: 2, background: 'var(--cp-bg)', border: '1px solid var(--cp-border3)',
          borderRadius: 4, padding: 2,
        }}>
          {BASEMAP_TABS.map(opt => {
            // Blocked only for a genuinely first-time load while offline —
            // once a basemap has loaded this session, it (and whatever
            // tiles were already fetched) stays cached, so switching back
            // to it offline still works.
            const hasLoadedBefore = opt.id === 'live' ? hasWindyLoadedBefore() : hasCartoLoadedBefore(styleKey)
            // A saved briefing never shows the live Windy map (it can't be saved).
            const liveBlockedWhenSaved = saved && opt.id === 'live'
            const blocked = liveBlockedWhenSaved || (!saved && isOffline && !hasLoadedBefore)
            return (
              <button
                key={opt.id}
                onClick={() => !blocked && setTab(opt.id)}
                disabled={blocked}
                title={liveBlockedWhenSaved ? 'Not available in saved briefings'
                  : blocked ? 'Unavailable offline — never loaded this session' : undefined}
                style={{
                  fontFamily: 'var(--cb-font-mono)', fontSize: 10, letterSpacing: '0.05em', textTransform: 'uppercase',
                  color: tab === opt.id ? 'var(--cp-txt)' : 'var(--cp-dim)',
                  background: tab === opt.id ? 'var(--cp-bg3)' : 'transparent',
                  border: 'none', borderRadius: 4, padding: '6px 10px',
                  cursor: blocked ? 'not-allowed' : 'pointer',
                  opacity: blocked ? 0.4 : 1,
                }}
              >{opt.label}</button>
            )
          })}
        </div>
        </div>
      </div>

      <div ref={mapBoxRef} style={{ position: 'relative', width: '100%', aspectRatio: '16 / 10', maxHeight: 900 }}>
        {saved ? (
          mapSnapshot ? (
            // 'contain' (not 'cover'): the picture was taken at whatever size the
            // map was when saved — never crop a marker off the edge.
            <>
              <img src={mapSnapshot} alt="Saved route map" onClick={onPictureTap}
                style={{ width: '100%', height: '100%', objectFit: 'contain', background: 'var(--cp-bg3)', display: 'block' }} />
              <SavedSigmetPopup tap={tap} boxW={mapBoxRef.current?.clientWidth ?? 0} onClose={closeTap} />
            </>
          ) : (
            <>
              <OfflineCoastlineMap markers={markers} />
              <div style={{
                position: 'absolute', top: 10, right: 10, pointerEvents: 'none',
                background: 'rgba(10,16,32,0.72)', backdropFilter: 'blur(6px)',
                border: '1px solid var(--cp-border3)', borderRadius: 4, padding: '5px 9px',
                fontFamily: 'var(--cb-font-mono)', fontSize: 10, letterSpacing: '0.03em', textTransform: 'uppercase',
                color: 'var(--cp-yellow)',
              }}>
                No saved map picture. Built-in map shown.
              </div>
            </>
          )
        ) : tab === 'live' ? (
          <WindyRouteMap markers={markers} isOffline={isOffline} />
        ) : (
          <CartoRouteMap ref={cartoRef} markers={markers} routeLine={routeLine} showFixNames={showFixNames} styleKey={styleKey} isOffline={isOffline} mapSnapshot={mapSnapshot} sigmets={sigmets} sigmetsAt={redrawing ? savedAt : undefined} />
        )}
      </div>
      {(routeLine?.missing.length > 0 || routeError) && (
        <div style={{ padding: '8px 14px', fontSize: 11, color: 'var(--cp-yellow)', borderTop: '1px solid var(--cp-border3)' }}>
          {routeError
            ? `Route not drawn: ${routeError}`
            : `Not found, skipped on the map: ${routeLine.missing.join(', ')}`}
        </div>
      )}
    </div>
  )
})

// ── Shared small confirm-modal shell for the two briefing prompts below ──
function BriefingPromptModal({ onDismiss, closing, children }) {
  return createPortal( // on <body>: a page that is moving must not drag the window with it
    <div onClick={onDismiss} className={`cp-backdrop-in${closing ? ' is-closing' : ''}`} style={{
      position: 'fixed', inset: 0, zIndex: 400, background: 'var(--cb-scrim)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
    }}>
      <ChamferFrame onClick={e => e.stopPropagation()} className={`cp-pop-in${closing ? ' is-closing' : ''}`} pad="18px" style={{
        width: '100%', maxWidth: 380,
      }}>
        {children}
      </ChamferFrame>
    </div>,
    document.body,
  )
}

// ── Shown when saving would exceed BRIEFING_SAVES_CAP, or when the device
// storage is full (storageFull) — same "delete the oldest?" choice for both ──
function CapReachedPrompt({ oldest, cap, storageFull, onConfirm, onCancel, closing }) {
  return (
    <BriefingPromptModal onDismiss={onCancel} closing={closing}>
      <div style={{
        fontFamily: 'var(--cb-font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em',
        textTransform: 'uppercase', color: 'var(--cp-yellow)', marginBottom: 12,
      }}>
        {storageFull ? 'Storage Full' : `Saved Briefings Full · ${cap}/${cap}`}
      </div>
      <div style={{ fontSize: 12, color: 'var(--cp-txt)', lineHeight: 1.6, marginBottom: 14 }}>
        {storageFull
          ? 'Not enough storage to save this briefing. Delete the oldest saved briefing to make room for this one?'
          : `You've reached the ${cap}-briefing limit. Delete the oldest saved briefing to make room for this one?`}
      </div>
      {oldest && (
        <div style={{
          fontSize: 11, color: 'var(--cp-dim)', background: 'var(--cp-bg3)', borderRadius: 4,
          padding: '8px 10px', marginBottom: 18,
        }}>
          {oldest.name} · oldest save
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button onClick={onCancel} className="cp-btn" style={{ fontSize: 11 }}>Cancel</button>
        <button onClick={onConfirm} style={{ boxShadow: 'var(--cp-key)',
          fontFamily: 'var(--cb-font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.06em',
          padding: '8px 14px', borderRadius: 4, cursor: 'pointer', whiteSpace: 'nowrap',
          border: '1px solid var(--cp-red)', background: 'rgba(239,68,68,0.12)', color: 'var(--cp-red)',
        }}>Delete Oldest &amp; Save</button>
      </div>
    </BriefingPromptModal>
  )
}

// ── Shown when a chosen OFP's airports differ from the saved briefing's ──
const ofpBtn = { fontSize: 10, letterSpacing: '0.04em', padding: '8px 9px', whiteSpace: 'nowrap' }
function OfpMismatchPrompt({ warn, onAdd, onAnother, onCancel, closing }) {
  return (
    <BriefingPromptModal onDismiss={onCancel} closing={closing}>
      <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--cp-yellow)', marginBottom: 10 }}>
        Different flight?
      </div>
      <div style={{ fontSize: 12, color: 'var(--cp-txt)', lineHeight: 1.6, marginBottom: 18 }}>
        {warn} Add it anyway? Its flight details and route replace the ones shown here.
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
        <button onClick={onCancel} className="cp-btn" style={ofpBtn}>Cancel</button>
        <button onClick={onAnother} className="cp-btn" style={ofpBtn}>Select another OFP</button>
        <button onClick={onAdd} className="cp-btn" style={{ ...ofpBtn, fontWeight: 700, color: 'var(--cp-acc)', borderColor: 'var(--cp-acc)', background: 'var(--cp-accdim)' }}>Add anyway</button>
      </div>
    </BriefingPromptModal>
  )
}

// ── Asked before the OFP is taken off a saved briefing ──
function RemoveOfpPrompt({ onRemove, onCancel, closing }) {
  return (
    <BriefingPromptModal onDismiss={onCancel} closing={closing}>
      <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--cp-red)', marginBottom: 10 }}>
        Remove OFP?
      </div>
      <div style={{ fontFamily: 'var(--cb-font-body)', fontSize: 12, color: 'var(--cp-txt)', lineHeight: 1.6, marginBottom: 18 }}>
        Flight Details and any actual data are removed from this briefing. The route line on the map and everything else stay.
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button onClick={onCancel} className="cp-btn" style={{ fontSize: 11 }}>Cancel</button>
        <button onClick={onRemove} className="cp-btn" style={{ fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap', color: 'var(--cp-red)', borderColor: 'var(--cp-red)' }}>Remove OFP</button>
      </div>
    </BriefingPromptModal>
  )
}

// ── Shown only when closing (✕/Escape/backdrop) a fresh, never-saved briefing ──
function SaveBeforeClosePrompt({ onSave, onDiscard, onCancel, closing }) {
  return (
    <BriefingPromptModal onDismiss={onCancel} closing={closing}>
      <div style={{
        fontFamily: 'var(--cb-font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em',
        textTransform: 'uppercase', color: 'var(--cp-txt)', marginBottom: 10,
      }}>
        Save Before Closing?
      </div>
      <div style={{ fontSize: 12, color: 'var(--cp-dim)', lineHeight: 1.6, marginBottom: 18 }}>
        This briefing hasn't been saved. Save it now, or discard it?
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <button onClick={onDiscard} style={{ boxShadow: 'var(--cp-key)',
          fontFamily: 'var(--cb-font-mono)', fontSize: 11, letterSpacing: '0.06em',
          padding: '8px 14px', borderRadius: 4, cursor: 'pointer',
          border: '1px solid rgba(239,68,68,0.4)', background: 'var(--cb-surface-2)', color: 'var(--cp-red)',
        }}>Discard</button>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={onCancel} className="cp-btn" style={{ fontSize: 11 }}>Cancel</button>
          <button onClick={onSave} style={{ boxShadow: 'var(--cp-key)',
            fontFamily: 'var(--cb-font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.06em',
            padding: '8px 14px', borderRadius: 4, cursor: 'pointer',
            border: '1px solid var(--cp-acc)', background: 'var(--cp-accdim)', color: 'var(--cp-acc)',
          }}>Save</button>
        </div>
      </div>
    </BriefingPromptModal>
  )
}

// Inside the Briefing tab the briefing is part of the page; opened from elsewhere it is a window over it.
function Shell({ inPanel, closing, onClose, children }) {
  if (inPanel) return <div>{children}</div>
  return (
    <div
      onClick={onClose}
      className={`cp-backdrop-in${closing ? ' is-closing' : ''}`}
      style={{
        position: 'fixed', inset: 0, zIndex: 200, background: 'var(--cb-scrim)',
        display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
        padding: '24px 16px', overflowY: 'auto',
      }}
    >
      <ChamferFrame
        onClick={e => e.stopPropagation()}
        className={`cp-pop-in${closing ? ' is-closing' : ''}`}
        face="var(--cp-bg)"
        style={{
          width: '100%', maxWidth: 980,
          // Same curve open and close, so the Slower speed is actually felt
          // (the shared pop-in curve front-loads nearly all of its movement).
          animationTimingFunction: 'cubic-bezier(.4,0,.2,1)',
        }}
      >
        {children}
      </ChamferFrame>
    </div>
  )
}

export default function BriefingView({ inPanel = false }) {
  // The last open briefing is kept: closing one in the tab empties the store before its page has left.
  const live = useCalculatorStore(s => s.briefing)
  const lastOpen = useRef(live)
  if (live.open) lastOpen.current = live
  const briefing = lastOpen.current
  const setBriefingData = useCalculatorStore(s => s.setBriefingData)
  const closeBriefing = useCalculatorStore(s => s.closeBriefing)
  const saveBriefing = useCalculatorStore(s => s.saveBriefing)
  const renameSavedBriefing = useCalculatorStore(s => s.renameSavedBriefing)
  const deleteSavedBriefing = useCalculatorStore(s => s.deleteSavedBriefing)
  const { route, data, savedId, saves } = briefing
  const isSaved = !!savedId
  // A briefing opened from the cloud's VIEW list is not in `saves` — shown like a save, but read-only.
  const localEntry = isSaved ? saves.find(b => b.id === savedId) : null
  const viewOnly = isSaved && !localEntry && briefing.viewed?.id === savedId
  const savedEntry = localEntry ?? (viewOnly ? briefing.viewed : null)
  // A fresh fetch that's never been saved — closing it prompts to save first;
  // an already-saved entry (or nothing fetched yet) just closes.
  const hasUnsaved = !isSaved && !!data

  const [targets] = useState(() => buildAirportTargets(route.dep, route.arr, route.destAlts, route.enrouteCount, route.enrouteAlts))
  const [loading, setLoading] = useState(!data)
  // A fresh fetch swaps the radar sweep for the briefing: that reveal animates.
  // A saved/resumed briefing already has its data, so the window's own open
  // animation covers it.
  const revealOnLoad = useRef(!data).current
  const [error, setError] = useState('')
  const [now, setNow] = useState(Date.now())
  const [isOffline, setIsOffline] = useState(() => !navigator.onLine)
  // The Flight Details tab exists only for a briefing started from an imported OFP, and opens first.
  const flightDetails = route.flightDetails ?? null
  // The Satellite tab (cloud and winds sub-tabs) exists only once the app's own Satellite tab has attached a picture to this save.
  const satSnapshot = savedEntry?.satSnapshot ?? null
  const windSnapshot = savedEntry?.windSnapshot ?? null
  const baseTabs = [...BRIEFING_TABS, ...(satSnapshot || windSnapshot ? [SATELLITE_TAB] : [])]
  const tabs = flightDetails ? [FLIGHT_TAB, ...baseTabs] : baseTabs
  const [pickedTab, setActiveTab] = useState(() => tabs[0].id)
  // Switching to a saved briefing without an OFP while Flight Details was showing falls back to the first tab.
  const activeTab = tabs.some(t => t.id === pickedTab) ? pickedTab : tabs[0].id
  const setActiveCalculator = useCalculatorStore(s => s.setActiveCalculator)
  const dutyLogs = useDutyLogStore(s => s.logs)
  const syncCode = useDutyLogStore(s => s.syncCode)
  const setEditingId = useDutyLogStore(s => s.setEditingId)
  const setFocusSectorId = useDutyLogStore(s => s.setFocusSectorId)
  const links = useMemo(() => resolveLinks(dutyLogs, saves), [dutyLogs, saves])
  const [pickOpen, setPickOpen] = useState(false)
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState(null)
  const [showSavePrompt, setShowSavePrompt] = useState(false)
  const [showCapPrompt, setShowCapPrompt] = useState(false)
  // Why the cap prompt is up: the BRIEFING_SAVES_CAP count cap, or the device storage
  // being full (the save was attempted and refused).
  const [storageFull, setStorageFull] = useState(false)
  const [saveError, setSaveError] = useState('')
  // Saving can take a few seconds (it waits for the Dark map to photograph) —
  // block a second tap from saving the same briefing twice.
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const routeMapRef = useRef(null)

  // Adding an OFP to this saved briefing (ADD / CHANGE OFP): read the file, then redraw the map with its waypoints
  // while the live map is shown for a moment, then store both. Nothing changes unless every step worked.
  const attachOfp = useCalculatorStore(s => s.attachOfp)
  const attachActual = useCalculatorStore(s => s.attachActual)
  const removeOfp = useCalculatorStore(s => s.removeOfp)
  const [askRemove, setAskRemove] = useState(false)
  const removePresence = usePresence(askRemove)
  const ofpFileRef = useRef(null)
  const [ofpBusy, setOfpBusy] = useState('')        // '' | 'reading' | 'drawing'
  const [ofpNote, setOfpNote] = useState('')        // why it did not work (or a heads-up), shown under the row
  const ofpAskShown = useRef(null)                 // keeps the last question on screen while its window fades out
  const [ofpAsk, setOfpAsk] = useState(null)        // { f, warn }: the OFP is for other airports — add anyway?
  if (ofpAsk) ofpAskShown.current = ofpAsk
  const ofpAskPresence = usePresence(!!ofpAsk)
  const [ofpJob, setOfpJob] = useState(null)        // { f, fd, pts }: the map is being redrawn
  const ofpStartedAt = useRef(null)                // when the loader over the map came up: it stays for every step's turn
  const [cvrOpen, setCvrOpen] = useState(false)     // the "From CVR" picker (reuses the + NEW page's FromCvr list)
  const cvrPresence = usePresence(cvrOpen)

  // `withActual`: the OFP came from CVR, so the flight's actual data (if the bookmark has sent it) is attached with it.
  const startOfp = (f, withActual = false) => {
    setOfpAsk(null)
    const fd = flightDetailsFrom(f, lookupAirport(f.dep)?.tz ?? null, lookupAirport(f.arr)?.tz ?? null)
    ofpStartedAt.current = ofpStartedAt.current || Date.now()
    setOfpJob({ f, fd, pts: ofpWaypoints(f), withActual: withActual && !!syncCode })
    setOfpBusy('drawing')
  }

  const doRemoveOfp = async () => {
    setAskRemove(false); setOfpNote('')
    const res = await removeOfp(localEntry.id)
    if (!res.ok) setOfpNote(res.reason === 'full' ? 'OFP not removed — device storage is full.' : 'OFP not removed — could not write to device storage.')
  }

  // A CVR OFP chosen in the picker: read like a file, then the same mismatch check and attach as pickOfp.
  const onCvrLoaded = (r) => {
    setCvrOpen(false)
    if (!localEntry) return
    const f = ofpToFields(r)
    const warn = ofpMismatch(localEntry.route, f)
    if (warn) { setOfpAsk({ f, warn, fromCvr: true }); return }
    startOfp(f, true)
  }
  const pickOfp = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''   // lets the same file be chosen again
    if (!file || !localEntry) return
    setOfpNote(''); setOfpBusy('reading'); ofpStartedAt.current = Date.now()
    const r = await readOfpFile(file)
    if (!r.ok) { setOfpNote(r.error); setOfpBusy(''); ofpStartedAt.current = null; return }
    const f = ofpToFields(r)
    const warn = ofpMismatch(localEntry.route, f)
    if (warn) { setOfpBusy(''); ofpStartedAt.current = null; setOfpAsk({ f, warn }); return }
    startOfp(f)
  }
  useEffect(() => {
    if (!ofpJob || !localEntry) return
    let dead = false
    // From CVR: the flight's actual data is looked up while the map is drawn (by the new OFP's number), and attached after the OFP.
    const actualLook = ofpJob.withActual ? lookupActual(syncCode, ofpJob.f.info?.ofpNo) : null
    ;(async () => {
      let snap = null
      if (ofpJob.pts) {
        await sleep(300)   // the live map mounts first
        snap = await routeMapRef.current?.getMapSnapshot()
        if (snap) { await sleep(700); snap = (await routeMapRef.current?.getMapSnapshot()) ?? snap }   // second still: the fix names have settled
        if (dead) return
        if (!snap) {
          setOfpNote("Couldn't redraw the map — check your connection and try again. Nothing was changed.")
          setOfpJob(null); setOfpBusy(''); ofpStartedAt.current = null; return
        }
      }
      await holdForLoader(ofpStartedAt.current ?? Date.now(), ofpJob.withActual ? OFP_CVR_STEPS : OFP_STEPS)   // every loader step gets its turn
      if (dead) return
      const next = applyOfp(localEntry, ofpJob.f, ofpJob.fd)
      const res = await attachOfp(localEntry.id, { ...next, ofpAt: Date.now() }, snap)
      if (dead) return
      if (!res.ok) setOfpNote(res.reason === 'full' ? 'OFP not added — device storage is full.' : 'OFP not added — could not write to device storage.')
      else {
        setActiveTab('flight')
        const found = actualLook ? await actualLook : null
        if (dead) return
        const stored = found?.ok ? await attachActual(localEntry.id, found.actual) : null
        if (dead) return
        // Not being in the export yet is normal (the report may not be submitted): the ACTUAL tab says so. A real failure is told here.
        const actualNote = found && !found.ok && found.reason === 'error' ? ` Actual data could not be fetched: ${found.message}` : stored && !stored.ok ? ' Actual data could not be stored.' : ''
        if (!ofpJob.pts) setOfpNote(`OFP added. It has no waypoint positions, so the map was not redrawn.${actualNote}`)
        else if (actualNote) setOfpNote(`OFP added.${actualNote}`)
      }
      setOfpJob(null); setOfpBusy(''); ofpStartedAt.current = null
    })()
    return () => { dead = true }
  }, [ofpJob])  // eslint-disable-line react-hooks/exhaustive-deps

  // Real close — ✕/Escape/backdrop. A fresh, unsaved fetch prompts to save
  // first; a saved entry (or an empty/still-loading session) just closes.
  const requestClose = () => {
    if (hasUnsaved) { setShowSavePrompt(true); return }
    closeAnimated()
  }

  // Exit animation: the overlay keeps its data on screen for one animation,
  // then really closes (closeBriefing clears the session). Skipped when
  // animations are off. The timer is cleared on unmount so a stale close can
  // never hit a briefing opened in the meantime.
  const [closing, setClosing] = useState(false)
  const closeTimer = useRef(null)
  useEffect(() => () => clearTimeout(closeTimer.current), [])
  const closeAnimated = (done = closeBriefing) => {
    if (closing) return
    const ms = inPanel && !showSavePrompt ? 0 : animDurationMs() // in the tab the list just slides back in; an open prompt still pops out first
    if (!ms) { done(); return }
    setClosing(true)
    closeTimer.current = setTimeout(done, ms)
  }

  // Duty log link — only for this device's own saved briefings (a cloud copy is read-only).
  const link = localEntry ? links.bySave.get(localEntry.id) : null
  const pickItems = localEntry
    ? rankSectors(dutyLogs, localEntry).map(r => {
        const taken = links.bySector.get(r.sector.id)
        const other = taken && taken.saveId !== localEntry.id ? saves.find(b => b.id === taken.saveId) : null
        return sectorItem(r, other ? briefingName(other) : null)
      })
    : []
  // The duty log goes in first, so its slide-in plays UNDER this window while the window pops away (one move, not a
  // close and then a cut). The overlay is mounted whatever the tab, so it stays on top until its close ends.
  const openLog = () => {
    if (closing) return
    setEditingId(link.logId); setFocusSectorId(link.sectorId); setActiveCalculator('dutylog')
    closeAnimated()
  }
  const pickSector = (sectorId) => {
    const chosen = rankSectors(dutyLogs, localEntry).find(r => r.sector.id === sectorId)
    if (!chosen) return
    writeLink(chosen.log.id, sectorId, localEntry.id)
    setPickOpen(false)
  }
  const unlink = () => clearLink(link.logId, link.sectorId)
  const capPresence = usePresence(showCapPrompt)
  const savePresence = usePresence(showSavePrompt)

  useScrollLock(!inPanel)
  useEffect(() => { if (inPanel) window.scrollTo(0, 0) }, [inPanel])

  useEffect(() => {
    const on = () => setIsOffline(false)
    const off = () => setIsOffline(true)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      // Escape while editing the title cancels the edit, not the whole overlay.
      if (editingTitle) { setEditingTitle(false); return }
      if (!inPanel) requestClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingTitle, hasUnsaved])

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [])

  // A resumed session (route already fetched once, just re-opened) skips
  // the fetch entirely and renders straight from the cached briefing data.
  useEffect(() => {
    if (data) return
    let cancelled = false
    let revealTimer = null
    async function run() {
      if (targets.length === 0) {
        setError('No airports entered.')
        setLoading(false)
        return
      }
      // Offline with nothing cached for this route (openBriefing already
      // reused a matching cache instead of getting here) — don't spin the
      // radar-sweep animation for a fetch that can only fail.
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setError('You are offline and no cached briefing is available for this route. Connect to fetch one.')
        setLoading(false)
        return
      }
      const startedAt = Date.now()
      const resolvedFirs = (route.firs && route.firs.length)
        ? route.firs
        : autoDetectFirs(route.dep, route.arr, route.destAlts, route.enrouteCount, route.enrouteAlts)

      // NOTAMs for the airports AND the route FIRs (airspace/oceanic notices
      // — NOTAM/SIGMET's own auto-detect fetches these too, Briefing was
      // only ever fetching per-airport ones).
      const notamTargetIcaos = [...new Set([
        ...targets.map(t => t.icao),
        ...resolvedFirs.map(f => f.icao.toUpperCase()),
      ])]

      let sigmetFailed = false   // set when the SIGMET lookup fails: "none found" and "could not load" must stay apart
      const [weatherList, notamResult, allSigmets, routeResult] = await Promise.all([
        Promise.all(targets.map(async (t) => ({ ...t, ...(await fetchWeather(t.icao, BRIEFING_METAR_HOURS)) }))),
        fetchNotams(notamTargetIcaos),
        fetchAllSigmets(AbortSignal.timeout(15_000)).catch(() => { sigmetFailed = true; return [] }),
        lookupRoute(route),
      ])
      if (cancelled) return

      const notamBySource = {}
      for (const n of notamResult.notams) (notamBySource[n.source] ??= []).push(n)

      const firIds = new Set(resolvedFirs.map(f => f.icao.toUpperCase()))
      const scopedSigmets = filterSigmetsByFir(allSigmets, firIds)
        .sort((a, b) => (a.validTo?.getTime() ?? Infinity) - (b.validTo?.getTime() ?? Infinity))

      const reveal = () => {
        setBriefingData({
          airports: weatherList,
          notamsByIcao: notamBySource,
          sigmets: scopedSigmets,
          sigmetFailed,
          notamFailed: notamResult.failedIcaos || [],
          firsUsed: resolvedFirs,
          ...routeResult,   // { routeFixes } or { routeError } when a route was pasted
          fetchedAt: Date.now(),
        })
        // Push these same, already-fetched results into METAR/TAF, NOTAM
        // and SIGMET's own caches — no extra API calls — so opening one of
        // those tabs directly afterwards shows this route already loaded.
        syncModuleCaches({ route, weatherList, notamResult, resolvedFirs, scopedSigmets, sigmetFailed, hours: BRIEFING_METAR_HOURS })
        setLoading(false)
      }

      // Same rule as the other modules' fetch: let the radar-sweep animation
      // finish playing out before revealing results, so a fast response
      // doesn't cut it short.
      const remaining = computeAnimDuration(targets.length) - (Date.now() - startedAt)
      if (remaining > 0) revealTimer = setTimeout(reveal, remaining)
      else reveal()
    }
    run()
    return () => { cancelled = true; if (revealTimer) clearTimeout(revealTimer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const airports = data?.airports || []
  const notamsByIcao = data?.notamsByIcao || {}
  const notamFailed = data?.notamFailed || []   // locations neither NOTAM source answered (older saves have none)
  const sigmetFailed = !!data?.sigmetFailed
  // Briefings saved before the move to IndexedDB have validFrom/validTo as
  // strings (JSON round-trip) — revive them or SigmetCard throws.
  const firsUsed = data?.firsUsed || []
  // SIGMETs in the order the tab shows them (FIR by FIR along the route): a SIGMET's
  // number is its place in this list, on its card and on the map.
  const allSigmets = reviveSigmets(data?.sigmets)
  const sigmetGroups = firsUsed.map(fir => ({
    fir, list: allSigmets.filter(s => s.firId && s.firId.toUpperCase() === fir.icao.toUpperCase()),
  }))
  const sigmets = sigmetGroups.flatMap(g => g.list)
  const fetchedAt = data?.fetchedAt || null

  const depArr = airports.filter(a => a.label === 'DEPARTURE' || a.label === 'ARRIVAL')
  const destAltList = airports.filter(a => a.label.startsWith('DESTINATION ALTERNATE'))
  const eraList = airports.filter(a => a.label.startsWith('ENROUTE ALTERNATE'))

  const activeNotamCount = (icaos) => icaos.reduce((sum, icao) =>
    sum + (notamsByIcao[icao] || []).filter(n => n.validity.status === 'ACTIVE').length, 0)
  const notamCount = activeNotamCount(airports.map(a => a.icao)) + activeNotamCount(firsUsed.map(f => f.icao))

  // Editable title: an explicit rename, else the current save's name, else a
  // live preview of the auto-generated name once there's data to name.
  const displayTitle = titleDraft ?? savedEntry?.name ?? (data ? autoBriefingName(route, fetchedAt || Date.now()) : '')

  const commitTitle = (value) => {
    const trimmed = (value || '').trim()
    setEditingTitle(false)
    if (!trimmed) return
    setTitleDraft(trimmed)
    // Already saved — renaming updates it immediately. Not yet saved — the
    // draft just becomes the name Save uses when it's eventually clicked.
    if (isSaved) renameSavedBriefing(savedId, trimmed)
  }

  // Returns true once the briefing is really written to storage. If the device
  // storage is full it (re)opens the delete-oldest prompt — unless there is
  // nothing left to delete — and any other failure shows a message instead of
  // pretending the save worked.
  const commitSave = async () => {
    if (savingRef.current) return false
    savingRef.current = true
    setSaving(true)
    setSaveError('')
    try {
      const snap = await routeMapRef.current?.getMapSnapshot()
      const result = await saveBriefing(titleDraft ?? undefined, snap?.image ?? null, snap?.view ?? null)
      if (result.ok) return true
      if (result.reason === 'full' && useCalculatorStore.getState().briefing.saves.length > 0) {
        setStorageFull(true)
        setShowCapPrompt(true)
      } else {
        setShowCapPrompt(false)
        setSaveError(result.reason === 'full'
          ? 'Not saved — device storage is full.'
          : 'Not saved — could not write to device storage.')
      }
      return false
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }
  const attemptSave = async () => {
    if (!data) return
    if (isAtCap(saves, BRIEFING_SAVES_CAP)) { setStorageFull(false); setShowCapPrompt(true); return }
    await commitSave()
  }
  const handleDeleteOldestAndSave = async () => {
    const oldest = findOldest(saves)
    if (oldest) {
      const deleted = await deleteSavedBriefing(oldest.id)
      if (!deleted.ok) {
        setShowCapPrompt(false)
        setSaveError('Not saved — could not delete the oldest briefing.')
        return
      }
    }
    if (await commitSave()) setShowCapPrompt(false)
  }
  const handleSaveThenClose = async () => {
    setShowSavePrompt(false)
    if (isAtCap(saves, BRIEFING_SAVES_CAP)) { setStorageFull(false); setShowCapPrompt(true); return }
    if (await commitSave()) closeAnimated()
  }
  const handleDiscardAndClose = () => { setShowSavePrompt(false); closeAnimated() }

  return (
    <>
    <Shell inPanel={inPanel} closing={closing} onClose={requestClose}>
        <div style={{
          display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
          borderBottom: '1px solid var(--cp-border3)',
          ...(inPanel ? { paddingBottom: 12, marginBottom: 14 } : { padding: '12px 18px', background: 'var(--cp-bg2)' }),
        }}>
          <div style={{ minWidth: 0 }}>
            {inPanel && <button onClick={requestClose} className="cp-btn" style={{ fontSize: 10, padding: '4px 9px', marginBottom: 8, letterSpacing: '0.1em' }}>‹ BACK</button>}
            <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 9.5, fontWeight: 700,
              letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--cp-dim)' }}>
              ✈ Flight Briefing
            </div>
            {editingTitle ? (
              <input
                autoFocus
                defaultValue={displayTitle}
                onBlur={e => commitTitle(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') e.target.blur() }}
                className="cp-input"
                style={{
                  marginTop: 4, fontSize: 15, fontWeight: 600, padding: '4px 8px',
                  maxWidth: 420,
                }}
              />
            ) : displayTitle && (
              <button
                onClick={() => !viewOnly && setEditingTitle(true)}
                title={viewOnly ? undefined : 'Rename'}
                style={{
                  marginTop: 4, display: 'flex', alignItems: 'center', gap: 6,
                  background: 'none', border: 'none', cursor: viewOnly ? 'default' : 'pointer', padding: 0, maxWidth: '100%',
                }}
              >
                <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--cp-txt)',
                  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{displayTitle}</span>
                {!viewOnly && <span style={{ color: 'var(--cp-dim)', fontSize: 12, flexShrink: 0 }}>✎</span>}
              </button>
            )}
            {isSaved && data && (
              <div style={{ marginTop: 3, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 10px', fontFamily: 'var(--cb-font-mono)', fontSize: 9.5, fontWeight: 700,
                letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--cp-yellow)' }}>
                <span>{viewOnly ? 'Cloud copy · read-only' : 'Saved snapshot'}{formatSnapshotStamp(fetchedAt || savedEntry?.savedAt) && ` · data as of ${formatSnapshotStamp(fetchedAt || savedEntry?.savedAt)}`}</span>
              </div>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, marginTop: 2 }}>
            {!isSaved && data && (
              <button onClick={attemptSave} disabled={saving} className="cp-btn" style={{ fontSize: 10, letterSpacing: '0.1em' }}>
                {saving ? 'SAVING…' : 'SAVE'}
              </button>
            )}
            {!inPanel && <button onClick={requestClose} className="cp-btn" style={{ width: 28, height: 28, padding: 0 }}>✕</button>}
          </div>
        </div>

        {saveError && (
          <div style={{ color: 'var(--cp-red)', fontFamily: 'var(--cb-font-mono)', fontSize: 11,
            letterSpacing: '0.06em', padding: '6px 20px 0' }}>{saveError}</div>
        )}

        <div className={revealOnLoad && !loading && !error ? 'cp-reveal-in' : undefined} style={{ padding: inPanel ? 0 : '18px 20px 24px' }}>
          {loading ? (
            <RadarSweepLoader targets={targets.map(t => t.icao)} />
          ) : error ? (
            <div style={{ color: 'var(--cp-red)', fontFamily: 'var(--cb-font-mono)', fontSize: 12,
              letterSpacing: '0.08em', padding: '20px 0' }}>
              ERROR · {error}
            </div>
          ) : (
            <>
              {isOffline && (
                <div style={{
                  background: 'rgba(252,211,77,0.07)', border: '1px solid rgba(252,211,77,0.25)',
                  borderLeft: '3px solid var(--cp-yellow)', borderRadius: 4, padding: '8px 14px', marginBottom: 12,
                  display: 'flex', alignItems: 'center', gap: 8,
                  fontFamily: 'var(--cb-font-mono)', fontSize: 11, letterSpacing: '0.12em', color: 'var(--cp-yellow)',
                }}>
                  ⚠ OFFLINE <span style={{ color: 'var(--cp-dim)' }}>· SHOWING LAST FETCHED DATA</span>
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 14 }}>
                <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 10, color: 'var(--cp-dim)', letterSpacing: '0.08em', minWidth: 0 }}>
                  {route.dep && route.arr ? `${route.dep} → ${route.arr}` : route.dep || route.arr}
                  {fetchedAt && ` · FETCHED ${new Date(fetchedAt).toUTCString().toUpperCase()}`}
                </div>
                {localEntry && (
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    {link ? (
                      <MenuChip label="DUTY LOG" items={[
                        ...(linkedSectorName(dutyLogs, link) ? [{ heading: linkedSectorName(dutyLogs, link) }] : []),
                        { label: 'Go to duty log', onClick: openLog },
                        { label: 'Change…', onClick: () => setPickOpen(true) },
                        { label: 'Unlink', onClick: unlink, color: 'var(--cp-red)' },
                      ]} />
                    ) : (
                      <AddChip label="+ DUTY LOG" onClick={() => setPickOpen(true)} />
                    )}
                    <MenuChip label={ofpBusy ? (ofpBusy === 'reading' ? 'READING…' : 'DRAWING…') : (flightDetails ? 'OFP' : '+ OFP')}
                      empty={!flightDetails && !ofpBusy} disabled={(isOffline && !flightDetails) || !!ofpBusy} items={[
                        { heading: flightDetails ? 'Replace OFP' : 'Add OFP' },
                        { label: 'From file', onClick: () => ofpFileRef.current?.click(), disabled: isOffline },
                        { label: 'From CVR', onClick: () => setCvrOpen(true), disabled: isOffline || !syncCode },
                        ...(flightDetails ? [{ label: 'Remove OFP', onClick: () => setAskRemove(true), color: 'var(--cp-red)' }] : []),
                      ]} />
                  </div>
                )}
              </div>

              {localEntry && <input ref={ofpFileRef} type="file" accept=".txt,.xml,.pdf,application/pdf,text/plain,text/xml"
                onChange={pickOfp} style={{ display: 'none' }} aria-label="Choose OFP file" />}
              {ofpNote && <div role="status" style={{ fontSize: 11, color: 'var(--cp-yellow)', margin: '-6px 0 12px' }}>{ofpNote}</div>}

              {/* flow-root keeps the card's bottom margin inside, so the cover below (which stops 20px short of the bottom) matches the card */}
              <div style={{ position: 'relative', display: 'flow-root' }}>
              <RouteMap key={ofpJob?.pts ? 'redraw' : 'saved'} ref={routeMapRef} dep={route.dep} arr={route.arr} destAltList={destAltList} eraList={eraList} isOffline={isOffline}
                mapSnapshot={ofpJob?.pts ? null : savedEntry?.mapSnapshot ?? null} mapView={savedEntry?.mapView ?? null} savedAt={savedEntry?.savedAt}
                saved={isSaved && !ofpJob?.pts} redrawing={!!ofpJob?.pts} sigmets={sigmets}
                routeFixes={ofpJob?.pts ?? data?.routeFixes} routeError={ofpJob?.pts ? null : data?.routeError}
                fixNamesOn={ofpJob?.pts ? true : !!flightDetails && data?.routeFixes?.length > 0} />
              {/* While an OFP is added the map card is covered: the old picture, the live map being photographed under it and the
                  swap to the new picture are never seen. It lives outside RouteMap, which is rebuilt for the redraw. */}
              {ofpBusy && <SatLoader cover steps={ofpJob?.withActual ? OFP_CVR_STEPS : OFP_STEPS} art={<OfpRouteArt dep={route.dep} arr={route.arr} />}
                style={{ position: 'absolute', inset: '0 0 20px 0', zIndex: 5, borderRadius: 4, padding: '14px 12px' }} />}
              </div>

              <BriefingTabBar
                tabs={tabs}
                active={activeTab}
                onSelect={setActiveTab}
                counts={{ metar: airports.length, notam: notamCount, sigmet: sigmets.length }}
              />

              <PageSwitch inner={!inPanel} pageKey={activeTab} order={tabs.map(t => t.id)}>
              <div key={activeTab} data-steps="">
              {activeTab === 'flight' && <FlightDetailsTab d={flightDetails} actual={savedEntry?.actual ?? null} readOnly={viewOnly}
                canAttach={!!localEntry && !!syncCode && !isOffline && !ofpBusy}
                onAttachActual={async () => {
                  const r = await lookupActual(syncCode, flightDetails.info?.ofpNo)
                  if (!r.ok) return r
                  const res = await attachActual(localEntry.id, r.actual)
                  return res.ok ? { ok: true } : { ok: false, message: res.reason === 'full' ? 'Not attached — device storage is full.' : 'Not attached — could not write to device storage.' }
                }} />}
              {activeTab === 'satellite' && <SavedSatellite sat={satSnapshot} wind={windSnapshot} inPanel={inPanel} />}
              {activeTab === 'metar' && (
                <>
                  {/* ── Departure / Arrival ── */}
                  {depArr.length > 0 && (
                    <Section title="Departure & Arrival" color={SECTION_COLORS.depArr}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: 12 }}>
                        {depArr.map(a => <AirportCard key={a.icao} target={a} weather={a} />)}
                      </div>
                    </Section>
                  )}

                  {/* ── Destination Alternates ── */}
                  {destAltList.length > 0 && (
                    <Section title="Destination Alternates" color={SECTION_COLORS.destAlt}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: 12 }}>
                        {destAltList.map(a => <AirportCard key={a.icao} target={a} weather={a} />)}
                      </div>
                    </Section>
                  )}

                  {/* ── Enroute Alternates ── */}
                  {eraList.length > 0 && (
                    <Section title="Enroute Alternates" color={SECTION_COLORS.era}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: 12 }}>
                        {eraList.map(a => <AirportCard key={a.icao} target={a} weather={a} />)}
                      </div>
                    </Section>
                  )}
                </>
              )}

              {/* ── NOTAMs — per-airport, then per route FIR (airspace/oceanic notices) ── */}
              {activeTab === 'notam' && (
                <>
                  {/* same sections as the METAR/TAF tab */}
                  {[
                    ['Departure & Arrival', SECTION_COLORS.depArr, depArr, 320, true],
                    ['Destination Alternates', SECTION_COLORS.destAlt, destAltList, 320, true],
                    ['Enroute Alternates', SECTION_COLORS.era, eraList, 280, false],
                  ].filter(([, , list]) => list.length > 0).map(([title, color, list, minW, open]) => (
                    <Section key={title} title={title} color={color}>
                      <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(min(${minW}px, 100%), 1fr))`, gap: 12, alignItems: 'start' }}>
                        {list.map(a => <AirportNotamCard key={a.icao} target={a} notams={notamsByIcao[a.icao]} defaultOpen={open} failed={notamFailed.includes(a.icao)} />)}
                      </div>
                    </Section>
                  ))}

                  <Section title="Notams · Route FIRs" color={SECTION_COLORS.notam}>
                    {firsUsed.length === 0 ? (
                      <div style={{ fontSize: 12, color: 'var(--cp-dim)' }}>No FIRs could be determined from this route.</div>
                    ) : (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: 12, alignItems: 'start' }}>
                        {firsUsed.map(fir => <FirNotamCard key={fir.icao} fir={fir} notams={notamsByIcao[fir.icao]} failed={notamFailed.includes(fir.icao)} />)}
                      </div>
                    )}
                  </Section>
                </>
              )}

              {/* ── SIGMETs ── */}
              {activeTab === 'sigmet' && (
                <Section title="Sigmets · Route FIRs" color={SECTION_COLORS.sigmet}>
                  {firsUsed.length === 0 ? (
                    <div style={{ fontSize: 12, color: 'var(--cp-dim)' }}>No FIRs could be determined from this route.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {sigmetGroups.map((g, gi) => (
                        <FirSigmetCard key={g.fir.icao} fir={g.fir} now={now} sigmets={g.list} failed={sigmetFailed}
                          firstNum={sigmetGroups.slice(0, gi).reduce((n, p) => n + p.list.length, 1)} />
                      ))}
                    </div>
                  )}
                </Section>
              )}
              </div>
              </PageSwitch>
            </>
          )}
        </div>
    </Shell>

    {ofpAskPresence.mounted && ofpAskShown.current && <OfpMismatchPrompt closing={ofpAskPresence.closing}
      warn={ofpAskShown.current.warn} onAdd={() => startOfp(ofpAskShown.current.f, !!ofpAskShown.current.fromCvr)}
      onAnother={() => { const cvr = ofpAskShown.current.fromCvr; setOfpAsk(null); cvr ? setCvrOpen(true) : ofpFileRef.current?.click() }} onCancel={() => setOfpAsk(null)} />}
    {removePresence.mounted && <RemoveOfpPrompt closing={removePresence.closing} onRemove={doRemoveOfp} onCancel={() => setAskRemove(false)} />}
    {cvrPresence.mounted && (
      <BriefingPromptModal onDismiss={() => setCvrOpen(false)} closing={cvrPresence.closing}>
        <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--cp-acc)', marginBottom: 12 }}>
          Add OFP from CVR
        </div>
        <FromCvr syncCode={syncCode} isOnline={!isOffline} disabled={!!ofpBusy}
          readText={text => readOfpFile(new Blob([text]))} onLoaded={onCvrLoaded}
          prefer={localEntry && { dep: localEntry.route.dep, arr: localEntry.route.arr, dates: briefingDates(localEntry, lookupAirport(localEntry.route.dep)?.tz) }}
          panelStyle={{}} buttonStyle={{ padding: '8px 12px', fontSize: 10, borderRadius: 4, letterSpacing: '0.16em' }} />
      </BriefingPromptModal>
    )}

    {capPresence.mounted && (
      <CapReachedPrompt
        closing={capPresence.closing}
        oldest={findOldest(saves)}
        cap={BRIEFING_SAVES_CAP}
        storageFull={storageFull}
        onConfirm={handleDeleteOldestAndSave}
        onCancel={() => setShowCapPrompt(false)}
      />
    )}
    {savePresence.mounted && (
      <SaveBeforeClosePrompt
        closing={savePresence.closing}
        onSave={handleSaveThenClose}
        onDiscard={handleDiscardAndClose}
        onCancel={() => setShowSavePrompt(false)}
      />
    )}
    {localEntry && (
      <LinkPicker open={pickOpen} title="LINK DUTY LOG" subtitle={briefingName(localEntry)}
        searchHint="Search date, flight, route, tail…" allLabel="SHOW ALL LOGS"
        items={pickItems} onPick={pickSector} onCancel={() => setPickOpen(false)} />
    )}
    </>
  )
}
