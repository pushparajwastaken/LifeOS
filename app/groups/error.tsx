'use client'

import { AppShell } from '@/components/layout/app-shell'
import { PageError } from '@/components/layout/page-error'

export default function GroupsError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <AppShell>
      <PageError page="Study groups" title="Study groups could not be loaded" message="Your groups were not changed. Try again, or go back to Home." error={error} retry={retry} />
    </AppShell>
  )
}
