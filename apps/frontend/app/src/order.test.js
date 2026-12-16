import { describe, expect, it } from 'vitest'
import { reorderIds } from './order'

const items = [
  { id: 1, state: 'open' }, { id: 2, state: 'done' }, { id: 3, state: 'open' },
  { id: 4, state: 'done' }, { id: 5, state: 'open' },
]

describe('reorderIds', () => {
  it('All: reorders open items and keeps done items at the bottom', () => {
    expect(reorderIds(items, 'All', 5, 1)).toEqual([5, 1, 3, 2, 4])
    expect(reorderIds(items, 'All', 2, 4)).toEqual([1, 3, 5, 4, 2])
  })
  it('Open: reorders open items and keeps done items after them', () => {
    expect(reorderIds(items, 'Open', 1, 5)).toEqual([3, 5, 1, 2, 4])
  })
  it('Done: reorders done items and keeps open items first', () => {
    expect(reorderIds(items, 'Done', 4, 2)).toEqual([1, 3, 5, 4, 2])
  })
  it('always returns every item id exactly once', () => {
    for (const f of ['All', 'Open', 'Done']) {
      const ids = reorderIds(items, f, f === 'Done' ? 4 : 5, f === 'Done' ? 2 : 1)
      expect([...ids].sort()).toEqual([1, 2, 3, 4, 5])
    }
  })
  it('rejects moves across groups, onto itself, or of unknown items', () => {
    expect(reorderIds(items, 'All', 1, 2)).toBeNull()
    expect(reorderIds(items, 'All', 2, 3)).toBeNull()
    expect(reorderIds(items, 'All', 1, 1)).toBeNull()
    expect(reorderIds(items, 'All', 1, 99)).toBeNull()
    expect(reorderIds(items, 'Open', 1, 2)).toBeNull()
  })
})
