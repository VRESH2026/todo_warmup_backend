import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { restrictToVerticalAxis } from '@dnd-kit/modifiers'
import { CSS } from '@dnd-kit/utilities'
import { api } from './api'
import { Confirm, Header } from './ui'
import { formatDueDate, isOverdue, localDate } from './dates'
import { reorderIds } from './order'

const FILTERS = ['All', 'Open', 'Done']

export default function ListView() {
  const { id } = useParams()
  return <ListViewContent key={id} id={id} />
}

function ListViewContent({ id }) {
  const [list, setList] = useState(null)
  const [title, setTitle] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [today, setToday] = useState(localDate)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null) // { id, title, dueDate, originalDueDate }
  const [filter, setFilter] = useState('All')
  const [clearing, setClearing] = useState(false)
  const saveQueue = useRef(Promise.resolve())
  const pendingSaves = useRef(0)
  const loadVersion = useRef(0)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  async function load() {
    const version = ++loadVersion.current
    while (version === loadVersion.current) {
      // A reload must not replace optimistic ordering with a pre-save snapshot.
      const queue = saveQueue.current
      await queue
      if (version !== loadVersion.current) return
      if (queue !== saveQueue.current) continue

      try {
        const next = await api(`/lists/${id}`)
        if (version !== loadVersion.current) return
        // Another reorder started during the GET. Retry after that save.
        if (queue !== saveQueue.current) continue
        setList(next)
      } catch (e) {
        if (version !== loadVersion.current) return
        if (queue !== saveQueue.current) continue
        setError(e.message)
        setList(false)
      }
      return
    }
  }
  useEffect(() => {
    load()
    return () => { loadVersion.current += 1 }
  }, [id])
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

  // Reorder within a state group (done items stay below open ones), then save the full order.
  async function onDragEnd({ active, over }) {
    if (!over) return
    const ids = reorderIds(list.items, filter, active.id, over.id)
    if (!ids) return
    const byId = new Map(list.items.map((x) => [x.id, x]))
    setList({ ...list, items: ids.map((x) => byId.get(x)) })
    // Save one reorder at a time, in drag order, so a slow older save can't land after a newer one.
    pendingSaves.current += 1
    saveQueue.current = saveQueue.current.then(async () => {
      try { await api(`/lists/${id}/items/order`, { method: 'PUT', body: { item_ids: ids } }); setError('') }
      catch (e) {
        setError(e.message)
        // Only resync once the queue is drained; a later queued save will set the order itself.
        if (pendingSaves.current === 1) load()
      } finally { pendingSaves.current -= 1 }
    })
  }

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
          {dueDate && <button type="button" className="btn ghost sm" onClick={() => setDueDate('')}>Remove date</button>}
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
            <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={onDragEnd}>
              <SortableContext items={shown.map((x) => x.id)} strategy={verticalListSortingStrategy}>
                <ul className="rows">
                  {shown.map((i) => {
                    const overdue = isOverdue(i, today)
                    return (
                    <SortableRow key={i.id} id={i.id} disabled={editing?.id === i.id}
                      className={'row item' + (i.state === 'done' ? ' done' : overdue ? ' overdue' : '')}>
                      {(handle) => editing?.id === i.id ? (
                        <form className="edit" onSubmit={save}>
                          <input value={editing.title} autoFocus aria-label="Item text"
                            onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                            onKeyDown={(e) => e.key === 'Escape' && setEditing(null)} />
                          <label className="date-field">Due date (optional)
                            <input type="date" value={editing.dueDate}
                              onChange={(e) => setEditing({ ...editing, dueDate: e.target.value })}
                              onKeyDown={(e) => e.key === 'Escape' && setEditing(null)} />
                          </label>
                          {editing.dueDate && <button type="button" className="btn ghost sm" onClick={() => setEditing({ ...editing, dueDate: '' })}>Remove date</button>}
                          <button className="btn primary sm">Save</button>
                          <button type="button" className="btn sm" onClick={() => setEditing(null)}>Cancel</button>
                        </form>
                      ) : (
                        <>
                          <button type="button" className="grip" aria-label={`Reorder "${i.title}"`} title="Drag to reorder" {...handle}>⠿</button>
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
                    </SortableRow>
                    )
                  })}
                </ul>
              </SortableContext>
            </DndContext>
          )}
      </main>
      {clearing && <Confirm text={`Delete ${done.length} completed item(s)?`} onYes={clearDone} onNo={() => setClearing(false)} />}
    </>
  )
}

// One draggable row. The handle (grip button) carries the drag listeners so the checkbox and buttons stay clickable.
function SortableRow({ id, disabled, className, children }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled })
  const style = { transform: CSS.Translate.toString(transform), transition }
  return (
    <li ref={setNodeRef} style={style} className={className + (isDragging ? ' dragging' : '')}>
      {children({ ...attributes, ...listeners })}
    </li>
  )
}
