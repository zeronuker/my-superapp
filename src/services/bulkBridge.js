// UPDATE ALL's hand-over to the briefing window. Adding an OFP with the map redrawn needs a briefing that is really open (the map is photographed
// live), so UPDATE ALL opens each manual briefing in turn and asks the open BriefingView, through this bridge, to run its usual "add OFP from CVR"
// job. The BriefingView registers a runner { id, run(fields) -> Promise<{ ok, actual, note }> } while it is open.

let runner = null
const waiting = new Set()

export function registerRunner(r) {
  runner = r
  waiting.forEach(w => w())
  return () => { if (runner === r) runner = null }
}

const sleep = ms => new Promise(res => setTimeout(res, ms))

/**
 * Waits for the briefing `id` to open (up to `waitMs`), lets its map settle (`settleMs`), then runs the OFP job (up to `runMs`).
 * Never rejects: -> { ok, actual, note }.
 */
export async function runInBriefing(id, fields, { waitMs = 20000, settleMs = 1500, runMs = 90000 } = {}) {
  if (runner?.id !== id) {
    await new Promise(resolve => {
      const done = () => { if (runner?.id === id) { waiting.delete(done); clearTimeout(t); resolve() } }
      const t = setTimeout(() => { waiting.delete(done); resolve() }, waitMs)
      waiting.add(done)
    })
  }
  if (runner?.id !== id) return { ok: false, note: 'The briefing did not open.' }
  await sleep(settleMs)
  if (runner?.id !== id) return { ok: false, note: 'The briefing closed before the OFP was added.' }
  try {
    return await Promise.race([runner.run(fields), sleep(runMs).then(() => ({ ok: false, note: 'It took too long, so it was skipped.' }))])
  } catch (e) { return { ok: false, note: `Something went wrong: ${e.message}` } }
}
