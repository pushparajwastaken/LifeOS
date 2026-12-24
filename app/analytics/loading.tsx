import { AppShell } from '@/components/layout/app-shell'
import { PageLoading } from '@/components/layout/page-loading'

export default function AnalyticsLoading() {
  return <AppShell><PageLoading label="Loading your analytics" rows={6} /></AppShell>
}
