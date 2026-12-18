import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { clearToken } from './api'

import { getTheme, setTheme } from './theme'

export function ThemeControl() {
  const [theme, setChoice] = useState(() => document.documentElement.dataset.theme || getTheme())
  return (
    <label className="theme-control">
      Theme
      <select aria-label="Theme" value={theme} onChange={(e) => { setTheme(e.target.value); setChoice(e.target.value) }}>
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  )
}

export function Header() {
  function logout() {
    clearToken()
    window.location.assign('/login')
  }
  return (
    <header className="top">
      <Link to="/" className="logo sm">to<span>do.</span></Link>
      <div className="top-actions">
        <ThemeControl />
        <button className="btn ghost sm light" onClick={logout}>Log out</button>
      </div>
    </header>
  )
}

export function Confirm({ text, onYes, onNo }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onNo()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onNo])
  return (
    <div className="overlay" onClick={onNo}>
      <div className="card dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-text" onClick={(e) => e.stopPropagation()}>
        <p id="confirm-text">{text}</p>
        <div className="actions">
          <button className="btn" onClick={onNo} autoFocus>Cancel</button>
          <button className="btn primary danger-fill" onClick={onYes}>Delete</button>
        </div>
      </div>
    </div>
  )
}
