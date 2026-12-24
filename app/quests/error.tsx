'use client'

import { AppShell } from '@/components/layout/app-shell'
import { PageError } from '@/components/layout/page-error'

export default function QuestsError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <AppShell>
      <PageError page="Side quests" title="Side quests could not be loaded" message="Your saved quests were not changed. Try again, or go back to Home." error={error} reset={reset} />
    </AppShell>
  )
}
