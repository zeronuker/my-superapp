/**
 * Vercel serverless proxy for anonymous duty-log backup/restore via Firestore.
 * No user accounts — the sync code itself is the only credential, so anyone
 * holding it can read or overwrite that document.
 *
 * Required Vercel environment variables:
 *   FIREBASE_PROJECT_ID
 *   FIREBASE_CLIENT_EMAIL
 *   FIREBASE_PRIVATE_KEY  – service-account key, with literal \n line breaks
 *
 * GET  /api/dutylog-sync?code=XXXX-XXXX-XXXX   -> { logs, updatedAt }                  read-only view, no ownership check
 * PUT  /api/dutylog-sync?code=XXXX-XXXX-XXXX   body: { logs: [...], deviceId }         push — owner-only, auto-claims if unowned
 * PUT  /api/dutylog-sync?code=XXXX-XXXX-XXXX&logId=ID  body: { log, deviceId }          push ONE log (replaced, or added) — the others stay
 * POST /api/dutylog-sync?code=XXXX-XXXX-XXXX   body: { deviceId }                      claim + restore — transfers ownership
 * DELETE /api/dutylog-sync?code=XXXX-XXXX-XXXX&logId=ID&deviceId=DEV                    drop ONE log — owner-only
 *
 * Saved briefings share the same code, owner and device id. They are far bigger than a
 * duty log (and Vercel rejects request bodies over ~4.5 MB), so each one is its own
 * document under dutylogs/<code>/briefings/<id>, sent one request at a time (&kind=briefing):
 * GET  ...&kind=briefing            -> { items: [{ id, name, savedAt, mapParts, satParts, windParts, row }] }  list, no ownership check
 * GET  ...&kind=briefing&id=ID      -> { entry, mapParts, satParts, windParts }          one briefing (without its pictures)
 * GET  ...&kind=briefing&id=ID&part=N[&what=map|sat|wind] -> { data }                    piece N of one of its pictures (map unless told)
 * PUT  ...&kind=briefing&id=ID      body: { entry, mapParts, satParts, windParts, row, deviceId }   owner-only
 * PUT  ...&kind=briefing&id=ID&part=N[&what=...] body: { data, deviceId }                owner-only
 * DELETE ...&kind=briefing&id=ID&deviceId=DEV                                            owner-only, with all its pieces
 * POST ...&kind=briefing            body: { deviceId }                                   claim ownership -> { items }
 *
 * The map picture and the Satellite tab's cloud ("sat") and winds ("wind") pictures are data URLs that can
 * be any size, so the client cuts each into pieces (each under the document limit) and sends them BEFORE the
 * entry, which records how many there are: a briefing that exists in the cloud is therefore always complete.
 * Map pieces are stored as parts/<n> (as they always were); the others as parts/sat-<n> and parts/wind-<n>.
 *
 * OFP inbox (&kind=ofp): the CVR bookmark (public/cvr-send.js, run on cvr.batikair.com.my) drops a flight's
 * XmlOFP here so the app can import it; it stays until the pilot removes it. Like a mailbox, the code alone is
 * enough for all four calls (no owner check), and the code must already exist. The text is stored gzipped
 * (base64, about a tenth of its size), so a long flight's OFP still fits one document.
 * POST   ...&kind=ofp&id=ID&label=LABEL  body: the XmlOFP as text/plain   (CORS open to the CVR site only)
 * GET    ...&kind=ofp                    -> { items: [{ id, label, sentAt }] }  newest first
 * GET    ...&kind=ofp&id=ID              -> { text, label, sentAt }
 * DELETE ...&kind=ofp&id=ID
 *
 * Actual-data inbox (&kind=actual): the same bookmark also drops CVR's reports export (the CSV, all the flights of
 * the month) here, one entry per month (id export-YYYY-MM, a new run replaces it), and the duty report / end times read off each
 * flight's report page as JSON (id duty-YYYY-MM). The app finds a briefing's flight
 * in it by OFP number. Same four calls and rules as the OFP inbox (it is the same code), stored in `actuals`.
 */

