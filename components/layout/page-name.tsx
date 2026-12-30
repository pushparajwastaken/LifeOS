'use client'

import { usePathname } from 'next/navigation'
import { createContext, useContext } from 'react'
import type { Layout } from '@/features/settings/preferences-domain'
import { studentPageLabel } from './student-nav'

/** Set by the shell, so parts of a page can follow the layout without passing it down. */
export const LayoutContext = createContext<Layout | null>(null)

/** The name of the page's section: `classic`, or what the menu calls it in the simpler layout. */
export function PageName({ classic }: { classic: string }) {
  const pathname = usePathname()
  return useContext(LayoutContext) === 'students' ? studentPageLabel(pathname) : classic
}
