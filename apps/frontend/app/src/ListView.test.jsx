import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import ListView from './ListView'

const list = {
  id: 7, name: 'L', item_count: 1, created_at: '2026-01-01T00:00:00Z',
  items: [{ id: 11, title: 'Pay rent', state: 'open', due_date: '2026-03-05', position: 0, created_at: '2026-01-01T00:00:00Z' }],
}

function mockFetch() {
  const fn = vi.fn(async (url, opts = {}) => ({
    ok: true, status: 200, json: async () => (opts.method === 'PATCH' ? { ...list.items[0], due_date: null } : list),
  }))
  vi.stubGlobal('fetch', fn)
  return fn
}

const renderView = () => render(
  <MemoryRouter initialEntries={['/lists/7']}>
    <Routes><Route path="/lists/:id" element={<ListView />} /></Routes>
  </MemoryRouter>,
)

afterEach(() => vi.unstubAllGlobals())

describe('ListView remove date', () => {
  it('add form: button appears only with a date and clears it', async () => {
    mockFetch()
    renderView()
    await screen.findByText('Pay rent')
    expect(screen.queryByRole('button', { name: 'Remove date' })).toBeNull()
    const input = screen.getAllByLabelText(/Due date/)[0]
    await userEvent.type(input, '2026-04-01')
    await userEvent.click(screen.getByRole('button', { name: 'Remove date' }))
    expect(input).toHaveValue('')
    expect(screen.queryByRole('button', { name: 'Remove date' })).toBeNull()
  })

  it('edit form: removing the date saves due_date as null', async () => {
    const fetchMock = mockFetch()
    renderView()
    await screen.findByText('Pay rent')
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
    await userEvent.click(screen.getByRole('button', { name: 'Remove date' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([, o]) => o?.method === 'PATCH')
      expect(call).toBeTruthy()
      expect(call[0]).toContain('/lists/7/items/11')
      expect(JSON.parse(call[1].body)).toEqual({ title: 'Pay rent', due_date: null })
    })
  })
})
