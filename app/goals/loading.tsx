import { AppShell } from '@/components/layout/app-shell'
import { PageLoading } from '@/components/layout/page-loading'

export default function GoalsLoading() {
  return <AppShell><PageLoading label="Loading your goals" /></AppShell>
}
