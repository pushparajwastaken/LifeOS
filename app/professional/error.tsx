'use client'

import { AppShell } from '@/components/layout/app-shell'
import { PageError } from '@/components/layout/page-error'

export default function ProfessionalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <AppShell>
      <PageError page="Professional" title="Professional could not be loaded" message="Your records were not changed. Try again, or go back to Home." error={error} reset={reset} />
    </AppShell>
  )
}
