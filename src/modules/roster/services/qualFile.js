// The file attached to a qualification (one PDF or picture), read, stored and shown on this device only.
// Stored as { type, data: ArrayBuffer } in the roster database; a picture is always redrawn as a JPEG first.
import { openPdf } from '../../../utils/pdfText'

export const MAX_PDF_BYTES = 10 * 1024 * 1024
const MAX_SIDE = 2000 // px, enough to read a passport page
const PAGE_WIDTH = 1600 // px a PDF page is drawn at, so pinching in stays sharp

/** 'pdf', 'image', or null for anything else (some phones leave the type empty, so the name counts too). */
export function fileKind({ name = '', type = '' }) {
  if (type === 'application/pdf' || (!type && /\.pdf$/i.test(name))) return 'pdf'
  if (type.startsWith('image/') || (!type && /\.(jpe?g|png|webp|heic|heif)$/i.test(name))) return 'image'
  return null
}

/** The size a picture is stored at: its longest side at most `max`, never enlarged. */
export function fitSize(w, h, max = MAX_SIDE) {
  const k = Math.min(1, max / Math.max(w, h))
  return { w: Math.round(w * k), h: Math.round(h * k) }
}

function canvasOf(w, h) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h })
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff' // brand-ok paper: a JPEG has no transparency
  ctx.fillRect(0, 0, w, h)
  return { canvas, ctx }
}

const toJpeg = canvas => new Promise((resolve, reject) => {
  canvas.toBlob(b => (b ? resolve(b) : reject(new Error('no picture'))), 'image/jpeg', 0.88)
})

async function shrink(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const { w, h } = fitSize(img.naturalWidth, img.naturalHeight)
    const { canvas, ctx } = canvasOf(w, h)
    ctx.drawImage(img, 0, 0, w, h)
    return await (await toJpeg(canvas)).arrayBuffer()
  } finally { URL.revokeObjectURL(url) }
}

/** A picked file, ready to store: { type, data }. Throws with a message to show. */
export async function prepareFile(file) {
  const kind = fileKind(file)
  if (!kind) throw new Error('Attach a PDF or a photo.')
  if (kind === 'image') {
    try { return { type: 'image/jpeg', data: await shrink(file) } } catch (_) { throw new Error('This picture could not be read.') }
  }
  if (file.size > MAX_PDF_BYTES) throw new Error('This PDF is over 10 MB.')
  const data = await file.arrayBuffer()
  try { await (await openPdf(data)).destroy() } catch (_) { throw new Error('This PDF could not be opened. It may need a password.') }
  return { type: 'application/pdf', data }
}

/** The stored file as pictures, one a page. A PDF page is turned into a picture at once, so a long one does not fill the memory. */
export async function* filePictures({ type, data }) {
  if (!data) throw new Error('no file')
  if (type !== 'application/pdf') { yield new Blob([data], { type }); return }
  const doc = await openPdf(data)
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p)
      const viewport = page.getViewport({ scale: PAGE_WIDTH / page.getViewport({ scale: 1 }).width })
      const { canvas, ctx } = canvasOf(Math.round(viewport.width), Math.round(viewport.height))
      await page.render({ canvasContext: ctx, viewport }).promise
      const picture = await toJpeg(canvas)
      canvas.width = canvas.height = 0
      yield picture
    }
  } finally { doc.destroy() }
}
