import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { fontVariables } from './fonts'
import './globals.css'
import { ThemeProvider } from '@/components/theme-provider'
import { CommandCenter } from '@/features/quick-add/components/command-center'

export const metadata: Metadata = {
  title: { default: 'LifeOS', template: '%s | LifeOS' },
  description: 'Tasks, habits, plans, goals and notes in one private place.',
  applicationName: 'LifeOS',
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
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