import { initializeApp, getApps, cert } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { gzipSync, gunzipSync } from 'node:zlib'
import { rateLimited } from './_rateLimit.js'

const CODE_RE = /^[A-Z0-9]{4,8}(-[A-Z0-9]{4,8}){1,3}$/
const MAX_PAYLOAD_BYTES = 900_000 // Firestore doc limit is 1 MiB
const MAX_OFP_BYTES = 4_000_000   // an XmlOFP as sent (Vercel refuses bodies over ~4.5 MB); it is stored gzipped
// Per code: the same 100 saved briefings the app itself allows, and room for a month or more of CVR OFPs.
const MAX_BRIEFINGS = 100
const MAX_OFPS = 500
const MAX_ACTUALS = 108 // a reports export, and the duty times, a month: three years
const MAX_ROSTERS = 240 // roster PDFs (as base64) plus one settings entry: 10 people for two years
const BRIEFING_ID_RE = /^[A-Za-z0-9-]{1,64}$/
// How many pieces each picture may have, by kind (a piece is up to 700 000 characters).
const MAX_PIECES = { map: 50, sat: 10, wind: 10 }

// Read-only cross-origin access for eLogbook's duty-log link feature.
const CORS_ORIGINS = ['https://www.claudeborne.my', 'http://localhost:5173']
// The CVR bookmark posts from the company site; it may use the two inboxes (OFPs, actual data) and nothing else.
const CVR_ORIGIN = 'https://cvr.batikair.com.my'
const CVR_KINDS = ['ofp', 'actual']
const INBOXES = {
  ofp: { coll: 'ofps', noun: 'OFP', max: MAX_OFPS },
  actual: { coll: 'actuals', noun: 'export', max: MAX_ACTUALS },
  roster: { coll: 'rosters', noun: 'roster', max: MAX_ROSTERS }, // the Roster tool's own backup: PDFs and its settings, from the app only
}

// The raw error can carry database paths and project details: log it, tell the client little.
function fail(res, e) {
  console.error('[dutylog-sync]', e)
  return res.status(502).json({ error: 'sync service error' })
}

function getDb() {
  if (!getApps().length) {
    const projectId = process.env.FIREBASE_PROJECT_ID
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL
    const privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n')

    if (!projectId || !clientEmail || !privateKey) {
      throw new Error('FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY env vars not set')
    }

    initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) })
  }
  return getFirestore()
}

