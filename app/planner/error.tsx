'use client'

import { AppShell } from '@/components/layout/app-shell'
import { PageError } from '@/components/layout/page-error'

export default function PlannerError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <AppShell>
      <PageError page="Planner" title="The planner could not be loaded" message="Your tasks and reviews were not changed. Try again, or go back to Home." error={error} reset={reset} />
    </AppShell>
  )
}
