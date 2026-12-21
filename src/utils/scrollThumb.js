// The maths of a drawn scrollbar (pure): where the thumb sits for a scroll position, and the scroll position for a thumb position.

/** { size, offset } in px along a track of `track` px, or null when nothing scrolls. */
export function thumbBox({ client, scrollH, scrollTop, track, min = 28 }) {
  if (!(scrollH > client) || !(track > 0)) return null
  const size = Math.min(track, Math.max(min, Math.round((track * client) / scrollH)))
  const space = track - size
  const offset = space > 0 ? Math.round((space * scrollTop) / (scrollH - client)) : 0
  return { size, offset }
}

/** The scrollTop for a thumb whose top edge is `offset` px down the track. */
export function scrollForOffset({ client, scrollH, offset, track, size }) {
  const space = track - size
  if (space <= 0) return 0
  const top = (Math.min(Math.max(offset, 0), space) / space) * (scrollH - client)
  return Math.round(top)
}
