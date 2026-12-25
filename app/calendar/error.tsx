'use client'

import { AppShell } from '@/components/layout/app-shell'
import { PageError } from '@/components/layout/page-error'

export default function CalendarError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <AppShell>
      <PageError page="Calendar" title="The calendar could not be loaded" message="Nothing was changed. Try again, or go back to Home." error={error} retry={retry} />
    </AppShell>
  )
}
