import { AppShell } from '@/components/layout/app-shell'
import { PageLoading } from '@/components/layout/page-loading'

export default function ReviewsLoading() {
  return <AppShell><PageLoading label="Loading your weekly reviews" /></AppShell>
}
