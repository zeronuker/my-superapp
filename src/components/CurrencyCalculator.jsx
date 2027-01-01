import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePresence, animDurationMs } from '../useTransitionAnim'
import { useScrollLock } from '../useScrollLock'
import { keyboardUp } from '../keyboardArea'
import * as Flags from 'country-flag-icons/react/3x2'
import { CURRENCIES, CURRENCY_BY_CODE } from '../data/currencies.js'
import { useShallow } from 'zustand/react/shallow'
import { useCalculatorStore, QUICK_BASE_MAX } from '../store/calculatorStore'
import ResetButton from './ResetButton'
import { currencyPickerRows } from '../utils/currencyPicker'
import ChamferFrame from '@brand/ChamferFrame'

// Last-resort hardcoded rates (USD base, circa 2024) — used only when a base
// currency has never been fetched AND the device is offline. Once a base has
// been fetched once, its full rate set is cached (see cb-rates-${base}) and
// used instead, regardless of which currencies are in the visible list.
const USD_RATES = {
  USD:1.000, CAD:1.360, MXN:17.05,
  EUR:0.920, GBP:0.730, CHF:0.880, SEK:10.48, NOK:10.48,
  AED:3.673, SAR:3.750, QAR:3.640, KWD:0.307, BHD:0.376, OMR:0.385,
  INR:83.12, PKR:278.0, BDT:110.0,
  CNY:7.240, JPY:149.5, KRW:1350.0, TWD:32.00, HKD:7.810,
  SGD:1.340, THB:36.00, MYR:4.700, IDR:16000, PHP:56.00, VND:25000,
  AUD:1.520, NZD:1.650,
}
function hardcodedRates(base) {
  const baseUSD = USD_RATES[base] || 1
  const out = {}
  for (const [code, usd] of Object.entries(USD_RATES)) out[code] = usd / baseUSD
  return out
}

