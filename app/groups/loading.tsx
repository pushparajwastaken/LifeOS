import { AppShell } from '@/components/layout/app-shell'
import { PageLoading } from '@/components/layout/page-loading'

export default function GroupsLoading() {
  return <AppShell><PageLoading label="Loading study groups" /></AppShell>
}
