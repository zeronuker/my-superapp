import React, { useState, useEffect } from 'react'
import Collapse from './Collapse'
import RadarSweepLoader, { computeAnimDuration } from './RadarSweepLoader'
import { getRoleStyle } from '../utils/metarSeverity'
import { useCalculatorStore } from '../store/calculatorStore'
import ResetButton from './ResetButton'
import ModeStrip from './ModeStrip'
import Select from '@brand/Select'
import { useTransitionAnim } from '../useTransitionAnim'
import Chevron from './Chevron'

// Airline logos and names — same public, CORS-open, key-less endpoint Malaysia
// Airports' own site calls client-side. Cached at module scope so the list
// (108 airlines, ~30KB) is fetched once per app session, not per tab visit.
// The names name the codeshare partners of Melbourne/Sydney flights.
let airlineLogosCache = null
async function loadAirlineLogos() {
  if (airlineLogosCache) return airlineLogosCache
  // Offline: this endpoint is third-party and uncached, so the request can
  // only fail — and on iOS it pops the system "Turn Off Airplane Mode"
  // alert. Return empty without caching it, so the next online visit still
  // fetches for real; logos are decoration, the board works without them.
  if (!navigator.onLine) return {}
  try {
    const r = await fetch('https://apss-prod-cms.myairports.com.my/api/get-all-airline-images', {
      signal: AbortSignal.timeout(8000),
    })
    const data = await r.json()
    airlineLogosCache = Object.fromEntries(data.map(a => [a.airlineCode, { image: a.airlineImage, name: a.airlineName }]))
  } catch {
    airlineLogosCache = {}
  }
  return airlineLogosCache
}

const DIRECTIONS = [{ id: 'D', label: 'Departure' }, { id: 'A', label: 'Arrival' }]

const AIRPORTS = [
  { label: 'KUL — KLIA Terminal 1', value: 'KLIA' },
  { label: 'KUL — KLIA Terminal 2', value: 'KLIA2' },
  { label: 'BKI — Kota Kinabalu',   value: 'BKI' },
  { label: 'KCH — Kuching',         value: 'KCH' },
  { label: 'LGK — Langkawi',        value: 'LGK' },
  { label: 'PEN — Penang',          value: 'PEN' },
  { label: 'MEL — Melbourne',       value: 'MEL' },
  { label: 'SYD — Sydney',          value: 'SYD' },
  { label: 'PER — Perth',           value: 'PER' },
  { label: 'BNE — Brisbane',        value: 'BNE' },
]

// Perth and Brisbane come from a metered plan: flight number, today only.
const FLIGHT_ONLY = new Set(['PER', 'BNE'])

const DAYS = [
  { label: 'Yesterday', value: -1 },
  { label: 'Today',     value: 0 },
  { label: 'Tomorrow',  value: 1 },
]

const CRITERIA = [
  { label: 'Flight Number', value: 'flight' },
  { label: 'City',          value: 'city' },
  { label: 'Airline',       value: 'airline' },
]

const sel = {
  background: 'var(--cp-bginput)', border: '1px solid var(--cp-border)',
  borderRadius: 4, color: 'var(--cp-txt)', fontFamily: 'var(--cb-font-mono)',
  fontSize: 12, padding: '7px 10px', outline: 'none', cursor: 'pointer', width: '100%',
}
const label = {
  fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase',
  color: 'var(--cp-dim)', fontFamily: 'var(--cb-font-mono)', marginBottom: 4,
}

// Overall flight status → accent colour. The API's `status` field means
// different things depending on `leg`: for departures it tracks the
// check-in desk then the gate (OPEN/CLOSED), for arrivals it tracks the
// baggage carousel (OPEN/FIRST BAG/LAST BAG/CLOSED) — same words, opposite
// urgency (departures' CLOSED means "hurry", arrivals' CLOSED means "done").
function statusColor(status, leg) {
  const s = (status || '').toUpperCase().trim()
  if (!s) return 'var(--cp-dim)'
  if (/DELAY|CANCEL/.test(s)) return 'var(--cp-red)'
  if (/RETIME/.test(s)) return 'var(--cp-orange)'
  if (/BOARD|FINAL CALL/.test(s)) return 'var(--cp-yellow)'
  if (/DEPART|LANDED|ARRIVED|AIRBORNE/.test(s)) return 'var(--cp-green)'
  if (leg === 'A') {
    if (/LAST BAG|^CLOSED$/.test(s)) return 'var(--cp-green)'
    if (/OPEN|FIRST BAG/.test(s)) return 'var(--cp-acc2)'
  } else {
    if (/^CLOSED$/.test(s)) return 'var(--cp-orange)'
    if (/OPEN/.test(s)) return 'var(--cp-acc2)'
  }
  return 'var(--cp-dim)'
}

