import { AppShell } from '@/components/layout/app-shell'
import { PageLoading } from '@/components/layout/page-loading'

export default function PhysicalLoading() {
  return <AppShell><PageLoading label="Loading your physical log" /></AppShell>
}
