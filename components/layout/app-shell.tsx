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
  GraduationCap,
  House,
  Library,
  ListChecks,
  LogOut,
  Map as MapIcon,
  Menu,
  MessageCircle,
  NotebookPen,
  Repeat,
  Settings2,
  Timer,
  Trophy,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Dialog } from '@base-ui/react/dialog'
import { useState } from 'react'
import { signOutAction } from '@/app/auth/actions'
import { FocusBar } from '@/features/focus/components/focus-bar'
import { QuickStart } from '@/features/focus/components/quick-start'
import { CommandButton, PageOwner } from '@/features/quick-add/components/command-button'
import { DeviceTimeZone } from '@/features/settings/components/device-timezone'
import { useLayout } from '@/features/settings/components/layout-store'
import type { Layout } from '@/features/settings/preferences-domain'
import { AccountMenu } from './account-menu'
import styles from './app-shell.module.css'
import { Logo } from './logo'
import { MOBILE_LINKS, MOBILE_MORE_GROUPS, NAV_GROUPS, SETTINGS_LINK, groupHasActive, linkIsActive, pageLabel, type NavLink } from './nav-links'
import { LayoutContext } from './page-name'
import { StudentPhoneLinks, StudentSideLinks } from './student-menu'
import { studentPageLabel } from './student-nav'
import { ThemeButton } from './theme-button'

const ICONS: Record<string, LucideIcon> = {
  '/': House,
  '/tasks': ListChecks,
  '/habits': Repeat,
  '/planner': CalendarDays,
  '/calendar': CalendarRange,
  '/physical': Dumbbell,
  '/intellectual': BookOpen,
  '/academic': GraduationCap,
  '/professional': FolderKanban,
  '/communication': MessageCircle,
  '/goals': Goal,
  '/quests': MapIcon,
  '/learning': Timer,
  '/groups': Users,
  '/leaderboard': Trophy,
  '/library': BookMarked,
  '/knowledge': Library,
  '/reviews': NotebookPen,
  '/analytics': Activity,
  '/settings': Settings2,
}

function NavIcon({ href, size }: { href: string; size: number }) {
  const Icon = ICONS[href] ?? House
  return <Icon size={size} strokeWidth={2} aria-hidden="true" />
}

function PageLink({ label, href, pathname, onNavigate }: NavLink & { pathname: string; onNavigate?: () => void }) {
  return (
    <Link className={styles.navLink} href={href} aria-current={linkIsActive(pathname, href) ? 'page' : undefined} onClick={onNavigate}>
      <NavIcon href={href} size={18} />
      <span>{label}</span>
    </Link>
  )
}

function SignOutButton() {
  return (
    <form action={signOutAction}>
      <button className={styles.navLink} type="submit"><LogOut size={18} aria-hidden="true" /><span>Sign out</span></button>
    </form>
  )
}

