'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Activity,
  BookMarked,
  BookOpen,
  CalendarDays,
  CalendarRange,
  ChevronRight,
  Dumbbell,
  FolderKanban,
  Goal,
  LayoutDashboard,
  Leaf,
  Library,
  ListChecks,
  Map as MapIcon,
  MessageCircle,
  Moon,
  NotebookPen,
  Settings2,
  Sparkles,
  Sun,
  Timer,
  type LucideIcon,
} from 'lucide-react'
import { useTheme } from 'next-themes'
import { useEffect, useState } from 'react'
import { signOutAction } from '@/app/auth/actions'
import { MOBILE_HREFS, NAV_GROUPS, SETTINGS_LINK, groupHasActive, linkIsActive, pageLabel, type NavLink } from './nav-links'

const ICONS: Record<string, LucideIcon> = {
  '/': LayoutDashboard,
  '/tasks': ListChecks,
  '/habits': Leaf,
  '/planner': CalendarDays,
  '/calendar': CalendarRange,
  '/physical': Dumbbell,
  '/intellectual': BookOpen,
  '/academic': Sparkles,
  '/professional': FolderKanban,
  '/communication': MessageCircle,
  '/goals': Goal,
  '/quests': MapIcon,
  '/learning': Timer,
  '/library': BookMarked,
  '/knowledge': Library,
  '/reviews': NotebookPen,
  '/analytics': Activity,
  '/settings': Settings2,
}

const ALL_LINKS = NAV_GROUPS.flatMap(group => group.links)
const mobileLinks: NavLink[] = [
  ...MOBILE_HREFS.map(href => ALL_LINKS.find(link => link.href === href)).filter((link): link is NavLink => link !== undefined),
  SETTINGS_LINK,
]

function ThemeButton() {
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const isDark = mounted && resolvedTheme === 'dark'

  return (
    <button className="icon-button theme-button" type="button" onClick={() => setTheme(isDark ? 'light' : 'dark')} aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}>
      {isDark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
    </button>
  )
}

function SidebarLink({ label, href, active }: NavLink & { active: boolean }) {
  const Icon = ICONS[href] ?? LayoutDashboard
  return <Link className={`nav-link${active ? ' nav-link-active' : ''}`} href={href} aria-current={active ? 'page' : undefined}><Icon size={15} strokeWidth={1.6} aria-hidden="true" /><span>{label}</span></Link>
}

export function AppShell({ children, userName = 'Your space' }: { children: React.ReactNode; userName?: string; userEmail?: string }) {
  const pathname = usePathname()
  return (
    <div className="app-frame">
      <aside className="sidebar" aria-label="Main navigation">
        <Link href="/" className="brand-lockup" aria-label="LifeOS home">lifeos</Link>
        <nav className="side-nav">
          {NAV_GROUPS.map(group => {
            const links = group.links.map(link => <SidebarLink key={link.href} {...link} active={linkIsActive(pathname, link.href)} />)
            if (!group.collapsible) return <div key={group.id} className="nav-group"><p className="nav-section-label">{group.label}</p>{links}</div>
            return (
              <details key={`${group.id}-${groupHasActive(group, pathname)}`} className="nav-group nav-group-folding" open={groupHasActive(group, pathname) || undefined}>
                <summary className="nav-section-label">{group.label}<ChevronRight size={13} aria-hidden="true" /></summary>
                {links}
              </details>
            )
          })}
        </nav>
        <div className="sidebar-bottom">
          <p className="sidebar-user" title={userName}>{userName}</p>
          <div className="sidebar-utilities">
            <Link className={`sidebar-utility${linkIsActive(pathname, SETTINGS_LINK.href) ? ' sidebar-utility-active' : ''}`} href={SETTINGS_LINK.href} aria-current={linkIsActive(pathname, SETTINGS_LINK.href) ? 'page' : undefined}>settings</Link>
            <span aria-hidden="true">·</span>
            <form action={signOutAction}><button className="sidebar-utility" type="submit">sign out</button></form>
          </div>
        </div>
      </aside>

      <div className="main-column">
        <a className="skip-link" href="#main-content">Skip to main content</a>
        <header className="topbar">
          <p className="topbar-title">{pageLabel(pathname)}</p>
          <div className="topbar-actions"><ThemeButton /></div>
        </header>
        <main id="main-content" className="main-content">{children}</main>
        <nav className="mobile-nav" aria-label="Mobile navigation">
          {mobileLinks.map(({ label, href }) => {
            const active = linkIsActive(pathname, href)
            const Icon = ICONS[href] ?? LayoutDashboard
            return <Link key={href} className={`mobile-nav-item${active ? ' mobile-nav-active' : ''}`} href={href} aria-label={label} aria-current={active ? 'page' : undefined}><Icon size={19} aria-hidden="true" /><span>{label === 'overview' ? 'home' : label}</span></Link>
          })}
        </nav>
      </div>
    </div>
  )
}
