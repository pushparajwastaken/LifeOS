import { AppShell } from '@/components/layout/app-shell'
import { PageLoading } from '@/components/layout/page-loading'

export default function YouLoading() {
  return <AppShell><PageLoading label="Loading your page" /></AppShell>
}