// ── Rate cache ────────────────────────────────────────────────────────────
// A single cached rate table, anchored to whichever base was last fetched
// live. Currency rates are transitive — rate(B→X) = rate(A→X) / rate(A→B) —
// so this one table lets us derive accurate offline conversions for ANY
// base the user switches to, not just the one that happened to be cached.
const ANCHOR_KEY = 'cb-rates-anchor'
function loadAnchorCache() {
  try { const r = localStorage.getItem(ANCHOR_KEY); return r ? JSON.parse(r) : null }
  catch { return null }
}
function saveAnchorCache(anchor, rates, date) {
  try { localStorage.setItem(ANCHOR_KEY, JSON.stringify({ anchor, rates, date, fetchedAt: Date.now() })) }
  catch {}
}
function deriveRates(anchorCache, base) {
  if (!anchorCache) return null
  const { anchor, rates } = anchorCache
  if (base === anchor) return rates
  const baseRate = rates[base]
  if (!baseRate) return null
  const derived = {}
  for (const [code, rate] of Object.entries(rates)) derived[code] = rate / baseRate
  return derived
}
function formatCacheAge(fetchedAt) {
  if (!fetchedAt) return ''
  const mins = Math.floor((Date.now() - fetchedAt) / 60_000)
  if (mins < 60)  return `${mins}m ago`
  const h = Math.floor(mins / 60)
  if (h < 24)     return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

function formatAmount(value, format, symbol) {
  const num = parseFloat(value)
  if (isNaN(num)) return '—'
  const locale = format === 'eu' ? 'de-DE' : 'en-US'
  const formatted = num.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return symbol ? `${symbol} ${formatted}` : formatted
}

// Browser ICU data (Intl) has no distinct Latin-script symbol for these —
// only the bare code, or a non-Latin abbreviation (Arabic/Cyrillic/Amharic...)
// that would look inconsistent next to the rest of the list. Common informal
// Latin abbreviations, filling the gap Intl leaves for these currencies.
const SYMBOL_FALLBACKS = {
  AED: 'Dhs', ALL: 'L', ANG: 'ƒ', AWG: 'Afl.', BGN: 'lv', BHD: 'BD', BIF: 'FBu',
  BTN: 'Nu.', BYN: 'Br', CDF: 'FC', CHF: 'Fr.', CVE: 'Esc.', DJF: 'Fdj', DZD: 'DA',
  ERN: 'Nfk', ETB: 'Br', GMD: 'D', HTG: 'G', IQD: 'ID', IRR: 'Rls', JOD: 'JD',
  KES: 'KSh', KWD: 'KD', LSL: 'L', LYD: 'LD', MAD: 'DH', MDL: 'L', MKD: 'den.',
  MOP: 'P', MRU: 'UM', MVR: 'Rf', MWK: 'MK', MZN: 'MT', OMR: 'RO', PAB: 'B/.',
  PEN: 'S/', PGK: 'K', QAR: 'QR', RSD: 'din.', SAR: 'SR', SCR: 'SR', SDG: 'LS',
  SLE: 'Le', SOS: 'Sh', SZL: 'E', TJS: 'SM', TMT: 'm.', TND: 'DT', TZS: 'TSh',
  UGX: 'USh', UZS: "so'm", VES: 'Bs.', VUV: 'VT', WST: 'WS$', YER: 'YR',
}
const symbolCache = {}
function currencySymbol(code) {
  if (code in symbolCache) return symbolCache[code]
  let symbol = null
  try {
    const parts = new Intl.NumberFormat('en', { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' }).formatToParts(1)
    symbol = parts.find(p => p.type === 'currency')?.value || null
  } catch { symbol = null }
  if (symbol && symbol.toUpperCase() === code) symbol = SYMBOL_FALLBACKS[code] || null
  symbolCache[code] = symbol
  return symbol
}
function formatRate(rate, format) {
  const locale = format === 'eu' ? 'de-DE' : 'en-US'
  return parseFloat(rate).toLocaleString(locale, { minimumFractionDigits: 4, maximumFractionDigits: 4 })
}

function FlagIcon({ code, size = 22 }) {
  const meta = CURRENCY_BY_CODE[code]
  const Flag = meta && Flags[meta.country]
  if (!Flag) {
    return <span style={{ width: size, height: size * 0.667, borderRadius: 4, display: 'inline-block', background: 'var(--cp-bg3)', flexShrink: 0 }} />
  }
  return (
    <Flag
      title={meta.name}
      style={{ width: size, height: size * 0.667, borderRadius: 4, display: 'block', flexShrink: 0, boxShadow: '0 0 0 1px var(--cp-border2)' }}
    />
  )
}

// Backdrop + panel wrapper of the edit-list picker (the base currency is a drop-down under its button).
// It is absolutely positioned on the document (via a portal to <body>, which also keeps it
// clear of the app's own zoom settings) and opens where the user tapped, on a dimmed layer
// covering the whole page. The page does not scroll.
// `anchor` = { y } in document coordinates, captured when it opened.
// The on-screen keyboard shrinks the visible area (window.visualViewport) without telling the
// page layout, so the panel follows that area: it opens where it was tapped and, while a keyboard
// is up, sits in the middle of the visible area. Its result list shrinks via --cp-vvh.
// The part of the document the user can see right now (document coordinates for `top`).
function readView() {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null
  return vv ? { top: vv.pageTop, height: vv.height, kb: keyboardUp() } : { top: window.scrollY, height: window.innerHeight, kb: false }
}
// Where the panel's top edge goes: the tapped spot normally; while a keyboard is up, the middle of
// the visible area, never above its top (8px margin).
function panelTop(wanted, view, panelH) {
  const min = view.top + 8
  if (view.kb) return Math.max(min, view.top + (view.height - panelH) / 2)
  const max = view.top + view.height - panelH - 8
  return Math.max(min, Math.min(wanted, max))
}

function Overlay({ onClose, closing, anchor, children }) {
  useScrollLock(true)
  const [height, setHeight] = useState(null)
  const panelRef = useRef(null)
  const [view, setView] = useState(() => readView())
  const [panelH, setPanelH] = useState(0)

  useLayoutEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => setView(readView())
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update) }
  }, [])

  useLayoutEffect(() => {
    const h = panelRef.current?.closest('.cp-pop-in')?.offsetHeight || 0
    if (h !== panelH) setPanelH(h)
  })

  useLayoutEffect(() => {
    const size = () => setHeight(document.getElementById('root')?.offsetHeight || document.documentElement.scrollHeight)
    size()
    window.addEventListener('resize', size)
    return () => window.removeEventListener('resize', size)
  }, [])

  return createPortal(
    <div
      onClick={onClose}
      className={`cp-backdrop-in${closing ? ' is-closing' : ''}`}
      style={{
        position: 'absolute', top: 0, left: 0, width: '100%', boxSizing: 'border-box', zIndex: 1000,
        background: 'var(--cb-scrim)', height: height ?? '100%', '--cp-vvh': `${view.height}px`,
      }}
    >
      <ChamferFrame
        className={`cp-pop-in${closing ? ' is-closing' : ''}`}
        onClick={e => e.stopPropagation()}
        style={{
          position: 'absolute', top: panelTop(anchor.y, view, panelH), left: 0, right: 0, marginInline: 'auto',
          width: 'min(380px, calc(100% - 32px))', boxSizing: 'border-box',
          transition: 'top 0.15s ease',
        }}
      >
        <div ref={panelRef}>{children}</div>
      </ChamferFrame>
    </div>,
    document.body
  )
}

