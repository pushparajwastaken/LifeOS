'use client'

import { ThemeProvider } from '@/components/theme-provider'
import { PageError } from '@/components/layout/page-error'
import { fontVariables } from './fonts'
import './globals.css'

/** Last resort: the root layout itself failed, so this draws its own document. */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <body className="antialiased">
        <title>Something went wrong | LifeOS</title>
        <ThemeProvider>
          <main>
            <PageError page="Root layout" title="LifeOS could not start" message="Your saved records were not changed. Try again; if this keeps happening, close the tab and open LifeOS again." error={error} retry={retry} />
          </main>
        </ThemeProvider>
      </body>
    </html>
  )
}
