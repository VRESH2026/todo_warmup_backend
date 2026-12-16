import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localDate, isOverdue, formatDueDate } from './dates.js'

test('formats the local calendar day without a UTC shift', () => {
  assert.equal(localDate(new Date(2026, 0, 9, 23, 59)), '2026-01-09')
})

test('only open items due before today are overdue', () => {
  const check = (due_date, state = 'open') => isOverdue({ state, due_date }, '2026-01-09')
  assert.equal(check('2026-01-08'), true)
  assert.equal(check('2026-01-09'), false)
  assert.equal(check('2026-01-10'), false)
  assert.equal(check('2026-01-08', 'done'), false)
  assert.equal(check(null), false)
})

test('displays the exact due day regardless of local time zone', () => {
  const expected = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' })
    .format(new Date(Date.UTC(2026, 0, 9)))
  assert.equal(formatDueDate('2026-01-09'), expected)
})
