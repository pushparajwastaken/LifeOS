import { AppShell } from '@/components/layout/app-shell'
import { PageLoading } from '@/components/layout/page-loading'

export default function CalendarLoading() {
  return <AppShell><PageLoading label="Loading your calendar" rows={6} /></AppShell>
}
