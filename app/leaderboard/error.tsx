'use client'

import { AppShell } from '@/components/layout/app-shell'
import { PageError } from '@/components/layout/page-error'

export default function LeaderboardError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <AppShell>
      <PageError page="Leaderboard" title="The leaderboard could not be loaded" message="Your records and sharing choices were not changed. Try again, or go back to Home." error={error} retry={retry} />
    </AppShell>
  )
}
