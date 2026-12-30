import 'server-only'

import type { Metadata } from 'next'
import { unstable_rethrow } from 'next/navigation'
import { studentPageLabel } from '@/components/layout/student-nav'
import { getPageSession } from '@/lib/page-session'

/** For `generateMetadata` on a page that has another name in the simpler layout, so the browser tab matches the page. */
export function pageMetadata(href: string, classic: Metadata) {
  return async function generateMetadata(): Promise<Metadata> {
    try {
      const { layout } = await getPageSession()
      return layout === 'students' ? { ...classic, title: { absolute: `${studentPageLabel(href)} | LifeOS` } } : classic
    } catch (error) {
      // The redirect to /login goes on. Any other failure is the page's to report, not the tab's.
      unstable_rethrow(error)
      return classic
    }
  }
}
