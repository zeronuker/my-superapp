// Pinned tools on Home. Order = order pinned.
export const MAX_FAVOURITES = 6

// Pins or unpins `id`. `full` is true when the pin was refused because the list already holds `max`.
export function toggleFavourite(list, id, max = MAX_FAVOURITES) {
  if (list.includes(id)) return { list: list.filter(x => x !== id), full: false }
  if (list.length >= max) return { list, full: true }
  return { list: [...list, id], full: false }
}
