// Which people have a column in the Roster table (pure). People are person keys (rosterMonths.js `personKey`).
// A choice is { off, kept }: `off` = hidden by a tap on their avatar, `kept` = brought back that way, the latest last.
// Someone brought back is at the bottom of the crew list, so with more people than columns they would not fit: `kept` keeps them in.

export const ALL_ON = { off: [], kept: [] }
const drop = (list, key) => list.filter(k => k !== key)

export const hideColumn = (c, key) => ({ off: [...drop(c.off, key), key], kept: drop(c.kept, key) })
export const showColumn = (c, key) => ({ off: drop(c.off, key), kept: [...drop(c.kept, key), key] })

/** Tapped in the crew list: first in line, and at least one of `count` columns is free of kept people for them. */
export function frontColumn(c, key, count) {
  const kept = drop(c.kept, key)
  return { off: drop(c.off, key), kept: kept.slice(Math.max(0, kept.length - (count - 1))) }
}

/** No longer hidden or kept: removed, or made the master. */
export const forgetColumn = (c, key) => ({ off: drop(c.off, key), kept: drop(c.kept, key) })

/** The hidden people that count among `keys` (those with a roster in the months shown): none if that would leave the table empty. */
export const hiddenOf = (c, keys) => (keys.every(k => c.off.includes(k)) ? [] : c.off)

/** The `count` people of `keys` (list order, nobody hidden) in the table: the kept ones, then the first in the list. */
export function columnsOf(keys, count, kept) {
  const stay = count > 0 ? kept.filter(k => keys.includes(k)).slice(-count) : []
  const rest = keys.filter(k => !stay.includes(k)).slice(0, Math.max(0, count - stay.length))
  return keys.filter(k => stay.includes(k) || rest.includes(k))
}
