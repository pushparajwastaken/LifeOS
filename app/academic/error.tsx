'use client'

import { AppShell } from '@/components/layout/app-shell'
import { PageError } from '@/components/layout/page-error'

export default function AcademicError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <AppShell>
      <PageError page="Academic" title="Academic could not be loaded" message="Your records were not changed. Try again, or go back to Home." error={error} retry={retry} />
    </AppShell>
  )
}
