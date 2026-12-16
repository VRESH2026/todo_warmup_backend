import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Auth from './Auth'
import { getToken } from './api'

const renderAuth = (mode) =>
  render(<MemoryRouter><Auth mode={mode} /></MemoryRouter>)

const mockFetch = (status, body) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body }))

describe('Auth', () => {
  it('requires email and password', async () => {
    renderAuth('login')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Email and password are required.')
  })

  it('validates signup password length and confirmation', async () => {
    renderAuth('signup')
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co')
    await userEvent.type(screen.getByLabelText('Password'), 'short')
    await userEvent.click(screen.getByRole('button', { name: 'Sign up' }))
    expect(screen.getByRole('alert')).toHaveTextContent('at least 8 characters')

    await userEvent.clear(screen.getByLabelText('Password'))
    await userEvent.type(screen.getByLabelText('Password'), 'longenough1')
    await userEvent.type(screen.getByLabelText('Confirm password'), 'different1')
    await userEvent.click(screen.getByRole('button', { name: 'Sign up' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Passwords do not match.')
  })

  it('stores the token on successful login', async () => {
    mockFetch(200, { access_token: 'jwt123' })
    renderAuth('login')
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co')
    await userEvent.type(screen.getByLabelText('Password'), 'password1')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    await waitFor(() => expect(getToken()).toBe('jwt123'))
    expect(fetch.mock.calls[0][0]).toBe('/api/auth/login')
  })

  it('shows the server error on failed login', async () => {
    mockFetch(401, { detail: 'Incorrect email or password' })
    renderAuth('login')
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co')
    await userEvent.type(screen.getByLabelText('Password'), 'password1')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password')
    expect(getToken()).toBeNull()
  })
})
