// Sidebar and phone navigation, kept free of React and icons so it can be unit tested.
export type NavLink = { label: string; href: string }
export type NavGroup = { id: 'today' | 'pillars' | 'more'; label: string; links: NavLink[]; collapsible: boolean }

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'today',
    label: 'Today',
    collapsible: false,
    links: [
      { label: 'Home', href: '/' },
      { label: 'Tasks', href: '/tasks' },
      { label: 'Habits', href: '/habits' },
      { label: 'Planner', href: '/planner' },
      { label: 'Calendar', href: '/calendar' },
    ],
  },
  {
    id: 'pillars',
    label: 'Pillars',
    collapsible: true,
    links: [
      { label: 'Physical', href: '/physical' },
      { label: 'Intellectual', href: '/intellectual' },
      { label: 'Academic', href: '/academic' },
      { label: 'Professional', href: '/professional' },
      { label: 'Communication', href: '/communication' },
    ],
  },
  {
    id: 'more',
    label: 'More',
    collapsible: true,
    links: [
      { label: 'Goals', href: '/goals' },
      { label: 'Side quests', href: '/quests' },
      { label: 'Learning log', href: '/learning' },
      { label: 'Study groups', href: '/groups' },
      { label: 'Leaderboard', href: '/leaderboard' },
      { label: 'Library', href: '/library' },
      { label: 'Knowledge vault', href: '/knowledge' },
      { label: 'Weekly review', href: '/reviews' },
      { label: 'Analytics', href: '/analytics' },
    ],
  },
]

export const SETTINGS_LINK: NavLink = { label: 'Settings', href: '/settings' }

const ALL_LINKS: NavLink[] = [...NAV_GROUPS.flatMap((group) => group.links), SETTINGS_LINK]

// The phone bar is chosen by address, not position, so changing the sidebar never changes it.
export const MOBILE_HREFS: readonly string[] = ['/', '/tasks', '/planner', '/habits']

export const MOBILE_LINKS: NavLink[] = MOBILE_HREFS.flatMap((href) => ALL_LINKS.filter((link) => link.href === href))

/** Every page the phone bar does not show, for its "More" sheet. Settings joins the last group. */
export const MOBILE_MORE_GROUPS: Array<Pick<NavGroup, 'id' | 'label' | 'links'>> = NAV_GROUPS.map(({ id, label, links }) => ({
  id,
  label,
  links: [...links, ...(id === 'more' ? [SETTINGS_LINK] : [])].filter((link) => !MOBILE_HREFS.includes(link.href)),
}))

export function linkIsActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/'
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function groupHasActive(group: Pick<NavGroup, 'links'>, pathname: string): boolean {
  return group.links.some((link) => linkIsActive(pathname, link.href))
}

export function pageLabel(pathname: string): string {
  const section = `/${pathname.split('/')[1] ?? ''}`
  const match = ALL_LINKS.find((link) => link.href === section)
  if (match) return match.label
  const words = section.slice(1).replaceAll('-', ' ').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}