// Saved briefings. `entry` is stored as a JSON string: Firestore refuses arrays inside
// arrays, which briefing data (route points) contains.
async function handleBriefing(req, res, ref) {
  const id = req.query.id ? String(req.query.id) : null
  if (id && !BRIEFING_ID_RE.test(id)) return res.status(400).json({ error: 'bad briefing id' })
  const part = req.query.part === undefined ? null : Number(req.query.part)
  const what = req.query.what === undefined ? 'map' : String(req.query.what)
  if (!Object.hasOwn(MAX_PIECES, what)) return res.status(400).json({ error: 'bad picture kind' })
  if (part !== null && (!id || !Number.isInteger(part) || part < 0 || part >= MAX_PIECES[what])) {
    return res.status(400).json({ error: 'bad piece' })
  }
  const briefings = ref.collection('briefings')
  const partDoc = (n, kind = what) => briefings.doc(id).collection('parts').doc(kind === 'map' ? String(n) : `${kind}-${n}`)
  const listItems = async () => {
    const list = await briefings.select('name', 'savedAt', 'mapParts', 'satParts', 'windParts', 'row').get()
    return list.docs.map(d => ({ id: d.id, ...d.data() }))
  }

  try {
    if (req.method === 'GET') {
      const snap = await ref.get()
      if (!snap.exists) return res.status(404).json({ error: 'no backup found for this code' })
      if (!id) return res.status(200).json({ items: await listItems() })
      if (part !== null) {
        const p = await partDoc(part).get()
        if (!p.exists) return res.status(404).json({ error: 'piece not found' })
        return res.status(200).json({ data: p.data().data })
      }
      const doc = await briefings.doc(id).get()
      if (!doc.exists) return res.status(404).json({ error: 'briefing not found' })
      const d = doc.data()
      return res.status(200).json({ entry: JSON.parse(d.json), mapParts: d.mapParts ?? 0, satParts: d.satParts ?? 0, windParts: d.windParts ?? 0 })
    }

    if (req.method === 'POST') {
      const deviceId = req.body?.deviceId
      if (!deviceId) return res.status(400).json({ error: 'deviceId required' })
      const snap = await ref.get()
      if (!snap.exists) return res.status(404).json({ error: 'no backup found for this code' })
      // Only the owner field: rewriting the whole document could put back an older copy of the logs.
      await ref.update({ ownerDeviceId: deviceId })
      return res.status(200).json({ items: await listItems() })
    }

    if (req.method === 'PUT' || req.method === 'DELETE') {
      const isPut = req.method === 'PUT'
      const deviceId = isPut ? req.body?.deviceId : req.query.deviceId
      if (!id || !deviceId) return res.status(400).json({ error: 'id and deviceId required' })
      // What is stored, as one string: a piece of the map picture, or the entry as JSON.
      const entry = isPut && part === null ? req.body?.entry : null
      let payload = null
      if (isPut && part !== null) {
        payload = req.body?.data
        if (typeof payload !== 'string') return res.status(400).json({ error: 'data string required' })
      } else if (isPut) {
        if (!entry || entry.id !== id) return res.status(400).json({ error: 'entry with a matching id required' })
        payload = JSON.stringify(entry)
      }
      if (payload !== null && Buffer.byteLength(payload) > MAX_PAYLOAD_BYTES) {
        return res.status(413).json({ error: 'briefing too large' })
      }
      const snap = await ref.get()
      const existingOwner = snap.exists ? snap.data().ownerDeviceId : null
      if (existingOwner && existingOwner !== deviceId) {
        return res.status(403).json({ error: 'this code is owned by another device' })
      }
      if (!isPut) {
        const doc = await briefings.doc(id).get()
        const counts = doc.exists ? { map: doc.data().mapParts ?? 0, sat: doc.data().satParts ?? 0, wind: doc.data().windParts ?? 0 } : {}
        for (const [kind, pieces] of Object.entries(counts)) for (let n = 0; n < pieces; n++) await partDoc(n, kind).delete()
        await briefings.doc(id).delete()
        return res.status(200).json({ ok: true })
      }
      // A briefing that is not there yet (its pieces come first) needs room: the code may hold only so many.
      if (!(await briefings.doc(id).get()).exists && (await briefings.count().get()).data().count >= MAX_BRIEFINGS) {
        return res.status(409).json({ error: `this code already holds ${MAX_BRIEFINGS} saved briefings` })
      }
      // Briefings can be the first thing synced to a new code; give it an owner (and no logs yet).
      if (!snap.exists) await ref.set({ logs: [], updatedAt: Date.now(), ownerDeviceId: deviceId })
      if (part !== null) {
        await partDoc(part).set({ data: payload })
      } else {
        const counts = {}
        for (const [kind, field] of [['map', 'mapParts'], ['sat', 'satParts'], ['wind', 'windParts']]) {
          counts[field] = Number(req.body[field]) || 0
          if (!Number.isInteger(counts[field]) || counts[field] < 0 || counts[field] > MAX_PIECES[kind]) return res.status(400).json({ error: `bad ${field}` })
        }
        // `row`: the few plain values the VIEW list draws a row from, so the list needs no download.
        const row = req.body.row ?? null
        if (row !== null && (typeof row !== 'object' || Array.isArray(row) || JSON.stringify(row).length > 2000)) {
          return res.status(400).json({ error: 'bad row' })
        }
        await briefings.doc(id).set({ name: String(entry.name ?? ''), savedAt: Number(entry.savedAt) || 0, json: payload, ...counts, row })
      }
      return res.status(200).json({ ok: true })
    }
  } catch (e) {
    return fail(res, e)
  }

  res.setHeader('Allow', 'GET, PUT, POST, DELETE')
  return res.status(405).json({ error: 'method not allowed' })
}

