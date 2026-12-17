// Items as shown for a filter: open ones first, done ones below.
export function visibleItems(items, filter) {
  const open = items.filter((i) => i.state === 'open')
  const done = items.filter((i) => i.state === 'done')
  return filter === 'Open' ? open : filter === 'Done' ? done : [...open, ...done]
}

// Move `activeId` to where `overId` is, within the visible items. Returns the full
// list of item ids to save, or null when the move is not allowed (unknown item,
// or across the open/done groups).
export function reorderIds(items, filter, activeId, overId) {
  if (activeId === overId) return null
  const open = items.filter((i) => i.state === 'open')
  const done = items.filter((i) => i.state === 'done')
  const shown = visibleItems(items, filter)
  const from = shown.findIndex((x) => x.id === activeId)
  const to = shown.findIndex((x) => x.id === overId)
  if (from < 0 || to < 0 || shown[from].state !== shown[to].state) return null
  const reordered = [...shown]
  reordered.splice(to, 0, reordered.splice(from, 1)[0])
  const all = filter === 'Open' ? [...reordered, ...done] : filter === 'Done' ? [...open, ...reordered] : reordered
  return all.map((x) => x.id)
}
