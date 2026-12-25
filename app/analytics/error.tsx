'use client'

import { AppShell } from '@/components/layout/app-shell'
import { PageError } from '@/components/layout/page-error'

export default function AnalyticsError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <AppShell>
      <PageError page="Analytics" title="Analytics could not be loaded" message="Analytics only reads your records, so nothing was changed. Try again, or go back to Home." error={error} retry={retry} />
    </AppShell>
  )
}
