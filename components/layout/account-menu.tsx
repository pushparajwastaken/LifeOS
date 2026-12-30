'use client'

import { startTransition } from 'react'
import Link from 'next/link'
import { ChevronsUpDown, LogOut, Settings2 } from 'lucide-react'
import { Menu } from '@base-ui/react/menu'
import { signOutAction } from '@/app/auth/actions'
import styles from './app-shell.module.css'
import { SETTINGS_LINK } from './nav-links'

/** The user's name at the bottom of the simpler layout's sidebar. It opens Settings and Sign out. */
export function AccountMenu({ userName }: { userName: string }) {
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger className={styles.accountButton} title={userName}>
        <span className="sr-only">Account menu for </span>
        <span className={styles.accountName}>{userName}</span>
        <ChevronsUpDown size={16} aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className={styles.accountPositioner} side="top" align="start" sideOffset={6}>
          <Menu.Popup className={styles.accountPopup}>
            <Menu.LinkItem className={styles.navLink} closeOnClick render={<Link href={SETTINGS_LINK.href} />}>
              <Settings2 size={18} aria-hidden="true" /><span>{SETTINGS_LINK.label}</span>
            </Menu.LinkItem>
            {/* The menu closes on a click, which would remove a form before it is sent, so this calls the action itself. */}
            <Menu.Item className={styles.navLink} onClick={() => startTransition(() => signOutAction())}>
              <LogOut size={18} aria-hidden="true" /><span>Sign out</span>
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
