'use client'

import { AppShell } from '@/components/layout/app-shell'
import { PageError } from '@/components/layout/page-error'

export default function PhysicalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <AppShell>
      <PageError page="Physical" title="Physical could not be loaded" message="Your entries were not changed. Try again, or go back to Home." error={error} retry={retry} />
    </AppShell>
  )
}
