// Plan against actual for the Flight Details tab's ACTUAL view (pure, no React/DOM).
// `d` is the briefing's route.flightDetails (the OFP's figures), `a` the actual figures (utils/cvrActual.js).
// Planned times are always the OFP's own STD and STA, never CVR's schedule.

const minutes = (iso, ref) => { const m = (Date.parse(iso) - Date.parse(ref)) / 60000; return Number.isFinite(m) ? Math.round(m) : null }
const diff = (actual, plan) => (Number.isFinite(actual) && Number.isFinite(plan) ? Math.round(actual - plan) : null)

/** 'ok', 'none' (CVR has no actual times yet) or 'wrong' (the four times are not in order). */
export function actualTimes(a) {
  const t = [a?.offBlock, a?.takeOff, a?.landing, a?.onBlock].map(Date.parse)
  if (t.every(x => !Number.isFinite(x))) return 'none'
  return t.every(Number.isFinite) && t[0] <= t[1] && t[1] <= t[2] && t[2] <= t[3] ? 'ok' : 'wrong'
}

/**
 * Every difference the tab shows, each null when either side is missing:
 *  times               'ok', 'none' (CVR has no actual times yet) or 'wrong' (they are not in order, e.g. a wrong date
 *                      on the on-block time): with 'wrong' no time difference, verdict or profile is shown
 *  offDelta / onDelta  actual off block against STD, on block against STA (minutes)
 *  verdict             on block against STA: { word: 'EARLY' | 'ON TIME' | 'DELAY', min }
 *  blockMin, blockDelta, flightMin   actual block time against the OFP's STA - STD; actual flight time (take off to landing)
 *  fuel                { blockDelta (off-block fuel against block fuel), arrivalDelta (on-block fuel against arrival fuel),
 *                        planBurn (block fuel - arrival fuel), burnDelta }
 *  zfwDelta, towDelta  actual weights against the OFP's
 */
export function compareActual(d, a) {
  const info = d?.info ?? {}
  const times = actualTimes(a)
  const offDelta = times === 'ok' ? minutes(a.offBlock, info.std) : null
  const onDelta = times === 'ok' ? minutes(a.onBlock, info.sta) : null
  const blockMin = times === 'wrong' ? null : a?.blockMin ?? minutes(a?.onBlock, a?.offBlock)
  const planBlock = minutes(info.sta, info.std)
  const flightMin = times === 'wrong' ? null : a?.flightMin ?? minutes(a?.landing, a?.takeOff)
  const planBlockFuel = d?.fuel?.block?.kg, planArrival = d?.fuel?.arrival
  const planBurn = Number.isFinite(planBlockFuel) && Number.isFinite(planArrival) ? planBlockFuel - planArrival : null
  return {
    times, offDelta, onDelta,
    verdict: onDelta == null ? null : { word: onDelta < 0 ? 'EARLY' : onDelta > 0 ? 'DELAY' : 'ON TIME', min: Math.abs(onDelta) },
    blockMin, blockDelta: diff(blockMin, planBlock), flightMin,
    fuel: {
      blockDelta: diff(a?.fuel?.offBlock, planBlockFuel),
      arrivalDelta: diff(a?.fuel?.onBlock, planArrival),
      planBurn,
      burnDelta: diff(a?.fuel?.burn, planBurn),
    },
    zfwDelta: diff(a?.zfw, d?.weights?.zfw?.kg),
    towDelta: diff(a?.tow, d?.weights?.tow?.kg),
  }
}

/** Minutes as the difference chip shows them: +0:19 / −0:03 (a real minus sign); null for no difference. */
export function fmtDeltaMin(m) {
  if (!Number.isFinite(m) || m === 0) return null
  const a = Math.abs(m)
  return `${m < 0 ? '−' : '+'}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`
}
/** Kilograms as the difference chip shows them: +710 / −1,200; null for no difference. */
export function fmtDeltaKg(n) {
  if (!Number.isFinite(n) || n === 0) return null
  return `${n < 0 ? '−' : '+'}${Math.abs(n).toLocaleString('en-US')}`
}

/**
 * The chip's colour. 'more-bad' (times, burn, ZFW, TOW): less or early is good, more or late is bad.
 * 'plain' (block fuel, arrival fuel): plus is good, minus is bad. No difference: null (no chip).
 */
export function chipTone(delta, kind) {
  if (!Number.isFinite(delta) || delta === 0) return null
  const up = delta > 0
  return (kind === 'plain' ? up : !up) ? 'good' : 'bad'
}

/**
 * The flight profile, to scale: where take off and landing fall along the block time, in percent
 * (0 = off block, 100 = on block). Null unless all four times are there and in order.
 */
export function profileScale(a) {
  const t = [a?.offBlock, a?.takeOff, a?.landing, a?.onBlock].map(Date.parse)
  if (actualTimes(a) !== 'ok' || t[3] === t[0]) return null
  const span = t[3] - t[0]
  const pc = ms => Math.round(((ms - t[0]) / span) * 10000) / 100
  return { takeOff: pc(t[1]), landing: pc(t[2]) }
}