// Gate box colour — independent of the overall status colour above, driven
// by the gate's own OPEN/BOARDING/FINAL CALL/CLOSED lifecycle so it reads
// as a simple traffic light: green (go) → yellow → orange → red (missed).
function gateStatusColor(gateStatus) {
  const s = (gateStatus || '').toUpperCase().trim()
  if (!s) return 'var(--cp-dim)'
  if (/CLOSED/.test(s)) return 'var(--cp-red)'
  if (/FINAL CALL/.test(s)) return 'var(--cp-orange)'
  if (/BOARDING/.test(s)) return 'var(--cp-yellow)'
  if (/OPEN/.test(s)) return 'var(--cp-green)'
  return 'var(--cp-dim)'
}

const CATEGORY = {
  I: { label: 'INTL', color: 'var(--cp-acc2)' },
  D: { label: 'DOM',  color: 'var(--cp-green)' },
}

const hm = (t) => (t ? t.slice(11, 16) : '—')

function FlightCard({ f, airlines }) {
  const logo = airlines[f.aircraftOperator]?.image
  const color = statusColor(f.status, f.leg)
  const gateColor = gateStatusColor(f.gate?.status)
  const place = f.leg === 'A' ? f.origin : f.destination
  const category = CATEGORY[f.category]
  const [logoOk, setLogoOk] = useState(true)
  const [showCodeshares, setShowCodeshares] = useState(false)
  const codeshares = f.codeShareFlights || []
  return (
    <div style={{
      background: 'var(--cp-bg3)', border: '1px solid var(--cp-border)',
      borderLeft: `3px solid ${color}`, borderRadius: 4, padding: '12px 14px',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <span style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 16, fontWeight: 700, color: 'var(--cp-txt)', letterSpacing: '0.03em' }}>
          {f.flightNumber}
        </span>
        <span style={{
          fontFamily: 'var(--cb-font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.06em',
          color, background: `color-mix(in srgb, ${color} 16%, transparent)`,
          border: `1px solid ${color}`, borderRadius: 4, padding: '3px 8px', whiteSpace: 'nowrap',
        }}>
          {f.status || 'UNKNOWN'}
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
        {logo && logoOk && (
          <img src={logo} alt="" onError={() => setLogoOk(false)}
            style={{ height: 28, width: 'auto', maxWidth: 56, objectFit: 'contain', flexShrink: 0 }} />
        )}
        <span style={{ fontSize: 13, color: 'var(--cp-muted)' }}>{f.name} →</span>
        <span style={{ fontSize: 13, fontWeight: 700, color: getRoleStyle('DEPARTURE').color }}>{place?.city}</span>
        {category && (
          <span style={{
            fontFamily: 'var(--cb-font-mono)', fontSize: 9, fontWeight: 700, letterSpacing: '0.04em',
            color: category.color, background: `color-mix(in srgb, ${category.color} 16%, transparent)`,
            border: `1px solid ${category.color}`, borderRadius: 4, padding: '2px 6px',
          }}>
            {category.label}
          </span>
        )}
      </div>

      {codeshares.length > 0 && (
        <>
          <button onClick={() => setShowCodeshares(s => !s)} style={{ boxShadow: 'var(--cp-key)',
            fontFamily: 'var(--cb-font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.06em',
            color: showCodeshares ? 'var(--cp-acc)' : 'var(--cp-dim)',
            background: showCodeshares ? 'var(--cp-accdim)' : 'var(--cb-surface-2)',
            border: `1px solid ${showCodeshares ? 'var(--cp-acc)' : 'var(--cp-border)'}`,
            borderRadius: 4, padding: '4px 8px', marginBottom: 8, cursor: 'pointer',
          }}>
            ALSO SOLD AS {codeshares.length} FLIGHT{codeshares.length === 1 ? '' : 'S'} <Chevron open={showCodeshares} style={{ marginLeft: 4 }} />
          </button>
          <Collapse open={showCodeshares}>
            <div style={{
              display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3px 10px',
              background: 'var(--cp-bg2)', border: '1px solid var(--cp-border)', borderRadius: 4,
              padding: '8px 10px', marginBottom: 12,
            }}>
              {codeshares.map(cs => (
                <div key={cs.afsKey} style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 10, color: 'var(--cp-txt)' }}>
                  {cs.flightNumber} <span style={{ color: 'var(--cp-dim)' }}>{cs.airline?.name || airlines[cs.airlineCode]?.name?.toUpperCase()}</span>
                </div>
              ))}
            </div>
          </Collapse>
        </>
      )}

      <div style={{ display: 'flex', alignItems: 'stretch', gap: 10 }}>
        <div style={{
          background: `color-mix(in srgb, ${gateColor} 12%, transparent)`, border: `1px solid ${gateColor}`, borderRadius: 4,
          padding: '6px 16px', display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', minWidth: 84,
        }}>
          <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 9, letterSpacing: '0.1em', color: gateColor, opacity: 0.9 }}>
            GATE{f.gate?.status ? ` · ${f.gate.status}` : f.gate?.name ? '' : ' · TBA'}
          </div>
          <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 24, fontWeight: 700, color: gateColor, lineHeight: 1.15 }}>
            {f.gate?.name || '—'}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 5, fontFamily: 'var(--cb-font-mono)', fontSize: 11 }}>
          <div><span style={{ color: 'var(--cp-dim)' }}>SCHED </span><span style={{ color: 'var(--cp-txt)', fontWeight: 700 }}>{hm(f.scheduledTime)}</span></div>
          <div><span style={{ color: 'var(--cp-dim)' }}>CHECK-IN </span><span style={{ color: 'var(--cp-txt)' }}>{f.checkIn?.counters || '—'}</span></div>
          {f.terminal && <div><span style={{ color: 'var(--cp-dim)' }}>TERMINAL </span><span style={{ color: 'var(--cp-txt)' }}>{f.terminal}</span></div>}
        </div>
      </div>
    </div>
  )
}

