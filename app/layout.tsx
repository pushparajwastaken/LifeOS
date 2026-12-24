import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { fontVariables } from './fonts'
import './globals.css'
import { ThemeProvider } from '@/components/theme-provider'
import { CommandCenter } from '@/features/quick-add/components/command-center'
import { siteUrl } from '@/lib/site-url'

export const metadata: Metadata = {
  title: { default: 'LifeOS', template: '%s | LifeOS' },
  description: 'Tasks, habits, plans, goals and notes in one private place.',
  applicationName: 'LifeOS',
  metadataBase: new URL(siteUrl()),
  // The share image is app/opengraph-image.png. Its title and description come from each page.
  openGraph: { type: 'website', siteName: 'LifeOS' },
  twitter: { card: 'summary_large_image' },
  icons: {
    icon: [
      { url: '/icon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#eef1ea' },
    { media: '(prefers-color-scheme: dark)', color: '#141512' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <body className="antialiased">
        <ThemeProvider>
          {children}
          <CommandCenter />
        </ThemeProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
