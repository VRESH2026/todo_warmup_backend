import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api, clearToken, getToken, setToken } from './api'

const respond = (status, body) =>
  vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body })

describe('token helpers', () => {
  it('stores and clears the token', () => {
    setToken('abc')
    expect(getToken()).toBe('abc')
    clearToken()
    expect(getToken()).toBeNull()
  })
})

describe('api()', () => {
  beforeEach(() => {
    delete window.location
    window.location = { assign: vi.fn() }
  })

  it('sends JSON and the bearer token to /api', async () => {
    setToken('tok')
    const fetchMock = respond(200, { ok: 1 })
    vi.stubGlobal('fetch', fetchMock)
    const data = await api('/lists', { method: 'POST', body: { name: 'x' } })
    expect(data).toEqual({ ok: 1 })
    const [url, opts] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/lists')
    expect(opts.method).toBe('POST')
    expect(opts.body).toBe('{"name":"x"}')
    expect(opts.headers.Authorization).toBe('Bearer tok')
  })

  it('omits Authorization when logged out', async () => {
    const fetchMock = respond(200, {})
    vi.stubGlobal('fetch', fetchMock)
    await api('/health')
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined()
  })

  it('maps validation errors to friendly messages', async () => {
    vi.stubGlobal('fetch', respond(422, { detail: [{ loc: ['body', 'email'], msg: 'bad' }] }))
    await expect(api('/auth/signup')).rejects.toThrow('Enter a valid email address.')
    vi.stubGlobal('fetch', respond(422, { detail: [{ loc: ['body', 'name'], msg: 'bad' }] }))
    await expect(api('/lists')).rejects.toThrow('This field cannot be empty.')
  })

  it('maps 409, string details and 5xx', async () => {
    vi.stubGlobal('fetch', respond(409, { detail: 'dup' }))
    await expect(api('/auth/signup')).rejects.toThrow(/already exists/)
    vi.stubGlobal('fetch', respond(401, { detail: 'Incorrect email or password' }))
    await expect(api('/auth/login')).rejects.toThrow('Incorrect email or password')
    vi.stubGlobal('fetch', respond(500, null))
    await expect(api('/lists')).rejects.toThrow(/Server error/)
  })

  it('reports network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fail')))
    await expect(api('/lists')).rejects.toThrow(/Cannot reach the server/)
  })

  it('on 401 outside /auth clears token and redirects to login', async () => {
    setToken('tok')
    vi.stubGlobal('fetch', respond(401, { detail: 'Invalid or expired token' }))
    await expect(api('/lists')).rejects.toThrow()
    expect(getToken()).toBeNull()
    expect(window.location.assign).toHaveBeenCalledWith('/login')
  })

  it('on 401 from /auth keeps the token and does not redirect', async () => {
    setToken('tok')
    vi.stubGlobal('fetch', respond(401, { detail: 'nope' }))
    await expect(api('/auth/login')).rejects.toThrow()
    expect(getToken()).toBe('tok')
    expect(window.location.assign).not.toHaveBeenCalled()
  })
})