// 16px stops iOS zooming into the field when it is focused.
function SearchInput({ value, onChange, placeholder }) {
  return (
    <input
      autoFocus
      type="text"
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className="cp-input"
      style={{ margin: 12, marginBottom: 6, fontSize: 16, width: 'calc(100% - 24px)', boxSizing: 'border-box' }}
    />
  )
}

// The pickers only list a few rows at a time (a short scroll window), not the
// full currency list.
const PICKER_RESULTS_STYLE = {
  overflowY: 'auto', maxHeight: 'min(30vh, 220px, max(56px, calc(var(--cp-vvh, 100vh) - 200px)))', padding: '0 6px 8px',
  WebkitOverflowScrolling: 'touch',
}
const PICKER_HINT_STYLE = { margin: '0 12px 6px', fontSize: 11, color: 'var(--cp-dim)', lineHeight: 1.4 }
const matchCountText = (n) => `${n} ${n === 1 ? 'match' : 'matches'}`

export default function CurrencyCalculator() {
  const { currency, setCurrencyAmount, setCurrencyBase, setCurrencyList, setQuickBaseCurrencies, resetCurrency, settings } = useCalculatorStore(useShallow(s => ({
    currency: s.currency,
    setCurrencyAmount: s.setCurrencyAmount,
    setCurrencyBase: s.setCurrencyBase,
    setCurrencyList: s.setCurrencyList,
    setQuickBaseCurrencies: s.setQuickBaseCurrencies,
    resetCurrency: s.resetCurrency,
    settings: s.settings,
  })))
  const { amount, base, list, quickBase } = currency

  const [rates, setRates] = useState({})
  const [loading, setLoading] = useState(false)
  const [rateSource, setRateSource] = useState(null)
  const [rateDate, setRateDate] = useState(null)
  const [rateFetchedAt, setRateFetchedAt] = useState(null)
  const [fetchTrigger, setFetchTrigger] = useState(0)

  const [baseOpen, setBaseOpen] = useState(false)
  const basePresence = usePresence(baseOpen)
  const [baseSearch, setBaseSearch] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)
  const pickerPresence = usePresence(pickerOpen)
  const [pickerSearch, setPickerSearch] = useState('')
  // What was selected when each picker opened — the empty-box rows come from
  // this, so a row stays put when it is un-starred / unticked (see currencyPicker.js).
  const [baseBaseline, setBaseBaseline] = useState([])
  // Where a picker was opened (document coordinates) — see Overlay.
  const [anchor, setAnchor] = useState({ y: 0 })
  const [pickerBaseline, setPickerBaseline] = useState([])

  const dragIndex = useRef(null)

  const handleReset = () => {
    resetCurrency()
    setRateSource(null); setRateDate(null); setRateFetchedAt(null); setRates({})
  }

  // ── Re-fetch live rate when connectivity is restored ───────────────────
  useEffect(() => {
    const handleOnline = () => setFetchTrigger(t => t + 1)
    window.addEventListener('online', handleOnline)
    return () => window.removeEventListener('online', handleOnline)
  }, [])

  // Fetch live rates for the current base, falling back to the anchor cache
  // (derived cross-rates) when offline, and to the static table only if no
  // anchor has ever been cached at all.
  useEffect(() => {
    let cancelled = false
    const doFetch = async () => {
      const anchorCache = loadAnchorCache()
      const derived = deriveRates(anchorCache, base)
      if (derived) {
        setRateSource('cached'); setRateDate(anchorCache.date); setRateFetchedAt(anchorCache.fetchedAt); setRates(derived)
      }

      if (!navigator.onLine) {
        if (!derived) { setRateSource(anchorCache ? 'offline' : 'never-cached'); setRateDate(null); setRateFetchedAt(null); setRates(hardcodedRates(base)) }
        setLoading(false)
        return
      }

      if (!derived) setLoading(true)
      try {
        const response = await fetch(`https://api.exchangerate-api.com/v4/latest/${base}`, { signal: AbortSignal.timeout(5000) })
        if (!response.ok) throw new Error('non-200')
        const data = await response.json()
        if (cancelled) return
        saveAnchorCache(base, data.rates, data.date)
        setRateSource('live'); setRateDate(data.date || new Date().toISOString().split('T')[0]); setRateFetchedAt(null); setRates(data.rates)
      } catch {
        if (cancelled) return
        if (!derived) { setRateSource(anchorCache ? 'offline' : 'never-cached'); setRateDate(null); setRateFetchedAt(null); setRates(hardcodedRates(base)) }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    doFetch()
    return () => { cancelled = true }
  }, [base, fetchTrigger])

  const moveItem = (from, to) => {
    if (to < 0 || to >= list.length) return
    const next = [...list]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    setCurrencyList(next)
  }

  const removeFromList = (code) => setCurrencyList(list.filter(c => c !== code))
  const toggleInList = (code) => setCurrencyList(list.includes(code) ? list.filter(c => c !== code) : [...list, code])
  const toggleQuickBase = (code) => {
    if (quickBase.includes(code)) { setQuickBaseCurrencies(quickBase.filter(c => c !== code)); return }
    if (quickBase.length >= QUICK_BASE_MAX) return
    setQuickBaseCurrencies([...quickBase, code])
  }

  const selectBase = (code) => {
    setCurrencyBase(code)
    setBaseOpen(false); setBaseSearch('')
  }
  const anchorTo = (el) => setAnchor({ y: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 8) })
  const openBasePicker = () => { setBaseBaseline(quickBase); setBaseOpen(true) }
  const closeBasePicker = () => { setBaseOpen(false); setBaseSearch('') }
  // the drop-down comes into view when it opens (a sideways phone has no room under the button),
  const showDrop = useCallback(el => el?.scrollIntoView({ block: 'nearest', behavior: animDurationMs() ? 'smooth' : 'auto' }), [])
  // and a tap anywhere else closes it: the header and tool bar sit above the backdrop
  const baseWrap = useRef(null)
  useEffect(() => {
    if (!baseOpen) return undefined
    const away = e => { if (!baseWrap.current?.contains(e.target)) closeBasePicker() }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [baseOpen])
  const openListPicker = (e) => { anchorTo(e.currentTarget); setPickerBaseline(list); setPickerOpen(true) }

  const baseMeta = CURRENCY_BY_CODE[base]
  const amountNum = parseFloat(amount)
  const amountInvalid = amount !== '' && isNaN(amountNum)

  const baseResults = currencyPickerRows({ query: baseSearch, all: CURRENCIES, byCode: CURRENCY_BY_CODE, baseline: baseBaseline, current: quickBase, base })
  const pickerResults = currencyPickerRows({ query: pickerSearch, all: CURRENCIES, byCode: CURRENCY_BY_CODE, baseline: pickerBaseline, current: list, base })

  return (
    <div className="currency-shell">
      <div className="currency-reset"><ResetButton onReset={handleReset} /></div>

      <div className="currency-inputs">
      <div>
        <div className="cp-label" style={{ marginBottom: 6 }}>Amount</div>
        <input
          type="number" inputMode="decimal"
          value={amount}
          onChange={e => setCurrencyAmount(e.target.value)}
          placeholder="Enter amount"
          className="cp-input"
          style={{ fontSize: 18, borderColor: amountInvalid ? 'var(--cp-red)' : undefined }}
        />
        {amountInvalid && (
          <div style={{ fontSize: 11, color: 'var(--cp-red)', marginTop: 4, letterSpacing: '0.06em', fontFamily: 'var(--cb-font-mono)' }}>
            Enter a valid number
          </div>
        )}
      </div>

      <div>
        <div className="cp-label" style={{ marginBottom: 6 }}>Base currency</div>
        <div ref={baseWrap} style={{ position: 'relative' }}>
          <button
            onClick={openBasePicker}
            aria-haspopup="listbox"
            aria-expanded={baseOpen}
            className="cp-input"
            style={{ display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', cursor: 'pointer', fontFamily: 'var(--cb-font-mono)' }}
          >
            <FlagIcon code={base} />
            <span style={{ fontSize: 14, fontWeight: 700 }}>{base}</span>
            {currencySymbol(base) && <span style={{ fontSize: 12, color: 'var(--cp-dim)' }}>{currencySymbol(base)}</span>}
            <span style={{ fontSize: 12, color: 'var(--cp-dim)', flex: 1 }}>{baseMeta?.name}</span>
            <span style={{ color: 'var(--cp-dim)' }}>▾</span>
          </button>
          {basePresence.mounted && (
            <>
              {baseOpen && <div onClick={closeBasePicker} style={{ position: 'fixed', inset: 0, zIndex: 9 }} />}
              <div ref={showDrop} className={`cp-drop-in${basePresence.closing ? ' is-closing' : ''}`} style={{
                position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 10, scrollMarginBottom: 16,
                background: 'var(--cp-bg2)', border: '1px solid var(--cp-border)', borderRadius: 4, boxShadow: 'var(--cb-sh2)', overflow: 'hidden',
              }}>
                <SearchInput value={baseSearch} onChange={setBaseSearch} placeholder="Search code or name…" />
                <div style={PICKER_HINT_STYLE}>
                  {baseSearch.trim()
                    ? matchCountText(baseResults.length)
                    : `Quick-select (${quickBase.length}/${QUICK_BASE_MAX}): tap ★ to add or remove. Type to search all currencies.`}
                </div>
                <div key={baseSearch} style={PICKER_RESULTS_STYLE}>
                  {baseResults.map(c => {
                    const isQuick = quickBase.includes(c.code)
                    const quickDisabled = !isQuick && quickBase.length >= QUICK_BASE_MAX
                    return (
                      <div
                        key={c.code}
                        style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '8px 8px', borderRadius: 4 }}
                        onMouseEnter={e => e.currentTarget.style.background = 'var(--cp-bg3)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                      >
                        <button
                          onClick={() => selectBase(c.code)}
                          style={{
                            display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0, textAlign: 'left',
                            background: 'transparent', border: 'none', padding: 0,
                            cursor: 'pointer', color: 'var(--cp-txt)', fontFamily: 'var(--cb-font-mono)',
                          }}
                        >
                          <FlagIcon code={c.code} />
                          <span style={{ fontSize: 13, fontWeight: 700, width: 44 }}>{c.code}</span>
                          <span style={{ fontSize: 12, color: 'var(--cp-dim)', width: 20 }}>{currencySymbol(c.code)}</span>
                          <span style={{ fontSize: 12, color: 'var(--cp-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</span>
                        </button>
                        <button
                          onClick={() => toggleQuickBase(c.code)}
                          disabled={quickDisabled}
                          className="cp-btn"
                          style={{
                            border: 'none', padding: '2px 6px', fontSize: 15, lineHeight: 1,
                            color: isQuick ? 'var(--cp-acc)' : 'var(--cp-dim)', opacity: quickDisabled ? 0.35 : 1,
                            cursor: quickDisabled ? 'default' : 'pointer',
                          }}
                          title={isQuick ? 'Remove from quick-select' : quickDisabled ? `Quick-select full (max ${QUICK_BASE_MAX})` : 'Add to quick-select'}
                        >
                          {isQuick ? '★' : '☆'}
                        </button>
                      </div>
                    )
                  })}
                  {baseResults.length === 0 && <div style={{ padding: 16, fontSize: 12, color: 'var(--cp-dim)', textAlign: 'center' }}>{baseSearch.trim() ? 'No matches' : 'Nothing here yet. Type to search.'}</div>}
                </div>
              </div>
            </>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
          {quickBase.map(code => (
            <button
              key={code}
              onClick={() => selectBase(code)}
              className="cp-btn"
              style={{
                display: 'flex', alignItems: 'center', gap: 6, padding: '5px 10px', fontSize: 12,
                fontFamily: 'var(--cb-font-mono)', fontWeight: 700,
                border: `1px solid ${code === base ? 'var(--cp-acc)' : 'var(--cp-border2)'}`,
                background: code === base ? 'var(--cp-accdim)' : 'transparent',
                color: code === base ? 'var(--cp-acc)' : 'var(--cp-txt)',
              }}
            >
              <FlagIcon code={code} size={16} />
              {code}
            </button>
          ))}
        </div>
      </div>
      </div>

      <div className="cp-divider currency-divider" />

      <div className="currency-list">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="cp-section-header" style={{ margin: 0 }}>Converted to</div>
        <button onClick={openListPicker} className="cp-btn" style={{ fontSize: 11, padding: '6px 12px' }}>
          + Edit list
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {list.length === 0 && (
          <div style={{ fontSize: 12, color: 'var(--cp-dim)', textAlign: 'center', padding: '20px 0' }}>
            No currencies in your list. Tap "+ Edit list" to add some.
          </div>
        )}
        {list.map((code, i) => {
          const rate = rates[code]
          const symbol = currencySymbol(code)
          const converted = (!isNaN(amountNum) && rate) ? formatAmount(amountNum * rate, settings.numberFormat, symbol) : '—'
          const meta = CURRENCY_BY_CODE[code]
          return (
            <div
              key={code}
              draggable
              onDragStart={() => { dragIndex.current = i }}
              onDragOver={e => e.preventDefault()}
              onDrop={() => { if (dragIndex.current !== null) { moveItem(dragIndex.current, i); dragIndex.current = null } }}
              style={{
                background: 'var(--cp-bg3)', border: '1px solid var(--cp-border2)', borderRadius: 4,
                padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
              }}
            >
              <span style={{ cursor: 'grab', color: 'var(--cp-dim)', fontSize: 14, lineHeight: 1 }} title="Drag to reorder">⠿</span>
              <FlagIcon code={code} />
              <div style={{ flex: '1 1 90px', minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, fontFamily: 'var(--cb-font-mono)' }}>{code}</span>
                  {symbol && <span style={{ fontSize: 11, color: 'var(--cp-dim)', fontFamily: 'var(--cb-font-mono)' }}>{symbol}</span>}
                  <span style={{ fontSize: 10, color: 'var(--cp-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{meta?.name}</span>
                </div>
                {rate && (
                  <div style={{ fontSize: 9, color: 'var(--cp-dim)', letterSpacing: '0.05em', marginTop: 2 }}>
                    1 {base} = {formatRate(rate, settings.numberFormat)} {code}
                  </div>
                )}
              </div>
              <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--cp-green)', fontFamily: 'var(--cb-font-mono)', whiteSpace: 'nowrap', marginLeft: 'auto' }}>
                {loading && !rate ? '···' : converted}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <button onClick={() => moveItem(i, i - 1)} disabled={i === 0} className="cp-btn" style={{ padding: '0 6px', fontSize: 9, lineHeight: '14px', border: 'none', opacity: i === 0 ? 0.3 : 1 }}>▲</button>
                <button onClick={() => moveItem(i, i + 1)} disabled={i === list.length - 1} className="cp-btn" style={{ padding: '0 6px', fontSize: 9, lineHeight: '14px', border: 'none', opacity: i === list.length - 1 ? 0.3 : 1 }}>▼</button>
              </div>
              <button onClick={() => removeFromList(code)} className="cp-btn-danger" style={{ padding: '4px 8px', fontSize: 12, border: 'none' }} title="Remove">×</button>
            </div>
          )
        })}
      </div>
      </div>

      {rateSource && !loading && (
        <div className="cp-card-bg3 currency-source" style={{
          border: `1px solid ${rateSource === 'cached' ? 'rgba(var(--cp-acc-rgb),0.2)' : rateSource === 'live' ? 'var(--cp-border2)' : 'rgba(245,197,66,0.3)'}`,
          borderRadius: 4, padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 4,
        }}>
          <div style={{ fontSize: 10, color: rateSource === 'cached' ? 'var(--cp-acc)' : rateSource === 'live' ? 'var(--cp-green)' : 'var(--cp-yellow)', letterSpacing: '0.15em', fontWeight: 700 }}>
            {rateSource === 'live' ? '● LIVE RATE' : rateSource === 'cached' ? '● SAVED RATE' : rateSource === 'never-cached' ? '⚠ NO SAVED RATES YET' : '⚠ OFFLINE RATE'}
          </div>
          <div style={{ fontSize: 10, color: 'var(--cp-dim)', letterSpacing: '0.08em', lineHeight: 1.6 }}>
            {rateSource === 'live' ? (
              <>Source: ExchangeRate-API (exchangerate-api.com)<br />Effective date: {rateDate} (UTC) · Rates updated daily</>
            ) : rateSource === 'cached' ? (
              <>Source: ExchangeRate-API (last downloaded {formatCacheAge(rateFetchedAt)})<br />Effective date: {rateDate} (UTC) · Connect to refresh</>
            ) : rateSource === 'never-cached' ? (
              <>Connect to the internet once to download accurate exchange rates.<br />Showing rough built-in estimates for major currencies only</>
            ) : (
              <>Source: Built-in rates (no internet connection)<br />These rates are approximate and may not reflect current market values</>
            )}
          </div>
        </div>
      )}

      {pickerPresence.mounted && (
        <Overlay closing={pickerPresence.closing} anchor={anchor} onClose={() => { setPickerOpen(false); setPickerSearch('') }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 12px 0' }}>
            <div className="cp-label" style={{ margin: 0 }}>Currencies to show ({list.length})</div>
            <button onClick={() => { setPickerOpen(false); setPickerSearch('') }} className="cp-btn" style={{ padding: '4px 10px', fontSize: 11 }}>Done</button>
          </div>
          <SearchInput value={pickerSearch} onChange={setPickerSearch} placeholder="Search code or name…" />
          <div style={PICKER_HINT_STYLE}>
            {pickerSearch.trim()
              ? matchCountText(pickerResults.length)
              : `Currencies you are showing (${list.length}). Type to search all currencies.`}
          </div>
          <div key={pickerSearch} style={PICKER_RESULTS_STYLE}>
            {pickerResults.map(c => {
              const checked = list.includes(c.code)
              return (
                <label
                  key={c.code}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10, width: '100%',
                    padding: '8px 8px', borderRadius: 4, cursor: 'pointer',
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--cp-bg3)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <input type="checkbox" className="cbchk" checked={checked} onChange={() => toggleInList(c.code)} />
                  <FlagIcon code={c.code} />
                  <span style={{ fontSize: 13, fontWeight: 700, width: 44, fontFamily: 'var(--cb-font-mono)' }}>{c.code}</span>
                  <span style={{ fontSize: 12, color: 'var(--cp-dim)', width: 20 }}>{currencySymbol(c.code)}</span>
                  <span style={{ fontSize: 12, color: 'var(--cp-dim)' }}>{c.name}</span>
                </label>
              )
            })}
            {pickerResults.length === 0 && <div style={{ padding: 16, fontSize: 12, color: 'var(--cp-dim)', textAlign: 'center' }}>{pickerSearch.trim() ? 'No matches' : 'Nothing here yet. Type to search.'}</div>}
          </div>
        </Overlay>
      )}
    </div>
  )
}
