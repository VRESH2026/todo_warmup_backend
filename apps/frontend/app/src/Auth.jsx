import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, setToken } from './api'
import { ThemeControl } from './ui'

export default function Auth({ mode }) {
  const signup = mode === 'signup'
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!email.trim() || !password) return setError('Email and password are required.')
    if (signup && password.length < 8) return setError('Password must be at least 8 characters.')
    if (signup && password !== confirm) return setError('Passwords do not match.')
    setBusy(true)
    try {
      const { access_token } = await api(`/auth/${mode}`, {
        method: 'POST',
        body: { email: email.trim(), password },
      })
      setToken(access_token)
      nav('/', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth">
      <div className="auth-heading">
        <h1 className="logo">to<span>do.</span></h1>
        <ThemeControl />
      </div>
      <form className="card" onSubmit={submit} noValidate>
        <h2>{signup ? 'Create your account' : 'Welcome back'}</h2>
        {error && <p className="error" role="alert">{error}</p>}
        <label>Email
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        </label>
        <label>Password
          <input type="password" autoComplete={signup ? 'new-password' : 'current-password'}
            value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {signup && (
          <label>Confirm password
            <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </label>
        )}
        <button className="btn primary" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Sign up' : 'Log in'}</button>
        <p className="muted">
          {signup ? 'Already have an account? ' : 'New here? '}
          <Link to={signup ? '/login' : '/signup'}>{signup ? 'Log in' : 'Create an account'}</Link>
        </p>
      </form>
    </main>
  )
}