/** The last item of the phone bar: a sheet that reaches every page the bar has no room for. */
function MoreSheet({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false)
  const active = MOBILE_MORE_GROUPS.some((group) => groupHasActive(group, pathname))

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className={styles.phoneItem} data-active={active || undefined}>
        <Menu size={22} aria-hidden="true" />
        <span>More</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className={styles.sheetBackdrop} />
        <Dialog.Popup className={styles.sheet}>
          <div className={styles.sheetHeader}>
            <Dialog.Title className={styles.sheetTitle}>More</Dialog.Title>
            <Dialog.Close className={styles.themeButton} aria-label="Close"><X size={20} aria-hidden="true" /></Dialog.Close>
          </div>
          <nav aria-label="More pages">
            {MOBILE_MORE_GROUPS.map((group) => (
              <div key={group.id} className={styles.sheetGroup}>
                <h3 className={styles.groupLabel}>{group.id === 'more' ? 'Everything else' : group.label}</h3>
                <div className={styles.sheetLinks}>
                  {group.links.map((link) => <PageLink key={link.href} {...link} pathname={pathname} onNavigate={() => setOpen(false)} />)}
                </div>
              </div>
            ))}
          </nav>
          <SignOutButton />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function ClassicSideLinks({ pathname }: { pathname: string }) {
  return NAV_GROUPS.map((group) => {
    const links = group.links.map((link) => <PageLink key={link.href} {...link} pathname={pathname} />)
    if (!group.collapsible) return <div key={group.id} className={styles.navGroup}><p className={styles.groupLabel}>{group.label}</p>{links}</div>
    return (
      <details key={`${group.id}-${groupHasActive(group, pathname)}`} className={styles.navGroup} open={groupHasActive(group, pathname) || undefined}>
        <summary className={styles.groupLabel}>{group.label}<ChevronRight size={16} aria-hidden="true" /></summary>
        {links}
      </details>
    )
  })
}

function ClassicPhoneLinks({ pathname }: { pathname: string }) {
  return (
    <>
      {MOBILE_LINKS.map(({ label, href }) => (
        <Link key={href} className={styles.phoneItem} href={href} aria-current={linkIsActive(pathname, href) ? 'page' : undefined}>
          <NavIcon href={href} size={22} />
          <span>{label}</span>
        </Link>
      ))}
      <MoreSheet pathname={pathname} />
    </>
  )
}

type AppShellProps = {
  children: React.ReactNode
  userName?: string
  userEmail?: string
  /** Every page passes it. Loading and error screens don't know it and use the last one, or no menu before there is one. */
  layout?: Layout
  /** No menu and no search, for the first visit. The timer bar and the device's timezone still work. */
  bare?: boolean
}

export function AppShell({ children, userName, userEmail, layout: given, bare = false }: AppShellProps) {
  const pathname = usePathname()
  const layout = useLayout(given)
  const students = layout === 'students'
  return (
    <div className={styles.frame} data-bare={bare || undefined}>
      <a className={styles.skipLink} href="#main-content">Skip to main content</a>
      {bare ? null : <aside className={styles.sidebar} aria-label="Main navigation">
        <Link href="/" className={styles.brand} aria-label="LifeOS home"><Logo /></Link>
        <nav className={styles.sideNav} aria-label="Pages">
          {students ? <StudentSideLinks pathname={pathname} /> : null}
          {layout === 'classic' ? <ClassicSideLinks pathname={pathname} /> : null}
        </nav>
        {layout === 'classic' ? (
          <div className={styles.sidebarBottom}>
            {userName ? <p className={styles.userName} title={userName}>{userName}</p> : null}
            <PageLink {...SETTINGS_LINK} pathname={pathname} />
            <SignOutButton />
          </div>
        ) : null}
        {students && userName ? <div className={styles.sidebarBottom}><AccountMenu userName={userName} /></div> : null}
      </aside>}

      <div className={styles.column}>
        <header className={styles.topbar}>
          <Link href="/" className={styles.topbarBrand} aria-label="LifeOS home"><Logo /></Link>
          <p className={styles.topbarTitle}>{students ? studentPageLabel(pathname) : pageLabel(pathname)}</p>
          <div className={styles.topbarActions}>
            {bare ? null : <QuickStart loading={!userEmail} />}
            {/* Wide screens; in the simpler layout phones too. Otherwise CSS shows only one of the two buttons at a time. */}
            {bare ? <PageOwner userEmail={userEmail} /> : <div className={students ? styles.searchSlot : styles.commandSlot}><CommandButton userEmail={userEmail} label={students ? 'Search' : undefined} /></div>}
            <ThemeButton />
          </div>
        </header>
        <DeviceTimeZone userEmail={userEmail} />
        <FocusBar userEmail={userEmail} />
        <main id="main-content" className={styles.main} tabIndex={-1}><LayoutContext value={layout}>{children}</LayoutContext></main>
        {/* Phones, within thumb reach above the bar. */}
        {students ? null : <div className={styles.commandSlotPhone}><CommandButton userEmail={userEmail} /></div>}
        {bare ? null : <nav className={styles.phoneBar} aria-label="Phone navigation">
          {students ? <StudentPhoneLinks pathname={pathname} /> : null}
          {layout === 'classic' ? <ClassicPhoneLinks pathname={pathname} /> : null}
        </nav>}
      </div>
    </div>
  )
}
