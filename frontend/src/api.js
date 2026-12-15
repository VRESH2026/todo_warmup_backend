const BASE = '/api'
const KEY = 'todo_token'

export const getToken = () => localStorage.getItem(KEY)
export const setToken = (t) => localStorage.setItem(KEY, t)
export const clearToken = () => localStorage.removeItem(KEY)

// Turn any backend error into one readable sentence.
function message(status, data) {
  const d = data?.detail
  if (Array.isArray(d)) {
    const field = d[0]?.loc?.at(-1)
    if (field === 'email') return 'Enter a valid email address.'
    if (field === 'name' || field === 'title') return 'This field cannot be empty.'
    return d[0]?.msg || 'Please check your input.'
  }
  if (status === 409) return 'An account with this email already exists. Log in instead.'
  if (typeof d === 'string') return d
  if (status >= 500) return 'Server error. Please try again in a moment.'
  return 'Something went wrong. Please try again.'
}

export async function api(path, { method = 'GET', body } = {}) {
  let res
  try {
    res = await fetch(BASE + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new Error('Cannot reach the server. Check your connection.')
  }
  const data = await res.json().catch(() => null)
  if (res.status === 401 && !path.startsWith('/auth')) {
    clearToken()
    window.location.assign('/login')
  }
  if (!res.ok) throw new Error(message(res.status, data))
  return data
}
