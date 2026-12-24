import { AppShell } from '@/components/layout/app-shell'
import { PageLoading } from '@/components/layout/page-loading'

export default function SettingsLoading() {
  return <AppShell><PageLoading label="Loading your settings" rows={3} /></AppShell>
}
