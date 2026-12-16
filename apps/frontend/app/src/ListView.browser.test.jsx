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
