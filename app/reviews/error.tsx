'use client'

import { AppShell } from '@/components/layout/app-shell'
import { PageError } from '@/components/layout/page-error'

export default function ReviewsError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <AppShell>
      <PageError page="Weekly reviews" title="Weekly reviews could not be loaded" message="Your records were not changed. Try again, or go back to Home." error={error} retry={retry} />
    </AppShell>
  )
}
