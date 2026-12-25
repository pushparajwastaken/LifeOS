'use client'

import { AppShell } from '@/components/layout/app-shell'
import { PageError } from '@/components/layout/page-error'

export default function SettingsError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <AppShell>
      <PageError page="Settings" title="Settings could not be loaded" message="Your settings were not changed. Try again, or go back to Home." error={error} retry={retry} />
    </AppShell>
  )
}
