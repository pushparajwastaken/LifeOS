import { AppShell } from '@/components/layout/app-shell'
import { PageLoading } from '@/components/layout/page-loading'

export default function LibraryLoading() {
  return <AppShell><PageLoading label="Loading your library" /></AppShell>
}
