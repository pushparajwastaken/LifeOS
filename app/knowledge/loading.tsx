import { AppShell } from '@/components/layout/app-shell'
import { PageLoading } from '@/components/layout/page-loading'

export default function KnowledgeLoading() {
  return <AppShell><PageLoading label="Loading your notes" rows={5} /></AppShell>
}
