'use client'

import { Play } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { startTaskFocusAction } from '../focus-actions'
import { startTaskFocus, useFocus } from './focus-store'

/** Starts the timer for a to-do. The answer shows in the timer bar, so the page stays as it is. */
export function StartButton({ taskId, title, size }: { taskId: string; title: string; size: 'sm' | 'lg' }) {
  const { state } = useFocus()
  const [pressed, setPressed] = useState(false)

  async function start() {
    if (state.busy || pressed) return
    setPressed(true)
    await startTaskFocus(taskId, () => startTaskFocusAction({ taskId }))
    setPressed(false)
  }

  return (
    <Button type="button" size={size} variant={size === 'sm' ? 'outline' : 'default'} aria-label={pressed ? undefined : `Start ${title}`} aria-disabled={pressed || state.busy !== null} onClick={() => void start()}>
      <Play size={16} aria-hidden="true" /> {pressed ? 'Starting…' : 'Start'}
    </Button>
  )
}
