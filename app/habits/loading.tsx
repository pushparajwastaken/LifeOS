import { AppShell } from '@/components/layout/app-shell'
import { PageLoading } from '@/components/layout/page-loading'

export default function HabitsLoading() {
  return <AppShell><PageLoading label="Loading your habits and check-ins" /></AppShell>
}
