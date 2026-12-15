import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { clearToken } from './api'

export function Header() {
  function logout() {
    clearToken()
    window.location.assign('/login')
  }
  return (
    <header className="top">
      <Link to="/" className="logo sm">to<span>do.</span></Link>
      <button className="btn ghost sm light" onClick={logout}>Log out</button>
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
      <div className="card dialog" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <p>{text}</p>
        <div className="actions">
          <button className="btn" onClick={onNo} autoFocus>Cancel</button>
          <button className="btn primary danger-fill" onClick={onYes}>Delete</button>
        </div>
      </div>
    </div>
  )
}
