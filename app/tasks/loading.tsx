import { AppShell } from '@/components/layout/app-shell'
import { PageLoading } from '@/components/layout/page-loading'

export default function TasksLoading() {
  return <AppShell><PageLoading label="Loading your tasks" rows={6} /></AppShell>
}
