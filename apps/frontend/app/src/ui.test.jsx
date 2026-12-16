import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { Confirm } from './ui'

describe('Confirm', () => {
  it('calls onYes / onNo from the buttons', () => {
    const onYes = vi.fn(), onNo = vi.fn()
    render(<Confirm text="Delete it?" onYes={onYes} onNo={onNo} />)
    expect(screen.getByText('Delete it?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onYes).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onNo).toHaveBeenCalledOnce()
  })

  it('cancels on Escape', () => {
    const onNo = vi.fn()
    render(<Confirm text="x" onYes={() => {}} onNo={onNo} />)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onNo).toHaveBeenCalled()
  })
})
