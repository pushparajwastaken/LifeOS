import { AppShell } from '@/components/layout/app-shell'
import { PageLoading } from '@/components/layout/page-loading'

export default function AcademicLoading() {
  return <AppShell><PageLoading label="Loading your subjects" /></AppShell>
}
