'use client'

import { AppShell } from '@/components/layout/app-shell'
import { PageError } from '@/components/layout/page-error'

export default function StudyInsightsError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <AppShell>
      <PageError page="Study insights" title="Study insights could not be loaded" message="This page only reads your learning log, so nothing was changed. Try again, or go back to Home." error={error} retry={retry} />
    </AppShell>
  )
}
