'use client'

import { AppShell } from '@/components/layout/app-shell'
import { PageError } from '@/components/layout/page-error'

export default function LearningError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <AppShell>
      <PageError page="Learning log" title="The learning log could not be loaded" message="Your saved sessions were not changed. Try again, or go back to Home." error={error} reset={reset} />
    </AppShell>
  )
}
