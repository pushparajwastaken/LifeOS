'use client'

import { AppShell } from '@/components/layout/app-shell'
import { PageError } from '@/components/layout/page-error'

export default function GoalsError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <AppShell>
      <PageError page="Goals" title="Goals could not be loaded" message="Your goals were not changed. Try again, or go back to Home." error={error} reset={reset} />
    </AppShell>
  )
}
