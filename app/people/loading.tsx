import { AppShell } from '@/components/layout/app-shell'
import { PageLoading } from '@/components/layout/page-loading'

export default function ProfileLoading() {
  return <AppShell><PageLoading label="Loading the profile" rows={4} /></AppShell>
}
