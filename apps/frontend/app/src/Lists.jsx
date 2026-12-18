import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from './api'
import { Confirm, Header } from './ui'

export default function Lists() {
  const [lists, setLists] = useState(null)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null) // { id, name }
  const [deleting, setDeleting] = useState(null)

  // Count open items on the client so the number is right whatever the backend's item_count means.
  async function load() {
    try {
      const ls = await api('/lists')
      const withOpen = await Promise.all(ls.map(async (l) => {
        const items = await api(`/lists/${l.id}/items`)
        return { ...l, open: items.filter((i) => i.state === 'open').length, total: items.length }
      }))
      setLists(withOpen)
    } catch (e) { setError(e.message) }
  }
  useEffect(() => { load() }, [])

  async function create(e) {
    e.preventDefault()
    if (!name.trim()) return setError('Give your list a name.')
    try {
      await api('/lists', { method: 'POST', body: { name: name.trim() } })
      setName(''); setError(''); load()
    } catch (e) { setError(e.message) }
  }

  async function rename(e) {
    e.preventDefault()
    if (!editing.name.trim()) return setError('List name cannot be empty.')
    try {
      await api(`/lists/${editing.id}`, { method: 'PATCH', body: { name: editing.name.trim() } })
      setEditing(null); setError(''); load()
    } catch (e) { setError(e.message) }
  }

  async function remove() {
    try {
      await api(`/lists/${deleting.id}`, { method: 'DELETE' })
      setDeleting(null); load()
    } catch (e) { setError(e.message) }
  }

  return (
    <>
      <Header />
      <main className="page">
        <h1 className="title">My <span>lists</span></h1>
        <form className="add" onSubmit={create}>
          <input placeholder="New list name, e.g. Groceries" value={name}
            onChange={(e) => setName(e.target.value)} aria-label="New list name" />
          <button className="btn primary">Create</button>
        </form>
        {error && <p className="error" role="alert">{error}</p>}

        {lists === null ? <p className="muted">Loading…</p>
          : lists.length === 0 ? <p className="empty">No lists yet. Create your first one above.</p>
          : (
            <ul className="rows">
              {lists.map((l) => (
                <li key={l.id} className="row">
                  {editing?.id === l.id ? (
                    <form className="edit" onSubmit={rename}>
                      <input value={editing.name} autoFocus aria-label="List name"
                        onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                        onKeyDown={(e) => e.key === 'Escape' && setEditing(null)} />
                      <button className="btn primary sm">Save</button>
                      <button type="button" className="btn sm" onClick={() => setEditing(null)}>Cancel</button>
                    </form>
                  ) : (
                    <>
                      <Link to={`/lists/${l.id}`} className="row-main">
                        <strong>{l.name}</strong>
                        <span className={'badge' + (l.open ? '' : ' zero')}>{l.open} open</span>
                      </Link>
                      <button className="btn ghost sm" aria-label={`Rename "${l.name}"`} onClick={() => setEditing({ id: l.id, name: l.name })}>Rename</button>
                      <button className="btn ghost sm danger" aria-label={`Delete "${l.name}"`} onClick={() => setDeleting(l)}>Delete</button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
      </main>
      {deleting && (
        <Confirm text={`Delete "${deleting.name}" and its ${deleting.total} item(s)? This cannot be undone.`}
          onYes={remove} onNo={() => setDeleting(null)} />
      )}
    </>
  )
}
