'use client'

import { PageError } from '@/components/layout/page-error'

/** Catches any page without its own error screen, Home and the signed-out pages included, so it has no shell. */
export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main>
      <PageError page="App" message="Something went wrong while loading it. Your saved records were not changed. Try again in a moment." error={error} retry={retry} />
    </main>
  )
}
