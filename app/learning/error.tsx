'use client'

import { AppShell } from '@/components/layout/app-shell'
import { PageError } from '@/components/layout/page-error'

export default function LearningError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <AppShell>
      <PageError page="Learning log" title="The learning log could not be loaded" message="Your saved sessions were not changed. Try again, or go back to Home." error={error} retry={retry} />
    </AppShell>
  )
}
