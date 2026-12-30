// The menu of the simpler layout, kept free of React and icons so it can be unit tested.
import { TOOLS, YOU_SECTIONS } from '../../features/you/tools-domain.ts'
import { linkIsActive, pageLabel, type NavLink } from './nav-links.ts'

export const STUDENT_LINKS: readonly NavLink[] = [
  { label: 'Today', href: '/' },
  { label: 'Calendar', href: '/calendar' },
  { label: 'Subjects', href: '/academic' },
  { label: 'You', href: '/you' },
]

/** Pages opened from a link on one of the places: "All to-dos" on Today and "Plan study time" on Calendar. */
export const LINKED_PAGES: Readonly<Record<string, NavLink & { place: string }>> = {
  '/tasks': { label: 'All to-dos', href: '/tasks', place: '/' },
  '/planner': { label: 'Plan study time', href: '/planner', place: '/calendar' },
}

/** The place a page belongs to. Everything that has no other place is under You. */
export function studentActiveHref(pathname: string): string {
  const linked = Object.values(LINKED_PAGES).find((page) => linkIsActive(pathname, page.href))
  return linked?.place ?? STUDENT_LINKS.find((link) => linkIsActive(pathname, link.href))?.href ?? '/you'
}

/** Every page by its name in this layout. "More tools" comes before "You", whose address it starts with. */
export const studentPages = (): NavLink[] => [
  ...YOU_SECTIONS.flatMap((section) => section.links), ...TOOLS.map(({ name, href }) => ({ label: name, href })), ...Object.values(LINKED_PAGES), ...STUDENT_LINKS,
]

export function studentPageLabel(pathname: string): string {
  return studentPages().find((link) => linkIsActive(pathname, link.href))?.label ?? pageLabel(pathname)
}
