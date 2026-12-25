'use client'

import { AppShell } from '@/components/layout/app-shell'
import { PageError } from '@/components/layout/page-error'

export default function LibraryError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <AppShell>
      <PageError page="Library" title="The library could not be loaded" message="Your saved resources were not changed. Try again, or go back to Home." error={error} retry={retry} />
    </AppShell>
  )
}