async function handleInbox(req, res, ref, { coll, noun, max }) {
  const id = req.query.id ? String(req.query.id) : null
  if (id && !BRIEFING_ID_RE.test(id)) return res.status(400).json({ error: `bad ${noun} id` })
  if (req.method !== 'GET' && !id) return res.status(400).json({ error: 'id required' })
  const items = ref.collection(coll)
  try {
    // Only a code that exists: a typo in the bookmark must not make a new, unseen mailbox.
    if (!(await ref.get()).exists) return res.status(404).json({ error: 'no backup found for this code' })
    if (req.method === 'GET') {
      if (!id) {
        const list = await items.select('label', 'sentAt').get()
        const rows = list.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.sentAt - a.sentAt)
        return res.status(200).json({ items: rows })
      }
      const doc = await items.doc(id).get()
      if (!doc.exists) return res.status(404).json({ error: `${noun} not found` })
      const { gz, text, label, sentAt } = doc.data()
      // `text`: an OFP stored before they were gzipped.
      return res.status(200).json({ text: gz ? gunzipSync(Buffer.from(gz, 'base64')).toString() : text, label, sentAt })
    }
    if (req.method === 'POST') {
      const text = req.body
      if (typeof text !== 'string' || !text) return res.status(400).json({ error: `${noun} text required` })
      if (Buffer.byteLength(text) > MAX_OFP_BYTES) return res.status(413).json({ error: `${noun} too large` })
      const gz = gzipSync(text).toString('base64')
      if (gz.length > MAX_PAYLOAD_BYTES) return res.status(413).json({ error: `${noun} too large` })
      if (!(await items.doc(id).get()).exists && (await items.count().get()).data().count >= max) {
        return res.status(409).json({ error: `this code already holds ${max} ${noun}s: remove some in the app` })
      }
      const sentAt = Date.now()
      await items.doc(id).set({ gz, label: String(req.query.label ?? '').slice(0, 60), sentAt })
      return res.status(200).json({ ok: true, sentAt })
    }
    if (req.method === 'DELETE') {
      await items.doc(id).delete()
      return res.status(200).json({ ok: true })
    }
  } catch (e) {
    return fail(res, e)
  }
  res.setHeader('Allow', 'GET, POST, DELETE')
  return res.status(405).json({ error: 'method not allowed' })
}

