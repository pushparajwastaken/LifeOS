import { AppShell } from '@/components/layout/app-shell'
import { PageLoading } from '@/components/layout/page-loading'

export default function LeaderboardLoading() {
  return <AppShell><PageLoading label="Loading the leaderboard" rows={6} /></AppShell>
}