export default function Aerodromes() {
  const { direction, terminal, dayKey, criteria, query, results } = useCalculatorStore(s => s.gatefinder)
  const animStyle = useCalculatorStore(s => s.settings.animStyle)
  const dirAnim = useTransitionAnim(direction, ['D', 'A'], animStyle)
  const setField = useCalculatorStore(s => s.setGatefinderField)
  const resetGatefinder = useCalculatorStore(s => s.resetGatefinder)

  const flightOnly = FLIGHT_ONLY.has(terminal)

  const [loading, setLoading]         = useState(false)
  const [manualFetch, setManualFetch] = useState(false)
  const [scanTarget, setScanTarget]   = useState('')
  const [error, setError]             = useState(null)
  const [airlines, setAirlines]       = useState({})

  useEffect(() => { loadAirlineLogos().then(setAirlines) }, [])

  const search = async () => {
    if (criteria !== 'all' && !query.trim()) {
      setError('Enter a search value first')
      return
    }
    setLoading(true)
    setManualFetch(true)
    setScanTarget(query.trim() || AIRPORTS.find(a => a.value === terminal)?.value || terminal)
    setError(null)
    const startedAt = Date.now()

    let out = null
    let err = null
    try {
      const params = new URLSearchParams({
        code: direction, terminal, dayKey: String(dayKey), key: criteria, value: query.trim(),
      })
      const r = await fetch(`/api/gatefinder?${params}`, { signal: AbortSignal.timeout(15_000) })
      const data = await r.json().catch(() => null)
      if (!r.ok || !data) throw new Error(data?.error || 'Search failed')
      out = data.flightStatuses || []
    } catch (e) {
      err = e.name === 'TimeoutError' ? 'Request timed out' : (e.message || 'Search failed')
    }

    const reveal = () => {
      if (err) { setError(err); setField({ results: null }) } else { setField({ results: out }) }
      setLoading(false)
      setManualFetch(false)
    }

    // Animation always finishes before results are revealed — unless the
    // search errored, in which case surface it immediately.
    if (!err) {
      const remaining = computeAnimDuration(1) - (Date.now() - startedAt)
      if (remaining > 0) { setTimeout(reveal, remaining); return }
    }
    reveal()
  }

  const handleReset = (scope) => {
    resetGatefinder(scope)
    setError(null)
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
        <ResetButton
          onReset={handleReset}
          scoped
          copy="Choose what to clear. Can't be undone."
          options={[
            { value: 'fields', label: 'Clear fields only', desc: 'Resets airport, date, criteria & search box back to default. Keeps the results on screen.' },
            { value: 'all', label: 'Clear fields and results', desc: 'Also removes the flight results shown above.', danger: true },
          ]}
        />
      </div>

      <div className="cp-section-header">
        <span className="cp-section-title">Aerodromes</span>
        <div className="cp-divider" />
      </div>

      <ModeStrip options={DIRECTIONS} value={direction} onChange={d => setField({ direction: d })} marginBottom={10} />

      {/* the search form slides over when Departure / Arrival changes, like the other mode switches */}
      <div key={direction} className={dirAnim.className} style={dirAnim.style}>

      <div style={{ marginBottom: 10 }}>
        <div style={label}>Airport</div>
        <Select style={sel} value={terminal} options={AIRPORTS} onChange={t => {
          setField({ terminal: t, ...(FLIGHT_ONLY.has(t) && { criteria: 'flight', dayKey: 0 }) })
        }} />
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <div style={{ flex: 1 }}>
          <div style={label}>Date</div>
          {/* Perth and Brisbane: today only, so the other days are left out (the browser list greyed them) */}
          <Select style={sel} value={flightOnly ? 0 : dayKey} options={flightOnly ? DAYS.filter(d => d.value === 0) : DAYS} onChange={v => setField({ dayKey: Number(v) })} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={label}>Search by</div>
          <Select style={sel} value={flightOnly ? 'flight' : criteria} options={flightOnly ? CRITERIA.filter(c => c.value === 'flight') : CRITERIA} onChange={v => setField({ criteria: v })} />
        </div>
      </div>

      {flightOnly && (
        <div style={{ ...label, textTransform: 'none', letterSpacing: 0, marginBottom: 10 }}>
          Perth and Brisbane: flight number only, today only (limited monthly lookups).
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <input
          className="cp-input"
          placeholder="Flight no / city / airline"
          value={query}
          onChange={e => { setField({ query: e.target.value }); if (error) setError(null) }}
          onKeyDown={e => { if (e.key === 'Enter') search() }}
          style={{ minWidth: 0 }}
        />
        {/* `.cp-btn` clips its overflow, which lets a flex item shrink below its text: on a phone the box squeezed the
            button and cut "Searching…". It keeps a width that fits that label in full (so the label change never moves
            anything) and the box gives way. The shimmer while busy is the same as the other fetch buttons. */}
        <button className={`cp-btn cp-fetch-btn${loading ? ' busy' : ''}`} onClick={search} disabled={loading}
          style={{ whiteSpace: 'nowrap', flexShrink: 0, minWidth: 124 }}>
          {loading ? 'Searching…' : 'Search'}
        </button>
      </div>
      </div>

      {error && (
        <div style={{ fontFamily: 'var(--cb-font-mono)', fontSize: 12, color: 'var(--cp-red)', marginBottom: 12 }}>
          {error}
        </div>
      )}

      {manualFetch && <RadarSweepLoader targets={[scanTarget]} />}

      {results && !manualFetch && (
        <div className="aero-results">
          {results.length === 0 ? (
            <div style={{ fontFamily: 'var(--cb-font-body)', fontSize: 12, color: 'var(--cp-dim)' }}>
              No flights found.
            </div>
          ) : (
            results.map(f => <FlightCard key={f.afsKey} f={f} airlines={airlines} />)
          )}
        </div>
      )}
    </div>
  )
}
