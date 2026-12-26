'use client'

import { AppShell } from '@/components/layout/app-shell'
import { PageError } from '@/components/layout/page-error'

export default function HabitsError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <AppShell>
      <PageError page="Habits" title="Habits could not be loaded" message="Your habits and check-ins were not changed. Try again, or go back to Home." error={error} retry={retry} />
    </AppShell>
  )
}
