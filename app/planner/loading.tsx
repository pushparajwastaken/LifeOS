import { AppShell } from '@/components/layout/app-shell'
import { PageLoading } from '@/components/layout/page-loading'

export default function PlannerLoading() {
  return <AppShell><PageLoading label="Loading your day" /></AppShell>
}