export default async function handler(req, res) {
  const origin = req.headers.origin
  if (origin === CVR_ORIGIN && CVR_KINDS.includes(req.query.kind)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
  } else if (CORS_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  }
  if (req.method === 'OPTIONS') return res.status(204).end()

  // A briefing sync sends one request per changed briefing, so it gets a bigger allowance.
  // The CVR bookmark sends a month of OFPs in one go (a list call, then one POST per flight).
  const isBriefing = req.query.kind === 'briefing'
  const kind = isBriefing ? 'briefing' : Object.hasOwn(INBOXES, req.query.kind) ? req.query.kind : 'logs'
  const limit = { briefing: 150, ofp: 60, actual: 60, roster: 60, logs: 20 }[kind]
  if (rateLimited(req, res, { limit, windowMs: 60_000, key: kind })) return

  const code = String(req.query.code || '').toUpperCase()
  if (!CODE_RE.test(code)) {
    return res.status(400).json({ error: 'code must look like XXXX-XXXX-XXXX' })
  }

  let db
  try {
    db = getDb()
  } catch (e) {
    console.error('[dutylog-sync] database setup failed:', e)
    return res.status(500).json({ error: 'sync service is not set up' })
  }

  const ref = db.collection('dutylogs').doc(code)

  if (isBriefing) return handleBriefing(req, res, ref)
  if (Object.hasOwn(INBOXES, req.query.kind)) return handleInbox(req, res, ref, INBOXES[req.query.kind])

  if (req.method === 'GET') {
    try {
      const snap = await ref.get()
      if (!snap.exists) return res.status(404).json({ error: 'no backup found for this code' })
      // The owner tag is what a push is checked against: no reason to show it to a viewer.
      const { ownerDeviceId: _owner, ...visible } = snap.data()
      return res.status(200).json(visible)
    } catch (e) {
      return fail(res, e)
    }
  }

  if (req.method === 'PUT') {
    // ?logId=X with body { log }: replace (or add) just that one log and leave the others as they are.
    const logId = req.query.logId
    const one = req.body?.log
    let logs = req.body?.logs
    const deviceId = req.body?.deviceId
    if (logId ? one?.id !== logId : !Array.isArray(logs)) {
      return res.status(400).json({ error: logId ? 'log with that id required' : 'logs array required' })
    }
    if (!deviceId) {
      return res.status(400).json({ error: 'deviceId required' })
    }
    const tooBig = (l) => Buffer.byteLength(JSON.stringify(l)) > MAX_PAYLOAD_BYTES
    if (!logId && tooBig(logs)) {
      return res.status(413).json({ error: 'backup too large' })
    }
    try {
      const snap = await ref.get()
      const existingOwner = snap.exists ? snap.data().ownerDeviceId : null
      if (existingOwner && existingOwner !== deviceId) {
        return res.status(403).json({ error: 'this code is owned by another device' })
      }
      if (logId) {
        const have = snap.exists ? snap.data().logs ?? [] : []
        logs = have.some(l => l.id === logId) ? have.map(l => (l.id === logId ? one : l)) : [...have, one]
        if (tooBig(logs)) return res.status(413).json({ error: 'backup too large' })
      }
      // Merge, and leave the owner alone when there is one: a claim made a moment ago must not be undone.
      await ref.set(existingOwner ? { logs, updatedAt: Date.now() } : { logs, updatedAt: Date.now(), ownerDeviceId: deviceId }, { merge: true })
      return res.status(200).json({ ok: true })
    } catch (e) {
      return fail(res, e)
    }
  }

  if (req.method === 'POST') {
    const deviceId = req.body?.deviceId
    if (!deviceId) {
      return res.status(400).json({ error: 'deviceId required' })
    }
    try {
      const snap = await ref.get()
      if (!snap.exists) return res.status(404).json({ error: 'no backup found for this code' })
      const data = snap.data()
      await ref.update({ ownerDeviceId: deviceId })   // the owner field only, see the briefing claim above
      return res.status(200).json({ logs: data.logs ?? [], updatedAt: data.updatedAt })
    } catch (e) {
      return fail(res, e)
    }
  }

  // One log deleted in the app: drop just that one from the stored list.
  if (req.method === 'DELETE') {
    const { logId, deviceId } = req.query
    if (!logId || !deviceId) return res.status(400).json({ error: 'logId and deviceId required' })
    try {
      const snap = await ref.get()
      if (!snap.exists) return res.status(200).json({ ok: true })
      const { ownerDeviceId, logs = [] } = snap.data()
      if (ownerDeviceId && ownerDeviceId !== deviceId) return res.status(403).json({ error: 'this code is owned by another device' })
      await ref.set({ logs: logs.filter(l => l.id !== logId), updatedAt: Date.now() }, { merge: true })
      return res.status(200).json({ ok: true })
    } catch (e) {
      return fail(res, e)
    }
  }

  res.setHeader('Allow', 'GET, PUT, POST, DELETE')
  return res.status(405).json({ error: 'method not allowed' })
}
