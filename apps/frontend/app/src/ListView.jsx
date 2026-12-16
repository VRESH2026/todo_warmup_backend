import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from './api'
import { Confirm, Header } from './ui'
import { formatDueDate, isOverdue, localDate } from './dates'

const FILTERS = ['All', 'Open', 'Done']

export default function ListView() {
  const { id } = useParams()
  const [list, setList] = useState(null)
  const [title, setTitle] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [today, setToday] = useState(localDate)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null) // { id, title, dueDate, originalDueDate }
  const [filter, setFilter] = useState('All')
  const [clearing, setClearing] = useState(false)

  async function load() {
    try { setList(await api(`/lists/${id}`)) } catch (e) { setError(e.message); setList(false) }
  }
  useEffect(() => { load() }, [id])
  useEffect(() => {
    const update = () => setToday(localDate())
    const timer = window.setInterval(update, 60_000)
    window.addEventListener('focus', update)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', update) }
  }, [])

  const run = async (fn) => { try { await fn(); setError(''); load() } catch (e) { setError(e.message) } }

  function add(e) {
    e.preventDefault()
    if (!title.trim()) return setError('Type something to add.')
    run(async () => {
      await api(`/lists/${id}/items`, {
        method: 'POST', body: { title: title.trim(), ...(dueDate && { due_date: dueDate }) },
      })
      setTitle('')
      setDueDate('')
    })
  }
  const toggle = (i) => run(() => api(`/lists/${id}/items/${i.id}`, {
    method: 'PATCH', body: { state: i.state === 'open' ? 'done' : 'open' } }))
  const del = (i) => run(() => api(`/lists/${id}/items/${i.id}`, { method: 'DELETE' }))
  function save(e) {
    e.preventDefault()
    if (!editing.title.trim()) return setError('Item text cannot be empty.')
    run(async () => {
      await api(`/lists/${id}/items/${editing.id}`, {
        method: 'PATCH',
        body: { title: editing.title.trim(), ...(editing.dueDate !== editing.originalDueDate && { due_date: editing.dueDate || null }) },
      })
      setEditing(null)
    })
  }
  const clearDone = () => run(async () => {
    await Promise.all(done.map((i) => api(`/lists/${id}/items/${i.id}`, { method: 'DELETE' })))
    setClearing(false)
  })

  if (list === false) return (<><Header /><main className="page"><p className="error">{error}</p><Link to="/">← Back to lists</Link></main></>)
  if (!list) return (<><Header /><main className="page"><p className="muted">Loading…</p></main></>)

  const open = list.items.filter((i) => i.state === 'open')
  const done = list.items.filter((i) => i.state === 'done')
  const shown = filter === 'Open' ? open : filter === 'Done' ? done : [...open, ...done]

  return (
    <>
      <Header />
      <main className="page">
        <Link to="/" className="back">← All lists</Link>
        <h1 className="title">{list.name}</h1>
        <p className="count"><span>{open.length}</span> open · {done.length} done</p>

        <form className="add add-item" onSubmit={add}>
          <input placeholder="Add an item…" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="New item" />
          <label className="date-field">Due date (optional)
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </label>
          <button className="btn primary">Add</button>
        </form>
        {error && <p className="error" role="alert">{error}</p>}

        {list.items.length > 0 && (
          <div className="bar">
            <div className="tabs" role="tablist">
              {FILTERS.map((f) => (
                <button key={f} role="tab" aria-selected={filter === f}
                  className={'tab' + (filter === f ? ' on' : '')} onClick={() => setFilter(f)}>{f}</button>
              ))}
            </div>
            {done.length > 0 && <button className="btn ghost sm" onClick={() => setClearing(true)}>Clear completed</button>}
          </div>
        )}

        {list.items.length === 0 ? <p className="empty">Nothing here yet. Add your first item above.</p>
          : shown.length === 0 ? <p className="empty">No {filter.toLowerCase()} items.</p>
          : (
            <ul className="rows">
              {shown.map((i) => {
                const overdue = isOverdue(i, today)
                return (
                <li key={i.id} className={'row item' + (i.state === 'done' ? ' done' : overdue ? ' overdue' : '')}>
                  {editing?.id === i.id ? (
                    <form className="edit" onSubmit={save}>
                      <input value={editing.title} autoFocus aria-label="Item text"
                        onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                        onKeyDown={(e) => e.key === 'Escape' && setEditing(null)} />
                      <label className="date-field">Due date (optional)
                        <input type="date" value={editing.dueDate}
                          onChange={(e) => setEditing({ ...editing, dueDate: e.target.value })}
                          onKeyDown={(e) => e.key === 'Escape' && setEditing(null)} />
                      </label>
                      <button className="btn primary sm">Save</button>
                      <button type="button" className="btn sm" onClick={() => setEditing(null)}>Cancel</button>
                    </form>
                  ) : (
                    <>
                      <label className="check">
                        <input type="checkbox" checked={i.state === 'done'} onChange={() => toggle(i)}
                          aria-label={`Mark "${i.title}" as ${i.state === 'done' ? 'not done' : 'done'}`} />
                        <span className="box" />
                        <span className="item-copy">
                          <span className="text">{i.title}</span>
                          {i.due_date && <time className="item-due" dateTime={i.due_date}>
                            {overdue ? 'Overdue: ' : 'Due: '}{formatDueDate(i.due_date)}
                          </time>}
                        </span>
                      </label>
                      <button className="btn ghost sm" onClick={() => setEditing({ id: i.id, title: i.title, dueDate: i.due_date || '', originalDueDate: i.due_date || '' })}>Edit</button>
                      <button className="btn ghost sm danger" onClick={() => del(i)} aria-label={`Delete "${i.title}"`}>Delete</button>
                    </>
                  )}
                </li>
                )
              })}
            </ul>
          )}
      </main>
      {clearing && <Confirm text={`Delete ${done.length} completed item(s)?`} onYes={clearDone} onNo={() => setClearing(false)} />}
    </>
  )
}
