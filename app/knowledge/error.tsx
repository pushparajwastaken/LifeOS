'use client'

import { AppShell } from '@/components/layout/app-shell'
import { PageError } from '@/components/layout/page-error'

export default function KnowledgeError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <AppShell>
      <PageError page="Knowledge vault" title="Your notes could not be loaded" message="Saved notes were not changed. Try again, or go back to Home." error={error} retry={retry} />
    </AppShell>
  )
}
