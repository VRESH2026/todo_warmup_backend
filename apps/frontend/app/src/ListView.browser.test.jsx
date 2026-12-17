import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import ListView from './ListView'

const item = (id, title, state = 'open') =>
  ({ id, title, state, due_date: null, position: id, created_at: '2026-01-01T00:00:00Z' })
const list = {
  id: 7, name: 'L', item_count: 3, created_at: '2026-01-01T00:00:00Z',
  items: [item(1, 'First'), item(2, 'Second'), item(3, 'Third')],
}

let fetchMock
beforeEach(() => {
  fetchMock = vi.fn(async (url, opts = {}) => ({
    ok: true, status: 200,
    json: async () => (opts.method === 'PUT' ? list.items : list),
  }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

const renderView = () => render(
  <MemoryRouter initialEntries={['/lists/7']}>
    <Routes><Route path="/lists/:id" element={<ListView />} /></Routes>
  </MemoryRouter>,
)


// Drag with real pointer events in small steps (dnd-kit needs gradual movement to start a drag).
async function drag(fromEl, toEl) {
  const center = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } }
  const from = center(fromEl)
  const to = center(toEl)
  const fire = (target, type, p) => target.dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, composed: true, pointerId: 1, pointerType: 'mouse', isPrimary: true,
    button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: p.x, clientY: p.y,
  }))
  const wait = () => new Promise((r) => setTimeout(r, 30))
  fire(fromEl, 'pointerdown', from)
  await wait()
  const steps = 12
  for (let i = 1; i <= steps; i++) {
    fire(document, 'pointermove', { x: from.x, y: from.y + ((to.y - from.y) * i) / steps })
    await wait()
  }
  fire(document, 'pointerup', to)
  await wait()
}

const titles = (screen) => [...screen.container.querySelectorAll('li .text')].map((e) => e.textContent)
const putCall = () => fetchMock.mock.calls.find(([, o]) => o?.method === 'PUT')

