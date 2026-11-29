// Sidebar and mobile navigation, kept free of React and icons so it can be unit tested.
export type NavLink = { label: string; href: string }
export type NavGroup = { id: 'today' | 'pillars' | 'more'; label: string; links: NavLink[]; collapsible: boolean }

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'today',
    label: 'today',
    collapsible: false,
    links: [
      { label: 'overview', href: '/' },
      { label: 'tasks', href: '/tasks' },
      { label: 'habits', href: '/habits' },
      { label: 'planner', href: '/planner' },
      { label: 'calendar', href: '/calendar' },
    ],
  },
  {
    id: 'pillars',
    label: 'pillars',
    collapsible: true,
    links: [
      { label: 'physical', href: '/physical' },
      { label: 'intellectual', href: '/intellectual' },
      { label: 'academic', href: '/academic' },
      { label: 'professional', href: '/professional' },
      { label: 'communication', href: '/communication' },
    ],
  },
  {
    id: 'more',
    label: 'more',
    collapsible: true,
    links: [
      { label: 'goals', href: '/goals' },
      { label: 'side quests', href: '/quests' },
      { label: 'learning log', href: '/learning' },
      { label: 'library', href: '/library' },
      { label: 'knowledge vault', href: '/knowledge' },
      { label: 'weekly review', href: '/reviews' },
      { label: 'analytics', href: '/analytics' },
    ],
  },
]

export const SETTINGS_LINK: NavLink = { label: 'settings', href: '/settings' }

// The mobile bar is chosen by address, not position, so changing the sidebar never changes it.
export const MOBILE_HREFS: readonly string[] = ['/', '/habits', '/physical', '/goals', '/analytics']

export function linkIsActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/'
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function groupHasActive(group: NavGroup, pathname: string): boolean {
  return group.links.some((link) => linkIsActive(pathname, link.href))
}

export function pageLabel(pathname: string): string {
  if (pathname === '/') return 'overview'
  const section = `/${pathname.split('/')[1] ?? ''}`
  const match = [...NAV_GROUPS.flatMap((group) => group.links), SETTINGS_LINK].find((link) => link.href === section)
  return match?.label ?? section.slice(1).replaceAll('-', ' ').toLowerCase()
}
