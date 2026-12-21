// Turns pdf.js text items ({ str, x, y, w, h, page }) into rows of cells, the common
// first step of every roster parser. Pure: the same items always give the same rows.

/** Rows in reading order (page, then top to bottom). Cells are left to right, blanks dropped,
 *  and the same text printed twice at the same spot (the PDF overprints some headings) kept once. */
export function groupRows(items, tol = 1.5) {
  const seen = new Set()
  const cells = []
  for (const it of items) {
    const str = String(it.str ?? '').replace(/\s+/g, ' ').trim()
    if (!str) continue
    const key = `${it.page}|${Math.round(it.x)}|${Math.round(it.y)}|${str}`
    if (seen.has(key)) continue
    seen.add(key)
    cells.push({ x: it.x, w: it.w ?? 0, y: it.y, page: it.page, str })
  }
  const rows = []
  for (const c of cells.sort((a, b) => a.page - b.page || b.y - a.y)) {
    const last = rows[rows.length - 1]
    if (last && last.page === c.page && Math.abs(last.y - c.y) <= tol) last.cells.push(c)
    else rows.push({ page: c.page, y: c.y, cells: [c] })
  }
  for (const r of rows) r.cells.sort((a, b) => a.x - b.x)
  return rows
}

/** Cells of a row whose left edge is in [lo, hi). */
export const inCols = (row, lo, hi) => row.cells.filter(c => c.x >= lo && c.x < hi)

/** Every cell's text from the page's own header lines, used to tell the formats apart. */
export const allText = items => items.map(i => i.str).join(' ')

/** A y that keeps counting down across pages, so a block split over a page break stays in one piece. */
export const PAGE_STEP = 700
export const globalY = (row) => row.y - (row.page - 1) * PAGE_STEP
