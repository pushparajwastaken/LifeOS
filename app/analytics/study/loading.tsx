import { AppShell } from '@/components/layout/app-shell'
import { PageLoading } from '@/components/layout/page-loading'

export default function StudyInsightsLoading() {
  return <AppShell><PageLoading label="Loading your study insights" rows={6} /></AppShell>
}