describe('ListView drag and drop (real browser)', () => {
  it('dragging a row by its grip reorders it and saves the new order', async () => {
    const screen = await renderView()
    await expect.element(screen.getByText('First')).toBeVisible()
    const grip = screen.getByRole('button', { name: 'Reorder "First"' })
    const target = screen.getByText('Third')

    await drag(grip.element(), target.element())

    await vi.waitFor(() => expect(putCall()).toBeTruthy())
    expect(putCall()[0]).toContain('/lists/7/items/order')
    expect(JSON.parse(putCall()[1].body)).toEqual({ item_ids: [2, 3, 1] })
    expect(titles(screen)).toEqual(['Second', 'Third', 'First'])
  })

  it('the keyboard can reorder: Space, arrow down, Space', async () => {
    const screen = await renderView()
    await expect.element(screen.getByText('First')).toBeVisible()
    screen.getByRole('button', { name: 'Reorder "First"' }).element().focus()

    await userEvent.keyboard('{ }')
    await userEvent.keyboard('{ArrowDown}')
    await userEvent.keyboard('{ }')

    await vi.waitFor(() => expect(putCall()).toBeTruthy())
    expect(JSON.parse(putCall()[1].body)).toEqual({ item_ids: [2, 1, 3] })
  })

  it('saves one reorder at a time and the final order survives a refresh', async () => {
    // Stateful fake server: the first PUT is held open until we release it.
    const server = { order: [1, 2, 3] }
    let inFlight = 0
    let maxInFlight = 0
    let release
    const gate = new Promise((r) => { release = r })
    const puts = []
    fetchMock.mockImplementation(async (url, opts = {}) => {
      if (opts.method === 'PUT') {
        const ids = JSON.parse(opts.body).item_ids
        puts.push(ids)
        inFlight += 1
        maxInFlight = Math.max(maxInFlight, inFlight)
        if (puts.length === 1) await gate
        server.order = ids
        inFlight -= 1
        return { ok: true, status: 200, json: async () => ids }
      }
      const byId = new Map(list.items.map((x) => [x.id, x]))
      return { ok: true, status: 200, json: async () => ({ ...list, items: server.order.map((x) => byId.get(x)) }) }
    })

    const screen = await renderView()
    await expect.element(screen.getByText('First')).toBeVisible()

    // Drag 1: First -> after Third (first save is now stuck on the gate).
    await drag(screen.getByRole('button', { name: 'Reorder "First"' }).element(), screen.getByText('Third').element())
    await vi.waitFor(() => expect(puts).toHaveLength(1))
    expect(titles(screen)).toEqual(['Second', 'Third', 'First'])

    // Drag 2 happens while save 1 is still pending: Third -> onto Second.
    await drag(screen.getByRole('button', { name: 'Reorder "Third"' }).element(), screen.getByText('Second').element())
    expect(titles(screen)).toEqual(['Third', 'Second', 'First'])
    expect(puts).toHaveLength(1) // second save must wait for the first

    release()
    await vi.waitFor(() => expect(puts).toHaveLength(2))
    await vi.waitFor(() => expect(inFlight).toBe(0))
    expect(maxInFlight).toBe(1)
    expect(puts).toEqual([[2, 3, 1], [3, 2, 1]])
    expect(server.order).toEqual([3, 2, 1])

    // "Refresh": throw the view away and load again from the server.
    await screen.rerender(
      <MemoryRouter key="refreshed" initialEntries={['/lists/7']}>
        <Routes><Route path="/lists/:id" element={<ListView />} /></Routes>
      </MemoryRouter>,
    )
    await expect.element(screen.getByText('First')).toBeVisible()
    await vi.waitFor(() => expect(titles(screen)).toEqual(['Third', 'Second', 'First']))
  })

  it('keeps the new order when an item is edited during a reorder save', async () => {
    let order = [1, 2, 3]
    let firstTitle = 'First'
    let reads = 0
    let release
    const pending = new Promise((resolve) => { release = resolve })
    const ok = (data) => ({ ok: true, status: 200, json: async () => data })
    fetchMock.mockImplementation(async (_url, opts = {}) => {
      if (opts.method === 'PUT') {
        await pending
        order = JSON.parse(opts.body).item_ids
        return ok([])
      }
      if (opts.method === 'PATCH') {
        firstTitle = JSON.parse(opts.body).title
        return ok(item(1, firstTitle))
      }
      reads += 1
      const items = [item(1, firstTitle), item(2, 'Second'), item(3, 'Third')]
      return ok({ ...list, items: order.map((id) => items[id - 1]) })
    })

    const screen = await renderView()
    await expect.element(screen.getByText('First')).toBeVisible()

    try {
      await drag(screen.getByRole('button', { name: 'Reorder "First"' }).element(), screen.getByText('Third').element())
      await vi.waitFor(() => expect(putCall()).toBeTruthy())
      await screen.getByRole('button', { name: 'Edit', exact: true }).nth(2).click()
      const field = screen.getByRole('textbox', { name: 'Item text' })
      await field.click()
      await userEvent.keyboard('{End} updated')
      await screen.getByRole('button', { name: 'Save', exact: true }).click()

      await vi.waitFor(() => expect(screen.container.querySelector('.edit')).toBeNull())
      expect(firstTitle).toBe('First updated')
      expect(reads).toBe(1)
      expect(titles(screen)).toEqual(['Second', 'Third', 'First'])
    } finally {
      release()
    }

    await expect.element(screen.getByText('First updated')).toBeVisible()
    expect(reads).toBe(2)
    expect(titles(screen)).toEqual(['Second', 'Third', 'First updated'])
  })

  it('puts the order back and shows the error when saving fails', async () => {
    fetchMock.mockImplementation(async (url, opts = {}) => opts.method === 'PUT'
      ? { ok: false, status: 409, json: async () => ({ detail: 'The list changed. Reload and try again.' }) }
      : { ok: true, status: 200, json: async () => list })
    const screen = await renderView()
    await expect.element(screen.getByText('First')).toBeVisible()

    await drag(screen.getByRole('button', { name: 'Reorder "First"' }).element(), screen.getByText('Third').element())

    await expect.element(screen.getByRole('alert')).toBeVisible()
    await vi.waitFor(() => expect(titles(screen)).toEqual(['First', 'Second', 'Third']))
  })
})
